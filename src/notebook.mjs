// HTML Notebook: every page is an HTML file in one folder. This says what is wrong with a page as a compiler would, keeps the bar of
// folders at the top of each, puts the looks of a template beside the pages that name it, and has links follow whatever was moved.
// The hooks of every agent on this computer run the one copy in `.program` of that folder. It needs Node and git and nothing else; what
// a page said before is what git has of it.
// In the background (`start`) it does for a page in the browser what only a program can: write its file, put it on the clipboard, open
// the file or folder a link names, say when it was written elsewhere. A page's address is that of its file. `.open.html#<page>` leads to one in Orca, whose browser lets a
// file lead only to those in its own folder and below.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmdirSync, statSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { homedir, tmpdir, userInfo } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(realpathSync(fileURLToPath(import.meta.url)));
const PROGRAM = '.program', TRASH = ['Trash', '回收站'], TEMPLATES = ['Templates', '模板'], DEFAULTS = ['Default', '默认'], FILES = '.files', BAR = '.nav.js', ENTRY = '.open.html', LINE = `<script src="${BAR}"></script>`;
const DAY = 24 * 60 * 60_000, KEPT = 7 * DAY, EVERY = 30 * 60_000, BIG = 10 * 1024 * 1024;
/** Said in the language it was installed in. */
let language = process.env.HTML_NOTEBOOK_LANG;
try { language ??= JSON.parse(readFileSync(join(HERE, 'server.json'), 'utf8')).language; } catch { /* Not installed. */ }
const zh = (language ?? Intl.DateTimeFormat().resolvedOptions().locale).startsWith('zh'), t = (en, cn) => zh ? cn : en;
const COMPACTED = t('This conversation was just compacted, and details may be lost. Before you go on, use the html-notebook skill to find the pages about the current task and compare them with the summary. If the summary holds a conclusion worth keeping that is not in a page yet, add it. If there is nothing to do, just go on; no need to report.',
  '刚压缩过对话，细节可能丢了。继续之前，先用 html-notebook 查和当前任务有关的页面，和摘要对一下。摘要里有值得长期记住、还没记下的结论，就补记进去。没有就直接继续，不用汇报。');
const inTrash = (place) => TRASH.includes(place.split('/')[0]);
const quietly = (work, otherwise) => { try { return work(); } catch { return otherwise; } };
/** Not by rmSync: on Windows, that of Node 24.0 to 24.13 removes nothing, or ends the program, where the path has other than plain letters. */
const remove = (file) => quietly(() => unlinkSync(file));
const group = (list, by) => list.reduce((all, it) => all.set(by(it), [...all.get(by(it)) ?? [], it]), new Map());
const byLine = (faults) => faults.sort((a, b) => a.line - b.line);
const lineOf = (text, at) => text.slice(0, Math.max(0, at)).split('\n').length;
/** A mark of [text], by which to know it again. */
const hash = (text) => createHash('sha256').update(text).digest('base64url').slice(0, 16);

// ---- reading HTML ----

/** HTML lets these end where the next one starts, or with what is around them. */
const ENDS = new Set('p li dt dd tr td th thead tbody tfoot colgroup option optgroup rt rp html head body'.split(' '));
const EMPTY = new Set('area base br col embed hr img input link meta source track wbr'.split(' '));
/** These end a paragraph they stand in. */
const BLOCKS = new Set('address article aside blockquote details div dl fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header main nav ol p pre section table ul'.split(' '));
const KEEPS = new Set('td th caption button object svg math'.split(' '));
/** What ends an open one, up to what holds both. */
const NEXT = { li: [['li'], ['ul', 'ol', 'menu']], dt: [['dt', 'dd'], ['dl']], dd: [['dt', 'dd'], ['dl']], option: [['option'], ['select']], optgroup: [['optgroup'], ['select']] };
const PARTS = ['thead', 'tbody', 'tfoot'];
/** What stands in a tag, up to its end: a quote begins something that may hold a `>` only after a `=`. */
const INSIDE = /(?:[^>=]|=\s*(?:"[^"]*"|'[^']*'|(?![\s"'])))*/.source, TAG = RegExp(`^<${INSIDE}>`);
/** A comment, or what a script, style or the like holds, in which nothing is a tag; or one tag, its slash and its name. */
const TAGS = RegExp(`<!--.*?-->|<(script|style|textarea|title)\\b${INSIDE}>.*?</\\1\\s*>|<(/?)(?=([a-z][^\\s/>]*))\\3${INSIDE}>`, 'gis');
/** An attribute with the space before it, its name and its value. */
const ATTRIBUTE = /[\s\/]*([^\s\/>][^\s=\/>]*)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>][^\s>]*))?/g;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00A0', hellip: '…', mdash: '—', ndash: '–', middot: '·', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', times: '×' };
const decode = (text) => text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (all, hex, number, name) => name ? NAMED[name] ?? all : quietly(() => String.fromCodePoint(hex ? parseInt(hex, 16) : +number), all));

