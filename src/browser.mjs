// What a page in the browser asks the program for, which only that can do: write the page's file, put it on the clipboard, find the pages that say
// something, open the file or folder a link names or run the script, say when the page was written elsewhere and where it is now.
import { execFile, spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { quietly, RUNS, t, writeNote } from './base.mjs';
import { attributes, BLOCKS, decode, EMPTY, ENDS, keeps, TAGS, unnumbered } from './html.mjs';
import { encoded, fileIn, isLocal, named, onThisComputer, outside, packed, relativePath, rewrite, typeOf, withPictures } from './addresses.mjs';
import { drawn, faults, formulaLooks, typeset } from './faults.mjs';
import { BAR, change, decodeBytes, ENTRY, findPages, LINE, LOOK, MADE, normal, opened, read, stateOf, unchanged } from './pages.mjs';
import { forgetChanges, keepChange, merge } from './changes.mjs';
import { check, whereIs } from './check.mjs';
import { wrote } from './keeper.mjs';

const BODY = 32 * 1024 * 1024;

// ---- a page to give away ----

/** The page to be read anywhere: without the bar, with the looks of its templates, its formulas drawn and the files it shows in it. What it only links to stays out, and where that lies on this computer is nobody's business. */
function standalone(file) {
  const directory = dirname(file), source = withPictures(directory, drawn(unnumbered(read(file))));
  return '\uFEFF' + rewrite(source, ({ it, link, address }) => {
    if (link) return isLocal(address) ? '#' : null;
    const css = it.name === 'link' && LOOK.test(relativePath(address)) && quietly(() => read(join(directory, relativePath(address))), '');
    return css && MADE.test(css) ? `<style>\n${css.replace(MADE, '')}</style>` : packed(directory, address);
  });
}
/** That page as a file, called as the one it is made of. */
export function copyOf(file) {
  const copy = join(tmpdir(), 'packup', basename(file));
  writeNote(copy, standalone(file));
  return copy;
}

/** Puts [file] on the clipboard; answers what the bar is to say. */
function toClipboard(file) {
  if (process.platform !== 'win32') return Promise.resolve(t(`Saved as ${file}`, `已存成 ${file}`));
  return new Promise((done) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Set-Clipboard -LiteralPath $env:PAGE'], { env: { ...process.env, PAGE: file }, windowsHide: true, timeout: 20_000 },
    (problem) => done(problem ? t('The clipboard is busy, try again', '剪贴板写不进去，请再试一次') : t('Copied, ready to paste', '已复制，可以直接粘贴'))));
}

// ---- what a link or a path leads to ----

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
  if (runs && Object.hasOwn(RUNS, extname(path).slice(1).toLowerCase()) && fileIn(root, place.join('/')) && !place.some((it) => it.startsWith('.'))) return run(path);
  const opens = !/\.app$/i.test(path) && (there.isDirectory() || harmless(path));
  show(path, !opens);
  return opens ? t(`Opened ${basename(path)}`, `已打开 ${basename(path)}`) : t(`${basename(path)} is selected in its folder`, `已在文件夹里选中 ${basename(path)}`);
}

