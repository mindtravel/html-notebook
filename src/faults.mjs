// What is wrong with a page, said as a compiler would: tags without their other half, tables that do not line up, formulas, links to nothing.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { group, hash, HERE, lineOf, quietly, t } from './base.mjs';
import { below, BLOCKS, decode, EMPTY, ENDS, keeps, KEEPS, parse, TAG, TAGS, within } from './html.mjs';
import { fileIn, isLocal, onThisComputer, references, relativePath } from './addresses.mjs';

// ---- formulas ----

/** A formula in LaTeX: `\(…\)`, or `\[…\]` and `$$…$$` on a line of its own. What only speaks of `$$` is none. In `$…$` only what cannot be money or code: with a command, a power or an index in it, or one letter. */
export const FORMULA = /(?<!\\)(?:\\\(.+?\\\)|\\\[.+?\\\]|\$\$(?=[^$]*[a-z\d])[^$，。；、]+\$\$|(?<![\w$])\$(?=[a-z]\$|[^$]*(?:\\[a-z]|\^|\b[a-z]_))(?!\s)(?:\\.|[^\\$\u3000-\u9fff\uff00-\uffef])+(?<!\s)\$(?![\d$]))/gis;
export const VERBATIM = 'pre code kbd samp svg math textarea option'.split(' '), OTHERS = ['katex', 'mathjax'];
let katex;
/** [formula] as HTML; throws what is wrong with it. */
export const typeset = (formula) => (katex ??= createRequire(import.meta.url)('./katex/katex.cjs')).renderToString(formula.replace(/^(\$\$?|\\.)|(\$\$?|\\.)$/g, ''), { displayMode: /^(\$\$|\\\[)/.test(formula), strict: 'ignore' });
export const formulaLooks = () => readFileSync(join(HERE, 'katex', 'katex.css'), 'utf8');

/** The formulas in [source] and their places; none when the page draws them by itself. */
function formulas(source) {
  if (source.search(FORMULA) < 0) return [];
  const { all, texts } = parse(source);
  if (all.some((it) => it.name === 'script' && OTHERS.some((one) => it.attributes.src?.toLowerCase().includes(one)))) return [];
  return texts.filter((it) => !within(it, (up) => VERBATIM.includes(up.name))).flatMap(({ at, text }) => [...text.matchAll(FORMULA)].map((it) => ({ at: at + it.index, written: it[0] })));
}
/** [source] with its formulas drawn, for where there is nothing to draw them. */
export function drawn(source) {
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

// ---- tags and tables ----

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
export const byLine = (faults) => faults.sort((a, b) => a.line - b.line);
/** What was [found] and is more than what was wrong before, [had], which may stay. */
export const added = (found, had) => byLine([...group(found, (it) => it.kind)].flatMap(([kind, all]) => {
  const old = had.filter((it) => it.kind === kind).map((it) => it.on), more = all.length - old.length, fresh = all.filter((it) => !old.includes(it.on));
  return more <= 0 ? [] : fresh.length >= more ? fresh : all;
}));
/** What is wrong with the tags and tables of [source], and was not [before]. */
export const faults = (source, before) => added(marked(source, problems(source)), marked(before, problems(before)));

// ---- all of it ----

/** All that is wrong with [source], the page in [directory]. A link may lead to a page still to come, but not to a file or folder that is not there; [links], which it had before, are not asked for. */
export function flaws(directory, source, links = []) {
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
  hint('program', (script) => script.match(/\b(localStorage|sessionStorage|indexedDB)\b/)?.index ?? (/\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/.test(script) ? script.match(/\b(http|ws)s?:\/\/(localhost|127\.0\.0\.1)\b/i)?.index : undefined),
    t('it needs neither a program of its own nor a copy in the browser: what its controls hold is saved into the file by itself, and a click on a link to a script beside the page runs that; what it writes into the page is on the screen at once', '不用另起后台，也不用在浏览器里另存一份：控件的值会自动存进文件；链接到旁边的脚本，点了就运行，它改了页面文件，屏幕上马上就变'));
  hint('drawn', (script) => { const { length } = script.match(TAG)[0], made = parse(script.slice(length)).all.find(keeps); return made ? length + made.at : script.match(/\.type\s*=\s*["'`](checkbox|radio|range|number|date|text)\b|\bcreateElement\(\s*["'`]select\b/)?.index; },
    t('controls that a script draws are not saved; those that the user is to tick or fill in for good go into the HTML itself', '脚本画出来的控件存不住：要留住用户勾的、填的，就把控件直接写在 HTML 里'));
  return marked(source, found);
}
export const report = (path, found, end) => found.map((it) => `${path}${it.line ? ':' + it.line : ''}  ${it.says}`).join('\n') + (end ? '\n' + end : '');