function attributes(tag) {
  const found = {};
  for (const [, name, value] of tag.replace(/^<[^\s\/>]+/, '').matchAll(ATTRIBUTE))
    found[name.toLowerCase()] ??= decode((value ?? '').replace(/^(["'])(.*)\1$/s, '$2'));
  return found;
}

/** [source] as a tree, about as a browser builds it: each element with its name, attributes, place and tag, and text as strings; and all texts with their places. */
function parse(source) {
  const root = { name: '', at: 0, attributes: {}, inside: [] }, open = [root], all = [], texts = [];
  let from = 0;
  const words = (until) => { if (until <= from) return; const text = source.slice(from, until); open.at(-1).inside.push(text); texts.push({ at: from, text, in: open.at(-1) }); };
  const upTo = (names, stop) => { for (let at = open.length - 1; at > 0 && !stop.includes(open[at].name); at--) if (names.includes(open[at].name)) { open.length = at; return; } };
  for (const match of source.matchAll(TAGS)) {
    words(match.index);
    from = match.index + match[0].length;
    const name = (match[1] ?? match[3])?.toLowerCase();
    if (!name) continue;
    if (match[2]) { const at = open.findLastIndex((it) => it.name === name); if (at > 0) open.length = at; continue; }
    const tag = match[1] ? match[0].match(TAG)[0] : match[0];
    if (BLOCKS.has(name)) upTo(['p'], [...KEEPS]);
    if (NEXT[name]) upTo(...NEXT[name]);
    const put = (element) => { open.at(-1).inside.push(element); return element; }, made = (name) => ({ name, at: match.index, tag: '', attributes: {}, inside: [], in: open.at(-1) });
    const row = name === 'tr', cell = name === 'td' || name === 'th';
    if (row || cell || PARTS.includes(name)) {
      // Outside of a table these are nothing; in one, they end all that stands in their way, and get the body and the row they lack.
      const table = open.findLastIndex((it) => it.name === 'table');
      if (table < 0) continue;
      const to = open.findLastIndex((it, at) => at >= table && (at === table || (row || cell) && PARTS.includes(it.name) || cell && it.name === 'tr'));
      open.length = to + 1;
      if ((row || cell) && open.at(-1).name === 'table') open.push(put(made('tbody')));
      if (cell && open.at(-1).name !== 'tr') open.push(put(made('tr')));
    }
    const element = put({ name, at: match.index, tag, attributes: attributes(tag), inside: match[1] ? [match[0].slice(tag.length).replace(/<\/[^<]*$/, '')] : [], in: open.at(-1) });
    all.push(element);
    if (match[1] || EMPTY.has(name) || tag.endsWith('/>') && open.concat(element).some((it) => it.name === 'svg' || it.name === 'math')) continue;
    // A script that is not ended yet, as when a page is written in several goes, is all that follows.
    if (/^(script|style|textarea|title)$/.test(name)) { element.inside.push(source.slice(from)); return { root, all, texts }; }
    open.push(element);
  }
  words(source.length);
  return { root, all, texts };
}
/** What is filled in only for the moment. All else that a person can pick, tick or fill in is kept. */
const PASSING = ['search', 'password', 'file', 'button', 'submit', 'reset', 'image'];
const keeps = (it) => it.name === 'input' ? !PASSING.includes(it.attributes.type?.toLowerCase()) : /^(select|textarea)$/.test(it.name);
/**
 * [source] with a number in each tag that is kept. A script may give it another place on the screen and other words around it, but the number stays with it: so what the person changes there is changed in the file, however the page is
 * written. Of two with the same number, as when a line was copied, the second gets another.
 */
function numbered(source) {
  const all = parse(source).all.filter((it) => keeps(it) && !within(it, (up) => /^(template|noscript|xmp)$/.test(up.name)));
  const taken = new Set(), written = [];
  let last = Math.max(0, ...all.map((it) => parseInt(it.attributes['data-notebook']) || 0)), from = 0;
  for (const { at, tag, attributes: { 'data-notebook': number } } of all) {
    if (number && !taken.has(number)) { taken.add(number); continue; }
    const [name] = tag.match(/^<\w+/), its = tag.slice(name.length).match(ATTRIBUTE) ?? [], end = tag.slice(name.length + its.join('').length), old = its.findIndex((it) => /^[\s\/]*data-notebook(?![^\s=])/i.test(it));
    // One with anything else in it a browser may read in another way.
    if (name + its.join('') + end !== tag || !/^[\s\/]*>$/.test(end)) continue;
    its.splice(old < 0 ? its.length : old, 1, ` data-notebook="${++last}"`);
    written.push(source.slice(from, at), name, ...its, end);
    from = at + tag.length;
  }
  return written.join('') + source.slice(from);
}
const within = (it, test) => { for (let up = it.in; up; up = up.in) if (test(up)) return up; };
const below = (it) => it.inside.filter((one) => typeof one !== 'string').flatMap((one) => [one, ...below(one)]);

// ---- formulas ----

/** A formula in LaTeX: `\(…\)`, or `\[…\]` and `$$…$$` on a line of its own. What only speaks of `$$` is none. In `$…$` only what cannot be money or code: with a command, a power or an index in it, or one letter. */
const FORMULA = /(?<!\\)(?:\\\(.+?\\\)|\\\[.+?\\\]|\$\$(?=[^$]*[a-z\d])[^$，。；、]+\$\$|(?<![\w$])\$(?=[a-z]\$|[^$]*(?:\\[a-z]|\^|\b[a-z]_))(?!\s)(?:\\.|[^\\$\u3000-\u9fff\uff00-\uffef])+(?<!\s)\$(?![\d$]))/gis;
const VERBATIM = 'pre code kbd samp svg math textarea option'.split(' '), OTHERS = ['katex', 'mathjax'];
let katex;
/** [formula] as HTML; throws what is wrong with it. */
const typeset = (formula) => (katex ??= createRequire(import.meta.url)('./katex/katex.cjs')).renderToString(formula.replace(/^(\$\$?|\\.)|(\$\$?|\\.)$/g, ''), { displayMode: /^(\$\$|\\\[)/.test(formula), strict: 'ignore' });
const formulaLooks = () => readFileSync(join(HERE, 'katex', 'katex.css'), 'utf8');

/** The formulas in [source] and their places; none when the page draws them by itself. */
function formulas(source) {
  if (source.search(FORMULA) < 0) return [];
  const { all, texts } = parse(source);
  if (all.some((it) => it.name === 'script' && OTHERS.some((one) => it.attributes.src?.toLowerCase().includes(one)))) return [];
  return texts.filter((it) => !within(it, (up) => VERBATIM.includes(up.name))).flatMap(({ at, text }) => [...text.matchAll(FORMULA)].map((it) => ({ at: at + it.index, written: it[0] })));
}
/** [source] with its formulas drawn, for where there is nothing to draw them. */
function drawn(source) {
  let from = 0;
  const parts = [];
  for (const { at, written } of formulas(source)) {
    const html = quietly(() => typeset(decode(written)));
    if (html) { parts.push(source.slice(from, at), html); from = at + written.length; }
  }
  return parts.join('') + source.slice(from) + (parts.length ? `<style>${formulaLooks()}</style>` : '');
}
const wrongFormulas = (source) => formulas(source).flatMap(({ at, written }) => {
  try { typeset(decode(written)); return []; } catch (problem) { return [{ kind: 'formula', says: t('this formula is not right: ', '公式写错了：') + (problem.rawMessage ?? problem.message), line: lineOf(source, at) }]; }
});

// ---- what is wrong with a page ----

/** Tags without their other half. */
function unmatchedTags(source) {
  const open = [], found = [], told = [];
  // What put an end to the paragraph, whose own end tag then has nothing left to close.
  let cut = '';
  const close = (from) => { for (const it of open.splice(from)) if (!ENDS.has(it.name)) { found.push({ kind: `<${it.name}>`, says: t(`<${it.name}> is never closed`, `<${it.name}> 没有闭合`), line: lineOf(source, it.at) }); told.push(it.name); } };
  for (const match of source.matchAll(TAGS)) {
    const name = match[3]?.toLowerCase();
    if (!name || EMPTY.has(name)) continue;
    const drawing = open.some((it) => it.name === 'svg' || it.name === 'math');
    if (!match[2]) {
      if (match[0].endsWith('/>') && (drawing || name === 'svg')) continue;
      if (!drawing && BLOCKS.has(name)) {
        const p = open.findLastIndex((it) => it.name === 'p');
        if (p >= 0 && !open.slice(p).some((it) => KEEPS.has(it.name))) { if (name !== 'p') cut = name; close(p); }
      }
      open.push({ name, at: match.index });
      continue;
    }
    const at = open.findLastIndex((it) => it.name === name);
    if (at >= 0) { close(at + 1); open.splice(at, 1); }
    else if (told.includes(name)) told.splice(told.indexOf(name), 1);
    else found.push({ kind: '</>', says: name === 'p' && cut ? t(`<${cut}> cannot stand in a <p>`, `<p> 里不能放 <${cut}>`) : t(`</${name}> has no start tag`, `</${name}> 没有对应的开始标签`), line: lineOf(source, match.index) });
    if (name === 'p') cut = '';
  }
  close(0);
  return found;
}

/** Why the rows of [table] do not line up, merged cells counted. */
function unevenRows(table) {
  let width = -1, section, covered = new Map();
  for (const [index, row] of below(table).filter((it) => it.name === 'tr' && within(it, (up) => up.name === 'table') === table).entries()) {
    if (row.in !== section) { section = row.in; covered = new Map(); }
    const next = new Map([...covered].filter(([, rows]) => rows > 1).map(([column, rows]) => [column, rows - 1]));
    let column = 0, used = covered.size;
    for (const cell of row.inside.filter((it) => it.name === 'td' || it.name === 'th')) {
      const number = (name) => /^[+-]?\d+$/.test(cell.attributes[name] ?? '') ? +cell.attributes[name] : 1;
      const across = Math.min(Math.max(number('colspan'), 1), 1000), down = Math.max(number('rowspan'), 1);
      while (covered.has(column)) column++;
      for (let at = 0; at < across; at++, column++) if (down > 1) next.set(column, down - 1);
      used += across;
    }
    covered = next;
    if (width < 0) width = used;
    else if (used !== width) return t(`row ${index + 1} of the table is ${used} wide, those before it ${width} (merged cells counted)`, `表格第 ${index + 1} 行是 ${used} 格，前面是 ${width} 格（合并的格已算上），请对齐`);
  }
}

function problems(source) {
  const page = parse(source);
  return [...unmatchedTags(source), ...page.all.filter((it) => it.name === 'table').flatMap((it) => { const says = unevenRows(it); return says ? [{ kind: 'table', says, line: lineOf(source, it.at) }] : []; })];
}

/** Each of what was [found] in [source], with a mark of the line it is on. */
const marked = (source, found) => { const lines = source.split('\n'); return found.map((it) => ({ ...it, on: hash(lines[it.line - 1] ?? '') })); };
/** What was [found] and is more than what was wrong before, [had], which may stay. */
const added = (found, had) => byLine([...group(found, (it) => it.kind)].flatMap(([kind, all]) => {
  const old = had.filter((it) => it.kind === kind).map((it) => it.on), more = all.length - old.length, fresh = all.filter((it) => !old.includes(it.on));
  return more <= 0 ? [] : fresh.length >= more ? fresh : all;
}));
/** What is wrong with the tags and tables of [source], and was not [before]. */
const faults = (source, before) => added(marked(source, problems(source)), marked(before, problems(before)));

/** The decoded path when [address] names a file beside the page. */
function relativePath(address) {
  const path = address.trim().split('#')[0].split('?')[0];
  if (!path || /^[\/\\]|^[a-z][a-z0-9+.-]*:/i.test(path)) return null;
  return quietly(() => decodeURIComponent(path), path).replace(/^\.\//, '');
}

/** [path] as an existing file really inside [directory], links on the disk followed. */
function fileIn(directory, path) {
  const parts = path.replaceAll('\\', '/').split('/').filter((it) => it && it !== '.');
  if (/^\/|^\\|^[a-z]:/i.test(path) || !parts.length || parts.some((it) => it === '..' || /[<>:"|?*\u0000-\u001f]/.test(it))) return null;
  const file = join(directory, ...parts);
  return quietly(() => statSync(file).isFile() && realpathSync(file).startsWith(realpathSync(directory) + sep) ? file : null, null);
}

/** Each picture, sound, video, link, style and script of [page], with the attribute that names its file. */
const references = (page) => page.all.filter((it) => ['img', 'audio', 'video', 'source', 'a', 'script', 'link'].includes(it.name)).map((it) => {
  const link = it.name === 'a';
  const named = link || it.name === 'link' ? 'href' : 'src';
  return { it, link, named, address: it.attributes[named] ?? '' };
});

/** [source] with another address where [next] has one for what names a file, or with what it has in the place of the whole tag. */
function rewrite(source, next) {
  let from = 0;
  const parts = [];
  for (const one of references(parse(source))) {
    const { it, named } = one, other = next(one);
    if (other === null) continue;
    parts.push(source.slice(from, it.at), other.startsWith('<') ? other : it.tag.replace(new RegExp(`(\\s${named}\\s*=\\s*)("[^"]*"|'[^']*'|[^\\s"'>]+)`, 'i'), (all, start) => `${start}"${other.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"`));
    from = it.at + it.tag.length;
  }
  return parts.join('') + source.slice(from);
}

const DRIVE = /^[a-z]:[\\/]/i;
/** The path [address] names on this computer, seen from [directory]; null for the web, and for another computer: that one is not even asked, for Windows would tell it who the person is. */
function onThisComputer(directory, address) {
  return quietly(() => {
    const url = new URL(address.trim().replace(DRIVE, 'file:///$&').replace(/%(?![0-9a-f]{2})/gi, '%25'), pathToFileURL(directory) + '/');
    // Written on Windows and read elsewhere, as in WSL, it says nothing.
    if (url.protocol !== 'file:' || !/^(wsl\$|wsl\.localhost)?$/i.test(url.host) || process.platform !== 'win32' && DRIVE.test(url.pathname.slice(1))) return null;
    return fileURLToPath(url);
  }, null);
}
/** Whether [address] is a path of its own on this computer, not one seen from the page. */
const isLocal = (address) => /^(file:|[a-z]:[\\/])/i.test(address.trim());

/** All that is wrong with [source], the page in [directory]. A link may lead to a page still to come, but not to a file or folder that is not there; [links], which it had before, are not asked for. */
function flaws(directory, source, links = []) {
  const found = [...problems(source), ...wrongFormulas(source)];
  for (const { it, link, address } of references(parse(source))) {
    const name = relativePath(address), wrong = (says) => found.push({ kind: address, line: lineOf(source, it.at), says });
    if (link) {
      const to = name ? join(directory, name) : isLocal(address) && onThisComputer(directory, address);
      if (to && !/\.html?$/i.test(to) && !links.includes(address) && !existsSync(to)) wrong(t(`the link leads to ${name ?? to}, which is not there`, `链接的 ${name ?? to} 不存在`));
    } else if (name && !fileIn(directory, name)) wrong(t(`${name} is not beside the page`, `${name} 不在页面旁边`));
  }
  if (!found.length && !/<(?!link\b)[a-z]/i.test(source)) found.push({ kind: 'text', line: 0, says: t('a page is written in HTML, like <h2>Title</h2><p>Words</p>', '内容要写成 HTML，比如 <h2>标题</h2><p>文字</p>') });
  // A page that breaks off within a tag shows it only when something comes after.
  if (!found.length && !/<(?:html|body)\b/i.test(source)) found.push(...problems(`<html><body>\n${source}\n</body></html>`).slice(0, 1).map((it) => ({ ...it, line: 0 })));
  // A page may have its reasons for these, so each is said only once.
  const scripts = [...source.matchAll(TAGS)].filter((it) => /^script$/i.test(it[1])), hint = (kind, where, says) => {
    const [first] = scripts.map((it) => it.index + (where(it[0]) ?? NaN)).filter((at) => at >= 0);
    if (first !== undefined) found.push({ kind, once: true, line: lineOf(source, first), says });
  };
  hint('program', (script) => /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/.test(script) ? script.match(/\b(http|ws)s?:\/\/(localhost|127\.0\.0\.1)\b/i)?.index : undefined,
    t('no program of its own is needed: what its controls hold is saved into the file by itself, and a click on a link to a script beside the page runs that; what it writes into the page is on the screen at once', '不用另起后台：控件的值会自动存进文件；链接到旁边的脚本，点了就运行，它改了页面文件，屏幕上马上就变'));
  hint('drawn', (script) => { const { length } = script.match(TAG)[0], made = parse(script.slice(length)).all.find(keeps); return made ? length + made.at : script.match(/\.type\s*=\s*["'`](checkbox|radio|range|number|date|text)\b|\bcreateElement\(\s*["'`]select\b/)?.index; },
    t('controls that a script draws are not saved; those that the user is to tick or fill in for good go into the HTML itself', '脚本画出来的控件存不住：要留住用户勾的、填的，就把控件直接写在 HTML 里'));
  return marked(source, found);
}
const report = (path, found, end) => found.map((it) => `${path}${it.line ? ':' + it.line : ''}  ${it.says}`).join('\n') + (end ? '\n' + end : '');

// ---- the files ----

/** The lines end as a browser reads them. */
const normal = (said) => said.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trimEnd() + '\n';
/** What [bytes] say, also when a Windows shell wrote them in one of its own encodings. */
const decodeBytes = (bytes) => normal(bytes[0] === 0xFF && bytes[1] === 0xFE ? new TextDecoder('utf-16le').decode(bytes)
  : quietly(() => new TextDecoder('utf-8', { fatal: true }).decode(bytes), null) ?? quietly(() => new TextDecoder('gb18030', { fatal: true }).decode(bytes), null) ?? bytes.toString('utf8'));
/** What loads the bar, also by a path that leads elsewhere: the page gets the right line for it. */
const LOADS = /<script\b[^<>]*\bsrc\s*=\s*(["'])(?:[^"'<>]*[/\\])?\.nav\.js\1[^<>]*>\s*<\/script>\n?/gi;
const withoutBar = (bytes) => normal(decodeBytes(bytes).replace(LOADS, ''));
const read = (file) => withoutBar(readFileSync(file));

function replace(file, words, then = () => {}) {
  // Two may write the same page at the same moment.
  const next = join(dirname(file), `.${basename(file)}.${process.pid}.tmp`);
  writeFileSync(next, words);
  try { const said = then(next); renameSync(next, file); return said; } finally { remove(next); }
}
/** Which file or folder it is, when it was written and how long it is. It keeps its number wherever it is moved on its drive. Except on Windows, another may get that later, so when it was made belongs to it; where
 * that is not said, as in WSL, there is none. Windows itself gives a file that takes the name of another one the time that one was made. */
function stateOf(file) {
  const it = statSync(file, { bigint: true });
  return { id: process.platform === 'win32' ? `${it.dev} ${it.ino}` : it.birthtimeNs ? `${it.ino} ${it.birthtimeNs}` : '', at: `${it.mtimeNs}`, size: `${it.size}` };
}
/** Writes a page with the bar's line at its end, and says its state. When it was written stays, for nobody wrote it anew. */
function write(file, words) {
  const { atimeMs, mtimeMs } = statSync(file);
  // With this mark every Windows program, old ones too, reads the Chinese in it.
  return replace(file, '\uFEFF' + words + LINE + '\n', (next) => { utimesSync(next, atimeMs / 1000, mtimeMs / 1000); return stateOf(next); });
}
/** What the page says, with the numbers it lacked when nobody has checked it since it was written; [again] when there were any. */
function opened(file) {
  const now = read(file), source = numbered(now), again = source !== now;
  if (again) write(file, source);
  return { source, again };
}

/** The pages by their paths, those thrown away among them; the folders that have a bar, the looks that lie there, and what else there is. */
function findPages(root) {
  const pages = new Map(), bars = new Set(), looks = [], others = [];
  const into = (folder) => {
    for (const it of readdirSync(join(root, folder), { withFileTypes: true })) {
      const path = folder ? folder + '/' + it.name : it.name;
      if (it.name === BAR) bars.add(folder);
      else if (LOOK.test(it.name)) looks.push(path);
      else if (it.name.startsWith('.')) continue;
      else if (it.name.endsWith('.html') && !it.isDirectory()) pages.set(path, join(root, path));
      else { others.push(path); if (it.isDirectory() && !it.name.endsWith(FILES)) into(path); }
    }
  };
  into('');
  return { pages: new Map([...pages].sort(([a], [b]) => a < b ? -1 : 1)), bars, looks, others };
}

/** Puts the bar of folders into [root] and beside every page, the same everywhere: a browser may let a page have only what lies in its own folder. */
function writeBars(root, { pages, bars }) {
  const names = [...pages.keys()].filter((it) => !inTrash(it)).map((it) => it.slice(0, -5));
  // A folder is a list of its name and what is in it, a page its name.
  const nested = (folder, all) => [folder, ...[...group(all.filter((it) => it.includes('/')), (it) => it.split('/')[0])].map(([name, some]) => nested(name, some.map((it) => it.slice(name.length + 1)))), ...all.filter((it) => !it.includes('/'))];
  const host = setPort(root);
  const code = '\uFEFF' + readFileSync(join(HERE, 'nav.js'), 'utf8').replaceAll('{name}', () => basename(root).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).replaceAll('{port}', host.port).replaceAll('{key}', host.key).replaceAll('{zh}', zh)
    .replaceAll('{formula}', () => FORMULA).replaceAll('{verbatim}', VERBATIM.join()).replaceAll('{runs}', Object.keys(RUNS).join('|')).replaceAll('{passing}', PASSING.map((it) => `[type=${it}]`).join()).replaceAll('{others}', OTHERS.map((it) => `script[src*=${it} i]`).join())
    .replaceAll('{pages}', Buffer.from(JSON.stringify(nested('', names))).toString('base64'));
  const folders = new Set([...pages.keys()].filter((it) => it.includes('/')).map((it) => posix.dirname(it)));
  for (const it of bars) if (it && !folders.has(it)) quietly(() => { unlinkSync(join(root, it, BAR)); tidy(root, join(root, it)); });
  const entry = readFileSync(join(HERE, 'open.html'), 'utf8');
  if (quietly(() => readFileSync(join(root, ENTRY), 'utf8'), '') !== entry) quietly(() => replace(join(root, ENTRY), entry));
  const same = quietly(() => readFileSync(join(root, BAR), 'utf8') === code, false);
  // The one in the root says what the others are, so it comes last. What cannot be written now is tried the next time.
  const late = [...folders].filter((it) => !same || !bars.has(it)).filter((it) => !quietly(() => { replace(join(root, it, BAR), code); return true; }));
  if (!same && !late.length) quietly(() => replace(join(root, BAR), code));
}
/** Removes [folder] and those above it, as far as nothing is in them but a bar. */
function tidy(root, folder) {
  for (; folder !== root && !TRASH.some((it) => folder === join(root, it)) && readdirSync(folder).every((it) => it === BAR); folder = dirname(folder)) { remove(join(folder, BAR)); rmdirSync(folder); }
}

// ---- looks that pages share ----

/** The file beside a page that has the looks of the template it names: a browser may let a page have only what lies in its own folder. */
const lookOf = (name) => `.${name}.css`, LOOK = /^\.([^/\\]+)\.css$/;
/** Its first line, by which it is known to be made here. */
const madeFrom = (path) => `/* ${t('Made from', '来自')} ${path}${t('. Change it there.', '，要改就改那一页')} */\n`, MADE = /^\uFEFF?\/\*[^\n]*(?:Templates|模板)\/[^\n]*\.html[^\n]*\*\/\n/;
/** What can only stand before that in a page. */
const START = /^(?:\s*(?:<!--[^]*?-->|<[!?][^>]*>|<(?:html|head)\b(?:"[^"]*"|'[^']*'|[^'">])*>))*/i;

/** The templates [page] has its looks from; null when nothing at all says how it looks. */
function templatesOf({ all }) {
  const styles = all.filter((it) => it.name === 'style' || it.name === 'link' && /\bstylesheet\b/i.test(it.attributes.rel));
  return styles.length ? styles.flatMap((it) => LOOK.exec(relativePath(it.attributes.href ?? ''))?.[1] ?? []) : null;
}
/** The looks of each template: what is in the style of a page in the folder of templates, with the pictures that names. */
const readTemplates = (pages) => new Map([...pages].filter(([path]) => TEMPLATES.includes(posix.dirname(path))).flatMap(([path, file]) => {
  const css = quietly(() => parse(read(file)).all.filter((it) => it.name === 'style').map((it) => it.inside.join('').trim()).join('\n'));
  return css ? [[posix.basename(path, '.html'), '\uFEFF' + madeFrom(path) + withPictures(dirname(file), css) + '\n']] : [];
}));
/** [source] with the looks of the template [name], unless it says by itself how it looks. Without a doctype a browser lays it out as it did in 1998, but not while it is written in. */
const withLooks = (source, name) => !name || templatesOf(parse(source)) ? source
  : source.replace(START, (start) => `${/<!doctype/i.test(start) ? '' : '<!doctype html>'}${start && start + '\n'}<link rel="stylesheet" href="${lookOf(name)}">${start ? '' : '\n'}`);

/** Puts the looks of the [templates] beside each page that names them, and takes them away where none does. Those of a template that is gone stay as they were, also with a page that is moved. */
function writeLooks(root, now, templates, looks) {
  const there = new Map(looks.map((path) => [path, quietly(() => readFileSync(join(root, path), 'utf8'), '')]));
  const named = new Map([...now].flatMap(([place, it]) => it.gone ? [] : (it.looks ?? []).map((name) => [posix.join(posix.dirname(place), lookOf(name)), name])));
  for (const [path, name] of named) {
    const css = templates.get(name) ?? [...there].find(([other, said]) => posix.basename(other) === lookOf(name) && MADE.test(said))?.[1];
    // A file of this name that was not made here is somebody's own.
    if (css && there.get(path) !== css && (!there.has(path) || MADE.test(there.get(path)))) quietly(() => replace(join(root, path), css));
  }
  for (const [path, said] of there) if (!named.has(path) && MADE.test(said)) quietly(() => { remove(join(root, path)); tidy(root, dirname(join(root, path))); });
}

// ---- what was there before ----

const git = (root, words, input = '') => execFileSync('git', ['-c', 'safe.directory=*', '-c', 'core.quotePath=false', '-c', 'core.autocrlf=false', '-C', root, ...words], { input, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });

/** Keeps everything as it is now, so that all can be brought back, except what is [BIG]: a video would be kept anew as a whole each time it changes, and a hook is given only some seconds. */
function snapshot(root) {
  quietly(() => {
    if (!existsSync(join(root, '.git'))) git(root, ['init', '-q']);
    const ignored = join(root, '.gitignore'), lock = join(root, '.git', 'index.lock');
    if (!existsSync(ignored)) writeFileSync(ignored, [BAR, `/${ENTRY}`, '.*.tmp', `/${PROGRAM}/`, ''].join('\n'));
    const last = +quietly(() => git(root, ['log', '-1', '--format=%ct']).toString(), 0) * 1000;
    if (Date.now() - last < EVERY) return;
    // One that was ended midway has left it behind, and with it there git would never write again.
    if (quietly(() => Date.now() - statSync(lock).mtimeMs > EVERY)) remove(lock);
    const changed = git(root, ['status', '--porcelain', '-z', '-uall', '--no-renames']).toString().split('\0').filter(Boolean).map((it) => it.slice(3)), big = changed.filter((it) => quietly(() => statSync(join(root, it)).size > BIG));
    if (changed.length === big.length) return;
    git(root, ['add', '-A', '--pathspec-from-file=-', '--pathspec-file-nul'], ['.', ...big.map((it) => ':(exclude,literal)' + it)].join('\0'));
    git(root, ['-c', 'user.name=HTML Notebook', '-c', 'user.email=html-notebook@localhost', 'commit', '-q', '-m', t('snapshot', '快照')]);
  });
}

// ---- what is remembered ----

/** Every three words of a page that follow one another, as numbers; three signs of Chinese, which has no spaces to tell words by. */
function phrases(source) {
  const words = source.replace(TAGS, ' ').match(/[\u3000-\u9fff\uff00-\uffef]|[^\s\u3000-\u9fff\uff00-\uffef]+/g) ?? [], all = new Set();
  for (let at = 2; at < words.length; at++) {
    let sum = 0;
    for (const sign of `${words[at - 2]} ${words[at - 1]} ${words[at]}`) sum = Math.imul(sum ^ sign.codePointAt(0), 16777619);
    all.add(sum >>> 0);
  }
  return all;
}
/** What is kept of a page in [directory] that says [source]: a mark of that, some of its phrases, the templates it has its looks from, its links to what is on this computer, and what is wrong with it. */
function gist(directory, source) {
  const page = parse(source), links = [...new Set(references(page).filter(({ link, address }) => link && (relativePath(address) || isLocal(address))).map((it) => it.address))];
  return { text: hash(source), some: [...Uint32Array.from(phrases(source)).sort().slice(0, 40)], looks: templatesOf(page), links, had: flaws(directory, source, links).map(({ kind, on }) => ({ kind, on })) };
}

const MEMORY = 'places.json';
/** What the last check knew, by its place, the path from the root. Of a page: its state, its gist, and `since` when it is known. Without `at` it has to be written, or read again. One that is not right has in `known` what
 * it was before that. One that was moved has in `from` where it was, the last place first, and in `old` the links it had at the earliest of these, until its links are put right. Of all else that links lead to: its state.
 * What is `gone` is kept for a week, and as long as anything links to it; `to` is where it is now.
 * The first check goes by the last snapshot; null when there is none. */
function recall(root) {
  const kept = quietly(() => JSON.parse(readFileSync(join(root, PROGRAM, MEMORY), 'utf8')));
  if (kept) return new Map(Object.entries(kept));
  if (!existsSync(join(root, '.git'))) return null;
  return quietly(() => {
    const rows = git(root, ['ls-tree', '-r', '-z', 'HEAD']).toString().split('\0').map((it) => /^\d+ blob (\w+)\t(.*\.html)$/s.exec(it)).filter((it) => it && !it[2].includes(FILES + '/') && !/(^|\/)\./.test(it[2]));
    const all = git(root, ['cat-file', '--batch'], rows.map((it) => it[1] + '\n').join('')), was = new Map();
    let at = 0;
    for (const [, , place] of rows) {
      const from = all.indexOf(10, at) + 1, size = +all.toString('latin1', at, from).split(' ')[2];
      was.set(place, { ...gist(dirname(join(root, place)), withoutBar(all.subarray(from, from + size))), since: 0 });
      at = from + size + 1;
    }
    return was;
  }, null);
}

/** Whether it is still in the state in which it was [seen]. */
const unchanged = (seen, state) => !!seen && !!state && seen.at === state.at && seen.size === state.size && (seen.id === state.id || !state.id);
/** Each of the [pages] as it is [now]; only one that is not in the state it [was] is read. */
function takeStock(pages, was, states, time) {
  const now = new Map();
  for (const [place, file] of pages) {
    const seen = was?.get(place), state = states.get(place);
    if (state && !(unchanged(seen, state) && !seen.gone && seen.looks !== undefined)) quietly(() => {
      const bytes = readFileSync(file), source = withoutBar(bytes), text = hash(source);
      if (!source.trim()) return;
      // Where one was gone, only the same one is known again.
      const { gone, to, ...before } = seen?.gone && seen.text !== text ? {} : seen ?? {}, { links, had } = before;
      now.set(place, { ...before, ...before.text === text ? { looks: templatesOf(parse(source)) } : { ...gist(dirname(file), source), known: before.known ?? { links, had } }, ...state, since: before.since ?? (was ? time : 0) });
      if (decodeBytes(bytes) !== numbered(source) + LINE + '\n') now.get(place).at = '';
    });
    if (!now.has(place) && seen) now.set(place, { ...seen });
  }
  return now;
}

// ---- links follow what was moved ----

// A link writes a place, but means what is there. The system gives each file and folder a number that stays with it wherever it is moved. Which one was at which place is remembered of every page, and of all else that
// links lead to. So whatever was moved, what a link leads to, the page it stands on or a folder around either, one rule puts it right: it leads from where the page is now to where the other is now. Where
// something new has taken the place, the link stays with the place. Nobody is told, and a page has nothing in it but plain addresses.

/** The place that [address] names on the page at [place]: its path from the root, or a whole one on another drive; null for the web. */
const named = (root, place, address) => { const path = onThisComputer(dirname(join(root, place)), address); return path && (relative(root, path).split(sep).join('/') || '.'); };
/** The way from the page at [place] to what is at [to], written as [address] was. */
function addressOf(root, place, to, address) {
  const file = resolve(root, to), way = relative(dirname(join(root, place)), file), [, slash, rest = ''] = /^[^?#]*?([\\/]?)([?#].*)?$/s.exec(address.trim());
  const path = isLocal(address) || isAbsolute(way) ? 'file://' + file.replace(DRIVE, '/$&') : way || '.';
  return path.split(sep).join('/').replaceAll('%', '%25').replaceAll(' ', '%20').replaceAll('#', '%23').replaceAll('?', '%3F') + (slash && '/') + rest;
}

const outside = (place) => /^(\.\.(\/|$)|\/|[a-z]:)/i.test(place), drives = new Map();
/** What a program of Windows itself answers. */
const askWindows = (name, words) => { const folder = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32'); return execFileSync(join(folder, name), words, { cwd: folder, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, windowsVerbatimArguments: true, timeout: 8000 }).toString(); };
/** Whether it can be told what is at [place]. Outside of the notebook that is of use only on Windows, which finds a file by its number, and on its own drives: one on another computer would have everybody wait. */
function near(place) {
  if (!outside(place)) return true;
  if (process.platform !== 'win32' || place.startsWith('/')) return false;
  const drive = place.slice(0, 2);
  if (drive !== '..' && !drives.has(drive)) drives.set(drive, quietly(() => !!askWindows('mountvol.exe', [drive, '/L']), false));
  return drive === '..' || drives.get(drive);
}
const stateAt = (root, place) => quietly(() => stateOf(resolve(root, place)), null);
/** Where Windows has [some] things now that were on this [drive], by their numbers. What was deleted is nowhere, also when it is in Windows' own bin. */
function askNumbers(root, drive, some) {
  const all = [];
  for (let at = 0; at < some.length; at += 300) {
    const numbers = some.slice(at, at + 300).map((it) => '0x' + BigInt(it.id.split(' ')[1]).toString(16).padStart(16, '0')).join(' ');
    // It is asked for one at a time, answers in the letters of its own language unless told otherwise, and fails for one that was deleted.
    const said = quietly(() => askWindows('cmd.exe', ['/d', '/c', `"chcp 65001>nul & (for %i in (${numbers}) do @fsutil file queryFileNameById ${drive}\\ %i) & exit 0"`]), '');
    all.push(...[...said.matchAll(/\\\\\?\\([^\r\n]+)/g)].map((it) => it[1]).filter((it) => !/^.:\\\$Recycle\.Bin\\/i.test(it)));
  }
  return all.map((path) => relative(root, path).split(sep).join('/')).map((place) => [place, stateAt(root, place)]).filter(([, it]) => it);
}

const sameFile = (a, b) => a.id && a.id === b.id;
/** The one of [list] with the highest score, if any has one. */
const best = (list, score) => list.map((it) => [it, score(it)]).reduce((a, b) => b[1] > a[1] ? b : a, [undefined, 0])[0];
/** How much of what a page said, [some] of its phrases, is among [all] of another. */
const share = ({ some = [] }, all) => some.filter((one) => all.has(one)).length / some.length;
/** Whether the page [here] is the one that was there, maybe with something written in it. */
const samePage = (here, it) => here.text === it.text || sameFile(here, it) || share(it, new Set(here.some)) > 0.3;
const ending = (a, b) => { let same = 0; while (same < a.length && a.at(-1 - same) === b.at(-1 - same)) same++; return same; };

/** Brings what [was] known up to date with the pages there are [now] and all the [others]: where each thing is that is not where it was, and of each page that came from elsewhere, from where. */
function trace(root, others, was, now, time) {
  const pages = [...now], numbers = new Map(pages.map(([place, it]) => [it.id, place])), lost = [], found = new Map(), said = new Map();
  for (const [place, it] of was) {
    const page = now.get(place), here = page || it.text ? null : near(place) ? stateAt(root, place) : it;
    if (here) now.set(place, { ...here, id: here.id || it.id });
    // A page may be gone though there is one in its place, which is new here then.
    else if (!page || it.text && !it.gone && (it.id && numbers.has(it.id) ? numbers.get(it.id) !== place : !samePage(page, it))) { lost.push([place, it]); if (page) page.since = time; }
  }
  /** How like the page [one] now at [other] is to [it] that was at [place]: it says the same, or most of it; nothing when it is another one. */
  const like = ([place, it], [other, one]) => {
    if (it.text !== one.text && !said.has(other)) said.set(other, phrases(quietly(() => read(join(root, other)), '')));
    const much = it.text === one.text ? 5 : share(it, said.get(other));
    return much > 0.5 ? much + Math.min(ending(place, other), 50) / 100 : 0;
  };
  /** Has each of those not [found] yet that are [meant] be the one of [all] with the highest score. */
  const search = (meant, all, score) => {
    const left = lost.filter(([place, it]) => !it.to && !found.has(place) && meant(it, now.has(place))), there = left.length ? all(left) : [];
    for (const one of left) { const to = best(there, (other) => score(one, other)); if (to) found.set(one[0], to[0]); }
  };
  const same = ([, it], [, one]) => sameFile(it, one) ? 1 : 0;
  // What was found nowhere once is deleted, unless a page is written again.
  const fresh = (it, taken) => !taken && (it.text ? !it.gone : it.at);
  let files; const elsewhere = () => files ??= others.map((place) => [place, stateAt(root, place)]).filter(([, one]) => one);
  // By its number: among the pages, among all else in the notebook, and on Windows wherever it is.
  search(() => true, () => pages, same);
  search(fresh, elsewhere, same);
  if (process.platform === 'win32') search((it, taken) => it.id && fresh(it, taken), (left) => {
    // Of the pages, those that any link leads to.
    const linked = new Set(left.some(([, it]) => it.text) ? [...was].flatMap(([place, it]) => (it.links ?? []).map((address) => named(root, place, address))) : []);
    return [...group(left.filter(([place, it]) => !it.text || linked.has(place)), ([place]) => DRIVE.test(place) ? place.slice(0, 2) : resolve(root).slice(0, 2))].flatMap(([drive, some]) => askNumbers(root, drive, some.map(([, it]) => it)));
  }, same);
  // Copied there and removed here, or written anew and moved at once, it has another number.
  search((it, taken) => !it.text && fresh(it, taken), elsewhere, ([place, it], [other, one]) => Math.abs(one.at - it.at) < 1e6 && one.size === it.size && basename(place) === basename(other) ? 1 : 0);
  search((it) => it.text, (left) => {
    // A page may have been written elsewhere first, and taken away here only later that day.
    const taken = new Set(found.values()), since = left.some(([place, it]) => !it.gone && !now.has(place)) ? time - DAY : time;
    return pages.filter(([place, it]) => it.since >= since && !taken.has(place));
  }, (one, other) => { const much = like(one, other); return much && much + (other[1].since === time ? 5 : 0); });
  for (const [place, it] of lost) {
    const gone = it.gone ?? time, to = found.get(place);
    // Where the system has numbers, a file that is not found is deleted.
    if (!now.has(place)) now.set(place, to ? { gone, to } : it.to || it.text || !stateOf(root).id ? { ...it, gone } : { gone });
  }

  /** Whether what was at [old] is not there any more, but may be what is at [place]. */
  const moved = ([old, it], place) => { const here = now.get(old); return found.has(old) ? found.get(old) === place : !here?.text || !!here.gone || !samePage(here, it); };
  const known = [...was].filter(([, it]) => it.text);
  for (const [place, it] of pages) {
    const before = was.get(place) ?? {};
    if (sameFile(before, it)) continue;
    const from = known.find(([, one]) => sameFile(one, it)) ?? (before.text === it.text ? null : best(known, (one) => {
      if (one[0] === place) return samePage(it, one[1]) ? 8 : 0;
      const much = like(one, [place, it]);
      return much && much + (!moved(one, place) ? 0 : one[1].gone ? 4 : 5);
    }));
    if (!from || from[0] === place) continue;
    const [old, one] = from;
    it.from = [old, ...one.from ?? []];
    // A copy is a page of its own: only what leads nowhere from here is read as it was there.
    if (!moved(from, place)) { it.old = []; continue; }
    it.old = one.old ?? one.links;
    it.known = one.known ?? { links: one.links, had: one.had };
    it.since = Math.min(it.since, one.since);
    found.set(old, place);
  }
  for (const [place, it] of lost) if (found.has(it.to) && now.get(place).gone) now.set(place, { ...it, to: found.get(it.to) });
}

/** What is [known] of [place], where a link may have written it in other letters, small or capital. */
const known = (all, place) => all.get(place) ?? [...all].find(([one]) => one.toLowerCase() === place.toLowerCase())?.[1];

/** Has every link lead to where what it means is [now], and puts in the bar's line and the numbers where they lack, and the line of the template [usual] where nothing says how the page looks. */
function relink(root, pages, was, now, remember, usual, time) {
  const linked = new Set(), work = [];
  const there = (place) => { const it = now.get(place); return it ? !it.gone : !near(place) || existsSync(resolve(root, place)); };
  /** Where what was at [place] is now, or was last; nothing for what nobody knows. */
  const where = (place) => { if (!place || there(place)) return place; const it = known(now, place); return it && (it.to ?? place); };
  /** Whether what was at [before] came along to [place], whatever is there now. */
  const cameAlong = (before, place) => now.get(place)?.from?.includes(before) || was.has(before) && sameFile(was.get(before), now.get(place) ?? stateAt(root, place) ?? {});
  for (const [place, it] of now) {
    if (!pages.has(place) || !it.links) continue;
    const { from = [], old = [] } = it, next = new Map();
    /** Where [address] leads now, read as on the page when it is [at] that place. */
    const read = (address, at = place) => {
      const here = named(root, place, address), there = named(root, at, address);
      return at !== place && cameAlong(there, here) ? here : where(there) ?? there;
    };
    const led = old.map((address) => read(address, from.at(-1))), leads = old.length ? it.links.map((address) => read(address)) : [];
    // Whoever moved it may have seen to its links: then more of what they led to is led to from here than is written as it was.
    const seenTo = led.filter((to) => leads.includes(to)).length > old.filter((address) => it.links.includes(address)).length;
    for (const address of it.links) {
      // What it had there is read as it was there. What was written since is read from here, or else from there, if that leads to anything.
      const to = !from.length ? read(address) : old.includes(address) && !seenTo ? read(address, from.at(-1))
        : [place, ...from].map((at) => read(address, at)).find((to) => led.includes(to) || existsSync(resolve(root, to))) ?? read(address);
      linked.add(to);
      if (to !== named(root, place, address)) next.set(address, addressOf(root, place, to, address));
    }
    if (it.known?.links) it.known.links = it.known.links.map((address) => next.get(address) ?? address);
    work.push([place, it, next]);
  }
  for (const it of now.values()) if (it.to) linked.add(it.to);
  for (const [place, it] of now) if (!pages.has(place) && !linked.has(place) && near(place) && !(time - it.gone < KEPT)) now.delete(place);
  for (const place of linked) if (!now.has(place) && near(place)) { const it = stateAt(root, place); if (it) now.set(place, it); }
  // A page that is written becomes another file, so what is known comes first.
  if (work.some(([, it, next]) => next.size || !it.at)) remember();
  for (const [place, it, next] of work) try {
    if (next.size || !it.at) {
      const file = pages.get(place), source = read(file), words = numbered(withLooks(rewrite(source, ({ link, address }) => link && next.get(address) || null), usual));
      if (hash(source) !== it.text) throw Error('Written meanwhile');
      const state = write(file, words);
      Object.assign(it, gist(dirname(file), words), state);
    }
    delete it.from; delete it.old;
  } catch { it.at = ''; }
}

// ---- what is said ----

/** What is wrong with what was written since the last check, or with [every] page; one that was found wrong is looked at until it is right. After that every page has its bar and the looks of the templates it names,
 * and each link leads to where what it means is now. Whatever ends this midway, the next one goes on from there. A [quiet] one, that nobody waits for, does nothing while any page is being written. */
export function check(root, every = false, quiet = false) {
  const { pages, bars, looks, others } = findPages(root), time = Date.now(), memory = join(root, PROGRAM, MEMORY), says = [];
  writeBars(root, { pages, bars });
  const states = new Map([...pages].map(([place, file]) => [place, quietly(() => stateOf(file))]));
  if (quiet && [...states.values()].some((it) => Math.abs(time - it?.at / 1e6) < 2000)) return '';
  const was = recall(root), now = takeStock(pages, was, states, time), templates = readTemplates(pages), usual = DEFAULTS.find((it) => templates.has(it));
  // Nothing is given to a page that does not ask for it, unless the person has a template for just these.
  if (usual) for (const it of now.values()) if (!it.gone && it.looks === null) Object.assign(it, { looks: [usual], at: '' });
  writeLooks(root, now, templates, looks);
  const remember = () => { const words = JSON.stringify(Object.fromEntries(now)); if (quietly(() => readFileSync(memory, 'utf8')) !== words) quietly(() => replace(memory, words)); };
  trace(root, others, was ?? new Map(), now, time);
  relink(root, pages, was ?? new Map(), now, remember, usual, time);
  for (const [place, it] of now) if (pages.has(place) && (every || it.known)) quietly(() => {
    // What was thrown away need not be right.
    if (inTrash(place)) { delete it.known; return; }
    const directory = dirname(pages.get(place)), source = read(pages.get(place)), found = it.known ? added(flaws(directory, source, it.known.links), it.known.had ?? []) : [];
    if (found.every((one) => one.once)) delete it.known;
    const all = every ? byLine(flaws(directory, source)) : found;
    if (all.length) says.push(report(place, all, all.every((one) => one.once) ? '' : t('Just fix this file.', '把这个文件改好就行。')));
  });
  remember();
  return says.join('\n');
}
/** Where what was at [place] is now; null when it is nowhere. It may have been moved this moment: unless it is where the last check saw it, it is looked for. A [quiet] look does not search again for what that did not find. */
function whereIs(root, place, quiet = false) {
  if (!near(place) || existsSync(resolve(root, place))) return place;
  for (let looked = false; ; looked = true) {
    const all = recall(root) ?? new Map(), it = known(all, place);
    if (it?.to && unchanged(all.get(it.to), stateAt(root, it.to))) return it.to;
    if (looked || quiet && it?.gone && !it.to) return null;
    check(root, false, quiet);
  }
}

/** Where [root] is, as short as a shell takes it. */
const shortPath = (root) => dirname(root) === homedir() ? '~/' + basename(root) : root.replaceAll('\\', '/');
/** The first two levels of folders that hold pages: one line for each at the top. */
export function folderList(root) {
  const holds = (folder) => readdirSync(folder, { withFileTypes: true }).some((it) => it.isDirectory() ? holds(join(folder, it.name)) : it.name.endsWith('.html'));
  const folders = (folder) => readdirSync(folder, { withFileTypes: true }).filter((it) => it.isDirectory() && !it.name.startsWith('.') && !it.name.endsWith(FILES) && !(folder === root && inTrash(it.name)) && holds(join(folder, it.name))).map((it) => it.name).sort();
  const lines = folders(root).map((top) => [top, folders(join(root, top)).join(', ')].filter(Boolean).join(': '));
  return lines.length ? t(`The user's notebook is in ${shortPath(root)}/, and the html-notebook skill says how to use it. Its folders now:`, `用户的笔记本在 ${shortPath(root)}/，用法见 html-notebook。现在的文件夹：`) + '\n' + lines.join('\n') : '';
}

function writeNote(file, words) {
  mkdirSync(dirname(file), { recursive: true });
  for (const it of readdirSync(dirname(file))) quietly(() => { if (Date.now() - statSync(join(dirname(file), it)).mtimeMs > KEPT) unlinkSync(join(dirname(file), it)); });
  writeFileSync(file, words);
}

/** How the folders differ from what this conversation was told, except what its own command [raw] names; from now on it knows. */
function folderChanges(told, now, raw) {
  const known = quietly(() => readFileSync(told, 'utf8'), '');
  if (known === now) return '';
  writeNote(told, now);
  if (!known) return '';
  const folders = (words) => new Map(words.split('\n').slice(1).map((line) => [line.split(': ')[0], (line.split(': ')[1] ?? '').split(', ').filter(Boolean)]));
  const [old, fresh] = [folders(known), folders(now)];
  const change = (a, b) => [[t('gone: ', '少了 '), a.filter((it) => !b.includes(it))], [t('new: ', '多了 '), b.filter((it) => !a.includes(it))]].map(([says, names]) => [says, names.filter((it) => !raw.includes(it))]).filter(([, names]) => names.length).map(([says, names]) => says + names.join(', ')).join('; ');
  const all = [['', change([...old.keys()], [...fresh.keys()])], ...[...fresh.keys()].filter((it) => old.has(it)).map((it) => [it + '/ ', change(old.get(it), fresh.get(it))])].filter(([, says]) => says);
  return all.length ? t('The folders have changed. ', '文件夹变了。') + all.map((it) => it.join('')).join('; ') : '';
}

/** What the hook of [agent] is answered, in that program's own form; empty when there is nothing to say. */
export function hookReply(root, agent, raw) {
  // Trimmed also of the mark PowerShell may put before it.
  const text = raw.trim(), asked = text ? JSON.parse(text) : {}, gemini = agent === 'gemini', called = asked.hook_event_name || asked.hookEventName || '';
  const event = { sessionStart: 'SessionStart', postToolUse: 'PostToolUse', AfterTool: 'PostToolUse' }[called] ?? called;
  // Cursor may run the hooks of Claude Code too; where it has its own, those speak.
  if (agent !== 'cursor' && asked.cursor_version && quietly(() => readFileSync(join(homedir(), '.cursor', 'hooks.json'), 'utf8').includes('hook cursor'), false)) return '';
  const name = String(asked.conversationId || asked.session_id || asked.conversation_id || agent).replace(/[^\p{L}\p{N}]/gu, '-').slice(-80);
  const worked = join(root, PROGRAM, 'worked', name), told = join(root, PROGRAM, 'told', name), touched = raw.includes(basename(root));
  const now = () => { const says = [check(root), folderChanges(told, folderList(root), raw)].filter(Boolean).join('\n'); wake(root); return says; };
  let says = '';
  if (event === 'SessionStart') {
    // What is there before the first snapshot may stay as it is.
    if (!existsSync(join(root, '.git'))) snapshot(root);
    quietly(() => check(root));
    snapshot(root);
    launch(root);
    writeNote(told, folderList(root));
    says = [asked.source === 'compact' ? COMPACTED : '', folderList(root)].filter(Boolean).join('\n\n');
  // Gemini may only be spoken to before the model's next turn.
  } else if (gemini && event === 'PostToolUse') { if (touched) writeNote(worked, ''); }
  else if (gemini && event === 'PreInvocation') { if (existsSync(worked)) { unlinkSync(worked); says = now(); } }
  else if (event === 'PostToolUse' && touched) says = now();
  if (!says) return gemini ? '{}' : '';
  const own = agent === 'cursor' || asked.cursor_version ? { additional_context: says } : agent === 'copilot' ? { additionalContext: says } : {};
  // Only plain letters, for PowerShell, through which some run it, may spoil the others.
  return JSON.stringify(gemini ? { injectSteps: [{ systemMessage: { systemMessage: says } }] } : { hookSpecificOutput: { hookEventName: called, additionalContext: says }, ...own })
    .replace(/[\u0080-\uffff]/g, (it) => '\\u' + it.charCodeAt(0).toString(16).padStart(4, '0'));
}

// ---- for the pages in a browser ----

const PORT = 8918, BODY = 32 * 1024 * 1024;
const TYPES = { html: 'text/html;charset=utf-8', js: 'text/javascript;charset=utf-8', css: 'text/css;charset=utf-8',
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', aac: 'audio/aac', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };
const typeOf = (file) => TYPES[extname(file).slice(1).toLowerCase()] ?? 'application/octet-stream';

/** Where the program in the background listens, and the key a page shows it; the same from the first time on. */
const config = (root) => quietly(() => JSON.parse(readFileSync(join(root, PROGRAM, 'server.json'), 'utf8')), {});
function setPort(root, to) {
  const now = config(root), port = to || now.port || PORT;
  if (now.key && now.port === port) return now;
  return writeConfig(root, { ...now, port, key: now.key ?? randomBytes(32).toString('hex') });
}
function writeConfig(root, next) {
  mkdirSync(join(root, PROGRAM), { recursive: true });
  replace(join(root, PROGRAM, 'server.json'), JSON.stringify(next));
  return next;
}

const LOGIN = ['HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'HTML Notebook'];
const reg = (what, ...words) => execFileSync('reg.exe', [what, ...LOGIN, ...words], { stdio: 'ignore', windowsHide: true });
export const atHome = (root) => dirname(realpathSync(root)) === realpathSync(userInfo().homedir);
/** An app such as DeepSeek Harness runs this as itself: started again, it would open its window. */
const NODE = process.versions.electron ? 'node' : process.execPath;
/** [what] of this program as a command of its own on Windows, without a window. */
const command = (what) => `conhost.exe --headless "${NODE}" "${join(HERE, 'notebook.mjs')}" ${what}`;
/** Has Windows start it too whenever the person logs in. Whoever takes it out there is not overruled. */
function login(root) {
  // Only the pages in the person's home, whatever the surroundings call home: a copy to try something out is not started for ever.
  if (process.platform !== 'win32' || !atHome(root)) return;
  const entry = command('start'), now = config(root);
  if (now.login === entry) return;
  // This fails when it was taken out.
  if (now.login) reg('query');
  reg('add', '/t', 'REG_SZ', '/d', entry, '/f');
  writeConfig(root, { ...now, login: entry });
}
/** Which program this is: another one takes its place. */
const version = () => createHash('sha256').update(['notebook.mjs', 'nav.js', 'open.html', 'edit.js', 'katex/katex.cjs'].map((it) => readFileSync(join(HERE, it), 'utf8')).join('\0') + zh).digest('hex');

/** What the program in the background, or whoever else listens there, answers to [what]. */
async function ask(root, what) {
  const { port, key } = config(root);
  return (await fetch(`http://127.0.0.1:${port}/page?key=${key}&do=${what}`, { method: 'POST', signal: AbortSignal.timeout(2000) })).json();
}

/** Has the program run in the background, unless it does. */
async function wake(root) {
  const there = await ask(root, 'who').catch((problem) => problem);
  // Not in the sandbox of an agent, where not even asking is possible: one that runs in there is of no use to the pages.
  if (there?.version === quietly(version) || ['EPERM', 'EACCES', 'ENETUNREACH'].includes(there?.cause?.code)) return;
  const how = { stdio: 'ignore', windowsHide: true, cwd: tmpdir() };
  // On Windows an agent may end all its commands have started. What the system is asked to start does not belong to them.
  if (process.platform === 'win32') try {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'exit (Invoke-CimMethod -ErrorAction Stop -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $env:RUN }).ReturnValue'],
      { ...how, timeout: 5000, env: { ...process.env, RUN: command('serve') } });
    return;
  } catch { /* Not allowed here: then as elsewhere. */ }
  quietly(() => spawn(NODE, [join(HERE, 'notebook.mjs'), 'serve'], { ...how, detached: true }).on('error', () => {}).unref());
}

/** Has it run from now on, whoever asked first. */
async function launch(root) { quietly(() => login(root)); await wake(root); }
export async function start(root) {
  // The bars say where it listens, and are of this version.
  quietly(() => check(root));
  await launch(root);
}

/** [text] in pieces that are changed as one: a tag, or a sentence. Each on a line of its own, for git, with one between them, for it takes neighbours for one place. */
const pieces = (text) => (text.match(/<[^>]*>|[^<。！？；\n]+[。！？；]?|[^]/g) ?? []).map((it) => JSON.stringify(it) + '\n\n').join('');
/** What [mine] and [theirs] both changed in [before], as one text; where they changed the same, [mine] stays and `lost` says so. */
function merge(before, mine, theirs) {
  if (theirs === before || theirs === mine) return { text: mine, lost: false };
  if (mine === before) return { text: theirs, lost: false };
  const files = [mine, before, theirs].map(() => join(tmpdir(), 'html-notebook-' + randomBytes(8).toString('hex')));
  try {
    [mine, before, theirs].forEach((it, at) => writeFileSync(files[at], pieces(it)));
    const run = (...how) => execFileSync('git', ['merge-file', '-p', '-q', ...how, ...files], { cwd: tmpdir(), maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }).toString();
    const joined = (lines) => lines.split('\n').filter(Boolean).map((it) => JSON.parse(it)).join('');
    let text, lost = false;
    try { text = joined(run()); } catch (problem) { if (!(problem.status > 0 && problem.status < 128)) throw Error(t('This page was just written elsewhere; reload it and write again', 'agent 刚改过这一页，刷新后再写')); text = joined(run('--ours')); lost = true; }
    // Two changes that do not fit together as HTML: the person's is the one on the screen.
    return faults(text, mine).length ? { text: mine, lost: true } : { text, lost };
  } finally { files.forEach(remove); }
}

/** The file [address] names, seen from [directory], as an address that holds all of it; null where there is none. */
function packed(directory, address) {
  const name = relativePath(address), file = name && fileIn(directory, name);
  return file ? `data:${typeOf(file)};base64,` + readFileSync(file).toString('base64') : null;
}
/** [text], of a page or a style in [directory], with the pictures that stand behind something in it, and those a video shows before it plays. */
const withPictures = (directory, text) => text.replace(/(\burl\(\s*(?:["']|&quot;)?|\sposter\s*=\s*["']?)([^"'()<>&]+)/gi, (all, start, address) => { const it = packed(directory, decode(address)); return it ? start + it : all; });
/** The page to be read anywhere: without the bar, with the looks of its templates, its formulas drawn and the files it shows in it. What it only links to stays out, and where that lies on this computer is nobody's business. */
function standalone(file) {
  const directory = dirname(file), source = withPictures(directory, drawn(read(file).replace(TAGS, (all, raw, slash, name) => /^(input|select|textarea)$/i.test(raw ?? name) ? all.replace(/ data-notebook="\d+"/, '') : all)));
  return '\uFEFF' + rewrite(source, ({ it, link, address }) => {
    if (link) return isLocal(address) ? '#' : null;
    const css = it.name === 'link' && LOOK.test(relativePath(address)) && quietly(() => read(join(directory, relativePath(address))), '');
    return css && MADE.test(css) ? `<style>\n${css.replace(MADE, '')}</style>` : packed(directory, address);
  });
}
/** That page as a file, called as the one it is made of. */
function copyOf(file) {
  const copy = join(tmpdir(), 'html-notebook', basename(file));
  writeNote(copy, standalone(file));
  return copy;
}

/** Puts [file] on the clipboard; answers what the bar is to say. */
function toClipboard(file) {
  if (process.platform !== 'win32') return Promise.resolve(t(`Saved as ${file}`, `已存成 ${file}`));
  return new Promise((done) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Set-Clipboard -LiteralPath $env:PAGE'], { env: { ...process.env, PAGE: file }, windowsHide: true, timeout: 20_000 },
    (problem) => done(problem ? t('The clipboard is busy, try again', '剪贴板写不进去，请再试一次') : t('Copied, ready to paste', '已复制，可以直接粘贴'))));
}

/** Each of [texts] begins as a path does: how much of it names something on this computer, and the address of that; null where nothing is. What stands
 * after a path may be part of a name as well, so the folders are looked into. */
function findPaths(texts) {
  const folders = new Map(), windows = process.platform === 'win32';
  const inside = (folder) => { if (!folders.has(folder)) folders.set(folder, quietly(() => readdirSync(folder), [])); return folders.get(folder); };
  return texts.map((text) => {
    // As WSL calls the drives of Windows.
    const full = (windows ? text.replace(/^\/mnt\/([a-z])(?=\/)/i, '$1:') : text).replace(/^~/, () => homedir()), start = (windows ? /^[a-z]:[\\/]/i : /^\//).exec(full)?.[0];
    if (!start) return null;
    for (let path = start, at = start.length; ;) {
      const rest = full.slice(at), same = windows ? rest.toLowerCase() : rest;
      const name = inside(path).filter((it) => {
        if (!same.startsWith(windows ? it.toLowerCase() : it)) return false;
        // Not the beginning of another name, which is not there or was cut short.
        return !(/\w$/.test(it) ? /^([-.]?\w|…|\.\.)/ : /^([-.]?[\p{L}\p{N}_]|…|\.\.)/u).test(rest.slice(it.length));
      }).sort((a, b) => b.length - a.length)[0];
      if (name) { path = join(path, name); at += name.length; }
      // With a slash behind it there is more to come, or it is a folder and here the path ends.
      const slash = name && /^[\\/]+/.exec(full.slice(at))?.[0];
      if (slash) { at += slash.length; if (full[at] && !/[\s，。；：、）】」』”’)\]}'"`,;:]/.test(full[at])) continue; }
      return name ? [at - full.length + text.length, pathToFileURL(path).href] : null;
    }
  });
}

/** What only shows itself when it is opened. All else might do something, so that is left to the person. */
const harmless = (file) => /^(image|audio|video)/.test(typeOf(file)) || /\.(html?|pdf|docx?|xlsx?|pptx?|csv|txt|md|json|zip)$/i.test(file);
/** Opens [path], a file or a folder, as a double click on it would, or has it selected in its folder. Windows puts what a program in the background opens behind all else, but not what PowerShell does. */
export function show(path, select = false) {
  const windows = process.platform === 'win32';
  const [program, ...words] = windows ? ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', 'Start-Process explorer.exe $env:SHOW']
    : process.platform === 'darwin' ? ['open', ...select ? ['-R'] : [], path] : ['xdg-open', select ? dirname(path) : path];
  spawn(program, words, { env: { ...process.env, SHOW: (select ? '/select,' : '') + `"${path}"` }, stdio: 'ignore', detached: !windows, windowsHide: true }).on('error', () => {}).unref();
}
/** What runs a script, by the ending of its name. */
const RUNS = { js: [NODE], mjs: [NODE], cjs: [NODE], ...process.platform === 'win32' ? { py: ['python'], ps1: ['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File'], cmd: [], bat: [] } : { py: ['python3'], sh: ['bash'] } };
const running = new Map();
/**
 * Runs the script [file], for a click on a link to it: `<a href="update.mjs">Update</a>` on the page it lies beside. What it writes into the file of a page is on the screen at once, and the bar says the last line of what it
 * prints, or why it did not get to the end. One that runs already is not begun again.
 */
function run(file) {
  if (!running.has(file)) running.set(file, new Promise((done) => {
    const [program, ...words] = RUNS[extname(file).slice(1).toLowerCase()], name = basename(file), how = { cwd: dirname(file), windowsHide: true, encoding: 'buffer', maxBuffer: BODY };
    const lines = (said) => decodeBytes(said).split('\n').map((it) => it.trim()).filter(Boolean);
    const why = ({ code }, last) => code === 'ENOENT' ? t(`${program} was not found`, `没有找到 ${program}`) : last.findLast((it) => /^[\w.]*(Error|Exception)\b/.test(it)) || last.slice(-2).join(' ') || t(`it ended with ${code}`, `退出码 ${code}`);
    const ended = (problem, said, wrong) => done((problem ? t(`${name} failed: `, `${name} 没有运行成功：`) + why(problem, lines(lines(wrong).length ? wrong : said)) : lines(said).at(-1) ?? t(`${name} is done`, `${name} 运行完了`)).slice(0, 300));
    // Only cmd itself reads those without a program, and it takes one pair of quotes off. Nobody is there to answer what a script asks, or to press a key.
    (program ? execFile(program, [...words, file], how, ended) : execFile(`"${file}"`, { ...how, shell: true }, ended)).stdin?.end();
  }).finally(() => running.delete(file)));
  return running.get(file);
}
/** Opens what a link on a page names, seen from [root], or [runs] it when it is a script that lies among the pages: there only the person puts one, or an agent. Answers what the bar is to say. */
function showLinked(root, address, runs) {
  const path = onThisComputer(root, address), there = path && statSync(path, { throwIfNoEntry: false }), place = path && relative(root, path).split(sep);
  if (!there) return t(`${path ?? address} is not there`, `${path ?? address} 不存在`);
  if (runs && Object.hasOwn(RUNS, extname(path).slice(1).toLowerCase()) && fileIn(root, place.join('/')) && !place.some((it) => it.startsWith('.')) && !inTrash(place[0])) return run(path);
  const opens = !/\.app$/i.test(path) && (there.isDirectory() || harmless(path));
  show(path, !opens);
  return opens ? t(`Opened ${basename(path)}`, `已打开 ${basename(path)}`) : t(`${basename(path)} is selected in its folder`, `已在文件夹里选中 ${basename(path)}`);
}

/** Has Orca take the tab whose address ends in [mark] to the page [to], and there to the place [hash], which it does not let the page itself do; answers what the bar is to say. */
async function moveTab(root, { to, hash = '', mark }) {
  if (typeof to !== 'string' || !/^#page-\w+$/.test(mark) || to.split('/').some((it) => it.startsWith('.')) || !fileIn(root, to)) return t('This page is gone', '这个页面不在了');
  const own = join(process.env.LOCALAPPDATA ?? '', 'Programs', 'orca', 'resources', 'bin', 'orca.exe');
  const orca = (...words) => new Promise((done, fail) => execFile(existsSync(own) ? own : 'orca', [...words, '--json'], { cwd: homedir(), windowsHide: true, timeout: 15_000, maxBuffer: BODY }, (problem, said) => problem ? fail(problem) : done(JSON.parse(said).result)));
  try {
    const { tabs } = await orca('tab', 'list', '--worktree', 'all');
    await orca('goto', '--page', tabs.find((it) => it.url?.endsWith(mark)).browserPageId, '--url', `${pathToFileURL(join(root, ENTRY)).href}#${to.split('/').map(encodeURIComponent).join('/')}${hash.replace(':~', '%3A~')}`);
    return '';
  } catch { return t('Orca keeps this tab in its folder; open the page in a new tab', '这个标签页跳不过去，请新开一个标签页'); }
}

/** Which version runs here, in digits: a page that was opened with another one is loaded again, and has the bar that belongs to this. */
let edition = '';
/** How the page at [place] is now: when it was written, or where it is since it was moved. One still being written is as it was [at]. */
function fileState(root, place, { at }) {
  const file = fileIn(root, place + '.html');
  if (!file) { const to = whereIs(root, place + '.html', true); return to?.endsWith('.html') && !outside(to) ? { to: to.slice(0, -5) } : {}; }
  const now = statSync(file, { bigint: true }).mtimeNs / 1_000_000n + edition;
  if (at && now !== at) {
    // Without the bar it could not look again: that is put in when the one who wrote it is done.
    if (Date.now() - now < 500 || !readFileSync(file, 'utf8').includes(LINE) || !existsSync(join(dirname(file), BAR))) return { at };
    // Loaded again, it has its numbers at once.
    opened(file);
  }
  return { at: now };
}
/** Where a link on the page at [place] that says [address] leads now, when that is not where the browser would go. */
function follow(root, place, address) {
  const path = named(root, place, address), to = path && whereIs(root, path);
  if (path && !to) return { to: null, says: t(`${path} is not there`, `${path} 不存在`) };
  return !to || to === path && !outside(to) ? {} : { to: outside(to) ? pathToFileURL(resolve(root, to)).href : to.split('/').map(encodeURIComponent).join('/') };
}

/** What there is to read on a page that says [source], line by line. A word of which a part is bold, or a link, is one word. */
const readable = (source) => decode(source.replace(/\s+/g, ' ').replace(TAGS, (tag, whole, end, name = whole) => {
  name = name?.toLowerCase();
  if (name === 'textarea') return ` ${tag.replace(/^<[^>]*>|<[^>]*>$/g, '')} `;
  if (name === 'input') { const it = { name, attributes: attributes(tag) }; return keeps(it) && !/^(checkbox|radio|hidden)$/i.test(it.attributes.type) ? ` ${it.attributes.value ?? ''} ` : ' '; }
  return /^t[dh]$/.test(name) ? ' ' : [BLOCKS, ENDS, EMPTY].some((it) => it.has(name)) ? '\n' : '';
})).replace(/ +/g, ' ');
// The words of every page as long as it stays as it is: to read them all takes longer than to look through them.
let texts = new Map();
/** The pages that say all of [words]: those that have them in one piece first, then the last written. Of each its path, and the line where it says them: what is before, the words up to where they end, what comes after. */
function pagesWith(root, words) {
  const all = words.toLowerCase().split(/\s+/).filter(Boolean), phrase = all.join(' ');
  texts = new Map([...findPages(root).pages].filter(([place]) => !inTrash(place)).flatMap(([place, file]) => quietly(() => {
    const now = stateOf(file), had = texts.get(place);
    return [[place, unchanged(had, now) ? had : { ...now, text: readable(read(file)) }]];
  }, [])));
  return [...texts].flatMap(([place, { at: time, text }]) => {
    const low = text.toLowerCase(), whole = low.includes(phrase), first = whole ? phrase : all[0];
    if (!all.length || !all.every((it) => low.includes(it))) return [];
    const at = low.indexOf(first), end = at + first.length, from = at - text.slice(Math.max(0, at - 30), at).match(/[\p{L}\p{N}]*$/u)[0].length, to = end + text.slice(end, end + 30).match(/^[\p{L}\p{N}]*/u)[0].length;
    return [{ whole, time, it: [place.slice(0, -5), text.slice(Math.max(0, from - 20), from).split('\n').pop(), text.slice(from, to), text.slice(to, to + 60).split('\n')[0]] }];
  }).sort((a, b) => b.whole - a.whole || b.time - a.time).map(({ it }) => it);
}

const GONE = t('This page is gone; reload and try again', '这个页面不在了，刷新后再试'), STALE = t('This page is out of date; reload and try again', '这一页是旧的，刷新后再试');
/** What a page asks for: its words as they are in the file now, to have them written, or to be copied. */
async function handle(root, what, place, sent) {
  if (place.split('/').some((it) => it.startsWith('.'))) return { says: GONE };
  if (what === 'look') return fileState(root, place, JSON.parse(sent));
  if (what === 'go') return { says: await moveTab(root, JSON.parse(sent)) };
  if (what === 'follow') return follow(root, place, sent);
  if (what === 'show' || what === 'run') return { says: await showLinked(root, sent, what === 'run') };
  if (what === 'find') return { found: findPaths(JSON.parse(sent)) };
  if (what === 'search') return { found: pagesWith(root, sent) };
  if (what === 'tidy') { check(root, false, true); return {}; }
  // One that is wrong stays as it is written.
  if (what === 'draw') return { drawn: JSON.parse(sent).map((it) => quietly(() => typeset(it), null)), looks: formulaLooks() };
  const file = fileIn(root, whereIs(root, place + '.html') ?? '');
  if (!file) return { says: GONE };
  if (what === 'copy') return { says: await toClipboard(copyOf(file)) };
  if (what === 'open') return opened(file);
  const now = read(file), at = () => fileState(root, place, {}).at, was = at();
  if (what !== 'save') return { says: STALE };
  const { before, text } = JSON.parse(sent);
  if (typeof before !== 'string' || typeof text !== 'string' || !text.trim()) return { says: t('Nothing was received', '没有收到内容') };
  const wrong = faults(normal(text), before);
  if (wrong.length) return { says: wrong[0].says };
  const merged = merge(before, normal(text), now);
  if (merged.text !== now) replace(file, '\uFEFF' + merged.text + LINE + '\n');
  return { source: merged.text, lost: merged.lost, was, at: at() };
}

const body = (request) => new Promise((done, fail) => {
  const parts = [];
  let size = 0;
  request.on('data', (it) => { if ((size += it.length) > BODY) { fail(Error(t('This page is too large', '这一页太大了'))); request.destroy(); } else parts.push(it); }).on('end', () => done(Buffer.concat(parts).toString('utf8'))).on('error', fail);
});

/** Answers one request: of a page, which shows the key, or for what every page is written in with. */
async function respond(root, server, request, reply) {
  const { port, key } = config(root), url = new URL(request.url, 'http://here'), host = request.headers.host;
  const say = (status, words, type = 'application/json; charset=utf-8') => reply.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }).end(words);
  if (host !== `127.0.0.1:${port}`) return say(403, '{}');
  if (request.method === 'POST' && url.pathname === '/page') {
    // A page opened as a file has no address of its own to be known by, so it shows the key; what it sends is read as plain text, for which a browser does not ask first.
    reply.setHeader('Access-Control-Allow-Origin', '*');
    if (url.searchParams.get('key') !== key) return say(403, JSON.stringify({ says: STALE }));
    const what = url.searchParams.get('do');
    if (what === 'who') return say(200, JSON.stringify({ version: server.version }));
    if (what === 'quit') { say(200, '{}'); server.close(); server.closeAllConnections(); return; }
    let answer;
    try { answer = await handle(root, what, url.searchParams.get('page') ?? '', await body(request)); } catch (problem) { answer = { says: problem.message }; }
    return say(200, JSON.stringify(answer));
  }
  if (request.method === 'GET' && url.pathname === '/edit.js') { reply.setHeader('Access-Control-Allow-Origin', '*'); return say(200, readFileSync(join(HERE, url.pathname)), typeOf(url.pathname)); }
  // A page and what it shows, for an app that opens no files itself. The key is in the address, and with it in all the page leads to.
  const own = `/${key}/${encodeURIComponent(basename(root))}/`;
  if (request.method === 'GET' && url.pathname.startsWith(own)) {
    const name = quietly(() => decodeURIComponent(url.pathname.slice(own.length)), ''), hidden = name.split(/[/\\]/).filter((it) => it.startsWith('.'));
    const file = hidden.every((it) => it === BAR || LOOK.test(it)) && fileIn(root, name);
    if (file) return say(200, readFileSync(file), typeOf(file));
  }
  say(404, '{}');
}

/** Ends the program in the background, and that it starts with Windows. */
async function stop(root) {
  await ask(root, 'quit').catch(() => {});
  if (config(root).login) quietly(() => reg('delete', '/f'));
}

/** Listens until the computer is shut down, the program is gone, or another one takes its place. */
export async function serve(root) {
  const mine = version();
  edition = '.' + parseInt(mine.slice(0, 8), 16);
  let { port } = setPort(root);
  const server = http.createServer((request, reply) => { respond(root, server, request, reply).catch(() => { if (!reply.headersSent) reply.writeHead(500); reply.end(); }); });
  server.version = mine;
  const listen = (at) => new Promise((done) => server.once('error', () => done(false)).listen(at, '127.0.0.1', () => { server.removeAllListeners('error'); done(server.address().port); }));
  let at = await listen(port);
  for (let tries = 0; !at && tries < 20; tries++) {
    const other = await ask(root, 'who').catch(() => null);
    // Whoever else has the port keeps it.
    if (other?.version === undefined && tries > 2) break;
    if (other?.version === mine) return;
    if (other?.version) await ask(root, 'quit').catch(() => {});
    await new Promise((done) => setTimeout(done, 200));
    // One started at the same time may have gone elsewhere already.
    at = await listen(port = config(root).port ?? port);
  }
  at ||= await listen(0);
  // Not where it may not listen at all.
  if (!at) return;
  if (at !== port) { setPort(root, at); writeBars(root, findPages(root)); }
  setInterval(() => {
    const gone = !existsSync(join(HERE, 'notebook.mjs'));
    if (!gone && (config(root).port ?? at) === at) return;
    if (gone && process.platform === 'win32' && quietly(() => atHome(root))) quietly(() => reg('delete', '/f'));
    process.exit();
  }, 60_000).unref();
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [what, agent] = process.argv.slice(2), root = dirname(HERE);
  if (what === 'serve') await serve(root);
  else if (what === 'start') await start(root);
  else if (what === 'stop') await stop(root);
  else if (what === 'copy') {
    // Named as it is seen from where the command runs, or from the notebook.
    const named = agent ?? '', page = [resolve(named.replace(/^~(?=[\\/])/, () => homedir())), join(root, named), join(root, named + '.html')].find((it) => quietly(() => statSync(it).isFile()));
    if (page) console.log(copyOf(page)); else { console.error(t(`There is no page ${named}`, `没有这个页面：${named}`)); process.exitCode = 1; }
  } else {
    let says;
    try { says = what === 'hook' ? hookReply(root, agent, readFileSync(0, 'utf8')) : check(root, what === 'all') || t('No problems.', '没有问题。'); }
    // A hook that fails would stand in the way of the program's own work.
    catch (problem) { says = what === 'hook' ? agent === 'gemini' ? '{}' : '' : t('Could not check: ', '没能检查：') + problem.message; }
    process.stdout.write(says);
    // Whoever checks has written a page, and someone is about to read it.
    if (what !== 'hook') await wake(root);
  }
}