/** Has Orca take the tab whose address ends in [mark] to the page [to], and there to the place [hash], which it does not let the page itself do; answers what the bar is to say. */
async function moveTab(root, { to, hash = '', mark }) {
  if (typeof to !== 'string' || !/^#page-\w+$/.test(mark) || to.split('/').some((it) => it.startsWith('.')) || !fileIn(root, to)) return t('This page is gone', '这个页面不在了');
  const own = join(process.env.LOCALAPPDATA ?? '', 'Programs', 'orca', 'resources', 'bin', 'orca.exe');
  const orca = async (...words) => JSON.parse((await promisify(execFile)(existsSync(own) ? own : 'orca', [...words, '--json'], { cwd: homedir(), windowsHide: true, timeout: 15_000, maxBuffer: BODY })).stdout).result;
  try {
    const { tabs } = await orca('tab', 'list', '--worktree', 'all');
    await orca('goto', '--page', tabs.find((it) => it.url?.endsWith(mark)).browserPageId, '--url', `${pathToFileURL(join(root, ENTRY)).href}#${encoded(to)}${hash.replace(':~', '%3A~')}`);
    return '';
  } catch { return t('Orca keeps this tab in its folder; open the page in a new tab', '这个标签页跳不过去，请新开一个标签页'); }
}

/** Where a link on the page at [place] that says [address] leads now, when that is not where the browser would go. */
function follow(root, place, address) {
  const path = named(root, place, address), to = path && whereIs(root, path);
  if (path && !to) return { to: null, says: t(`${path} is not there`, `${path} 不存在`) };
  return !to || to === path && !outside(to) ? {} : { to: outside(to) ? pathToFileURL(resolve(root, to)).href : encoded(to) };
}

// ---- searching ----

/** What there is to read on a page that says [source], line by line. A word of which a part is bold, or a link, is one word. */
const readable = (source) => decode(source.replace(/\s+/g, ' ').replace(TAGS, (tag, whole, end, name = whole) => {
  name = name?.toLowerCase();
  if (name === 'textarea') return ` ${tag.replace(/^<[^>]*>|<[^>]*>$/g, '')} `;
  if (name === 'input') { const it = { name, attributes: attributes(tag) }; return keeps(it) && !/^(checkbox|radio|hidden)$/i.test(it.attributes.type) ? ` ${it.attributes.value ?? ''} ` : ' '; }
  return /^t[dh]$/.test(name) ? ' ' : [BLOCKS, ENDS, EMPTY].some((it) => it.has(name)) ? '\n' : '';
})).replace(/[^\S\n]+/g, ' ');
// The words of every page as long as it stays as it is: to read them all takes longer than to look through them.
let texts = new Map();
/** The pages that say all of [words]: those that have them in one piece first, then the last written. Of each its path, and the line where it says them: what is before, the words up to where they end, what comes after. */
function pagesWith(root, words) {
  const all = words.toLowerCase().split(/\s+/).filter(Boolean), phrase = all.join(' ');
  texts = new Map([...findPages(root).pages].flatMap(([place, file]) => quietly(() => {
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

// ---- the page and its file ----

/** Which version runs here, in digits: a page that was opened with another one is loaded again, and has the bar that belongs to this. */
let edition = '';
export const begin = (version) => { edition = '.' + parseInt(version.slice(0, 8), 16); };
/** When a file in this state was written, as the page knows it. */
const written = ({ at }) => BigInt(at) / 1_000_000n + edition;
/** How the page at [place] is now: when it was written, or where it is since it was moved. One still being written is as it was [at]. */
function fileState(root, place, { at }) {
  const file = fileIn(root, place + '.html');
  if (!file) { const to = whereIs(root, place + '.html', true); return to?.endsWith('.html') && !outside(to) ? { to: to.slice(0, -5) } : {}; }
  const now = written(stateOf(file));
  if (at && now !== at) {
    // Without the bar it could not look again: that is put in when the one who wrote it is done.
    if (Date.now() - parseFloat(now) < 500 || !readFileSync(file, 'utf8').includes(LINE) || !existsSync(join(dirname(file), BAR))) return { at };
    // Loaded again, it has its numbers at once.
    opened(file);
  }
  return { at: now };
}
/** Writes what the person has made of the page at [place], which said [before], as [text]; what somebody else has written meanwhile stays as well. */
function save(root, place, file, { before, text }) {
  if (typeof before !== 'string' || typeof text !== 'string' || !text.trim()) return { says: t('Nothing was received', '没有收到内容') };
  const mine = normal(text), [wrong] = faults(mine, before);
  if (wrong) return { says: wrong.says };
  let lost;
  const { before: was, source, ...state } = change(file, (now) => { const both = merge(before, mine, now); lost = both.lost; return both.text; }, true);
  if (source !== was) {
    quietly(() => keepChange(root, place, was, source, state.is.id));
    // An agent that has written in it meanwhile may still say so.
    wrote(root, [[place, was === before ? state.is.at / 1e6 + 1 : undefined]]);
  }
  return { source, lost, was: written(state.was), at: written(state.is) };
}

const GONE = t('This page is gone; reload and try again', '这个页面不在了，刷新后再试');
export const STALE = t('This page is out of date; reload and try again', '这一页是旧的，刷新后再试');
/** What a page asks for: its words as they are in the file now, to have them written, or to be copied. */
export async function handle(root, what, page, sent) {
  if (page.split('/').some((it) => it.startsWith('.'))) return { says: GONE };
  if (what === 'look') return fileState(root, page, JSON.parse(sent));
  if (what === 'go') return { says: await moveTab(root, JSON.parse(sent)) };
  if (what === 'follow') return follow(root, page, sent);
  if (what === 'show') return { says: await showLinked(root, sent) };
  if (what === 'run') {
    const says = await showLinked(root, sent, true);
    // What a script makes of the page is as the person wants it, who has run it.
    forgetChanges(root, page + '.html');
    wrote(root, [[page + '.html', Date.now() + 1]]);
    return { says };
  }
  if (what === 'find') return { found: findPaths(JSON.parse(sent)) };
  if (what === 'search') return { found: pagesWith(root, sent) };
  if (what === 'tidy') { check(root, { quiet: true }); return {}; }
  // One that is wrong stays as it is written.
  if (what === 'draw') return { drawn: JSON.parse(sent).map((it) => quietly(() => typeset(it), null)), looks: formulaLooks() };
  const place = whereIs(root, page + '.html') ?? '', file = fileIn(root, place);
  if (!file) return { says: GONE };
  if (what === 'copy') return { says: await toClipboard(copyOf(file)) };
  if (what === 'open') return opened(file);
  return what === 'save' ? save(root, place, file, JSON.parse(sent)) : { says: STALE };
}
export const body = (request) => new Promise((done, fail) => {
  const parts = [];
  let size = 0;
  request.on('data', (it) => { if ((size += it.length) > BODY) { fail(Error(t('This page is too large', '这一页太大了'))); request.destroy(); } else parts.push(it); }).on('end', () => done(Buffer.concat(parts).toString('utf8'))).on('error', fail);
});
