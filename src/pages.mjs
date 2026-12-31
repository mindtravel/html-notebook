// The files: which pages there are, how one is read and written, the bar beside each, and the looks that pages share.
import { existsSync, readdirSync, readFileSync, rmdirSync, statSync, unlinkSync, utimesSync } from 'node:fs';
import { basename, dirname, join, posix } from 'node:path';
import { called, group, HERE, leading, programAt, quietly, remove, replace, RUNS, setPort, t, zh } from './base.mjs';
import { INSIDE, numbered, parse, PASSING } from './html.mjs';
import { relativePath, withPictures } from './addresses.mjs';
import { FORMULA, OTHERS, VERBATIM } from './faults.mjs';

export const TEMPLATES = ['Templates', '模板'], DEFAULTS = ['Default', '默认'], FILES = '.files', BAR = '.nav.js', ENTRY = '.open.html', LINE = `<script src="${BAR}"></script>`;

/** The lines end as a browser reads them. */
export const normal = (said) => said.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trimEnd() + '\n';
/** What [bytes] say, also when a Windows shell wrote them in one of its own encodings. */
export const decodeBytes = (bytes) => normal(bytes[0] === 0xFF && bytes[1] === 0xFE ? new TextDecoder('utf-16le').decode(bytes)
  : quietly(() => new TextDecoder('utf-8', { fatal: true }).decode(bytes), null) ?? quietly(() => new TextDecoder('gb18030', { fatal: true }).decode(bytes), null) ?? bytes.toString('utf8'));
/** What loads the bar, also by a path that leads elsewhere: the page gets the right line for it. */
const LOADS = /<script\b[^<>]*\bsrc\s*=\s*(["'])(?:[^"'<>]*[/\\])?\.nav\.js\1[^<>]*>\s*<\/script>\n?/gi;
export const withoutBar = (bytes) => normal(decodeBytes(bytes).replace(LOADS, ''));
export const read = (file) => withoutBar(readFileSync(file));

/** Which file or folder it is, when it was written and how long it is. It keeps its number wherever it is moved on its drive. Except on Windows, another may get that later, so when it was made belongs to it; where
 * that is not said, as in WSL, there is none. Windows itself gives a file that takes the name of another one the time that one was made. */
export function stateOf(file) {
  const it = statSync(file, { bigint: true });
  return { id: process.platform === 'win32' ? `${it.dev} ${it.ino}` : it.birthtimeNs ? `${it.ino} ${it.birthtimeNs}` : '', at: `${it.mtimeNs}`, size: `${it.size}` };
}
/** When somebody last wrote [file] or put it there or, where it is gone, had to do with what is in its folder. */
export function touchedAt(file) { for (;; file = dirname(file)) { const it = quietly(() => statSync(file)); if (it) return Math.max(it.mtimeMs, it.ctimeMs); } }
/** Whether it is still in the state in which it was [seen]. */
export const unchanged = (seen, state) => !!seen && !!state && seen.at === state.at && seen.size === state.size && (seen.id === state.id || !state.id);
/**
 * Has the page [file] say what [how] makes of what it says. Whatever writes a page does it by this: the bar's line stands at its end, and whoever else has written the page in between is not written over, for then [how] is asked once more.
 * When it was written stays, for nobody wrote it anew, unless [person] did. Gives what it said `before`, what it says now, and its state then and now.
 */
export function change(file, how, person = false) {
  for (let tries = 0; tries < 20; tries++) {
    const was = stateOf(file), { atimeMs, mtimeMs } = statSync(file), bytes = readFileSync(file), before = withoutBar(bytes), source = how(before), words = source + LINE + '\n';
    if (decodeBytes(bytes) === words) return { before, source, was, is: was };
    // With this mark every Windows program, old ones too, reads the Chinese in it.
    const is = replace(file, '\uFEFF' + words, (next) => { if (!person) utimesSync(next, atimeMs / 1000, mtimeMs / 1000); return unchanged(was, stateOf(file)) && stateOf(next); });
    if (is) return { before, source, was, is };
  }
  throw Error(t('This page is being written all the time, try again', '这一页一直有人在写，请再试一次'));
}
/** What the page says, with the numbers it lacked when nobody has checked it since it was written; [again] when there were any. */
export function opened(file) {
  const { before, source } = change(file, numbered);
  return { source, again: source !== before };
}

/** Whether what lies at [path] is a page: not one that belongs to another, or that begins with a dot. */
export const isPage = (path) => path.endsWith('.html') && !path.includes(FILES + '/') && !/(^|\/)\./.test(path);
/** The pages by their paths; the folders that have a bar, the looks that lie there, what else there is, and why some folder could not be read. */
export function findPages(root) {
  const pages = new Map(), bars = new Set(), looks = [], others = [], unread = [];
  const into = (folder) => {
    let all;
    // One that cannot be read does not stand in the way of the others.
    try { all = readdirSync(join(root, folder), { withFileTypes: true }); } catch (problem) { if (!folder) throw problem; if (existsSync(join(root, folder))) unread.push(problem.message); return; }
    for (const it of all) {
      const path = folder ? folder + '/' + it.name : it.name;
      if (it.name === BAR) bars.add(folder);
      else if (LOOK.test(it.name)) looks.push(path);
      else if (it.name.startsWith('.')) continue;
      else if (it.name.endsWith('.html') && !it.isDirectory()) pages.set(path, join(root, path));
      else { others.push(path); if (it.isDirectory() && !it.name.endsWith(FILES)) into(path); }
    }
  };
  into('');
  return { pages: new Map([...pages].sort(([a], [b]) => a < b ? -1 : 1)), bars, looks, others, unread };
}

/** The bar as it is beside every page: a browser may let a page have only what lies in its own folder. It says where the program listens, and which pages there are: a folder is a list of its name and what is in it, a page its name. */
export function barOf(root, places) {
  const nested = (folder, all) => [folder, ...[...group(all.filter((it) => it.includes('/')), (it) => it.split('/')[0])].map(([name, some]) => nested(name, some.map((it) => it.slice(name.length + 1)))), ...all.filter((it) => !it.includes('/'))];
  const { port, key } = setPort(root), names = places.map((it) => it.slice(0, -5));
  const given = { called: called(root), zh, formula: [FORMULA.source, FORMULA.flags], verbatim: VERBATIM.join(), others: OTHERS.map((it) => `script[src*=${it} i]`).join(), passing: PASSING.map((it) => `[type=${it}]`).join(), scripts: Object.keys(RUNS).join('|') };
  return '\uFEFF' + readFileSync(join(HERE, 'nav.js'), 'utf8').replace('{given}', () => JSON.stringify(given)).replace('{port}', port).replace('{key}', key).replace('{pages}', Buffer.from(JSON.stringify(nested('', names))).toString('base64'))
    // These last, for in the one is a `{port}` of its own.
    .replace('{leading}', () => `${leading}`).replace('{programAt}', () => `${programAt}`);
}
/** Puts the bar into [root] and beside every page, the same everywhere. */
export function writeBars(root, { pages, bars }) {
  const code = barOf(root, [...pages.keys()]);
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
  for (; folder !== root && readdirSync(folder).every((it) => it === BAR); folder = dirname(folder)) { remove(join(folder, BAR)); rmdirSync(folder); }
}

// ---- looks that pages share ----

/** The file beside a page that has the looks of the template it names: a browser may let a page have only what lies in its own folder. */
export const lookOf = (name) => `.${name}.css`, LOOK = /^\.([^/\\]+)\.css$/;
/** Its first line, by which it is known to be made here. */
export const madeFrom = (path) => `/* ${t('Made from', '来自')} ${path}${t('. Change it there.', '，要改就改那一页')} */\n`, MADE = /^\uFEFF?\/\*[^\n]*(?:Templates|模板)\/[^\n]*\.html[^\n]*\*\/\n/;
/** What can only stand before that in a page. */
const START = RegExp(`^(?:\\s*(?:<!--[^]*?-->|<[!?][^>]*>|<(?:html|head)\\b${INSIDE}>))*`, 'i');

/** The templates [page] has its looks from; null when nothing at all says how it looks. */
export function templatesOf({ all }) {
  const styles = all.filter((it) => it.name === 'style' || it.name === 'link' && /\bstylesheet\b/i.test(it.attributes.rel));
  return styles.length ? styles.flatMap((it) => LOOK.exec(relativePath(it.attributes.href ?? ''))?.[1] ?? []) : null;
}
/** The looks of each template: what is in the style of a page in the folder of templates, with the pictures that names. */
export const readTemplates = (pages) => new Map([...pages].filter(([path]) => TEMPLATES.includes(posix.dirname(path))).flatMap(([path, file]) => {
  const css = quietly(() => parse(read(file)).all.filter((it) => it.name === 'style').map((it) => it.inside.join('').trim()).join('\n'));
  return css ? [[posix.basename(path, '.html'), '\uFEFF' + madeFrom(path) + withPictures(dirname(file), css) + '\n']] : [];
}));
/** [source] with the looks of the template [name], unless it says by itself how it looks. Without a doctype a browser lays it out as it did in 1998, but not while it is written in. */
export const withLooks = (source, name) => !name || templatesOf(parse(source)) ? source
  : source.replace(START, (start) => `${/<!doctype/i.test(start) ? '' : '<!doctype html>'}${start && start + '\n'}<link rel="stylesheet" href="${lookOf(name)}">${start ? '' : '\n'}`);

/** Puts the looks of the [templates] beside each page that names them, and takes them away where none does. Those of a template that is gone stay as they were, also with a page that is moved. */
export function writeLooks(root, now, templates, looks) {
  const there = new Map(looks.map((path) => [path, quietly(() => readFileSync(join(root, path), 'utf8'), '')]));
  const named = new Map([...now].flatMap(([place, it]) => it.gone ? [] : (it.looks ?? []).map((name) => [posix.join(posix.dirname(place), lookOf(name)), name])));
  for (const [path, name] of named) {
    const css = templates.get(name) ?? [...there].find(([other, said]) => posix.basename(other) === lookOf(name) && MADE.test(said))?.[1];
    // A file of this name that was not made here is somebody's own.
    if (css && there.get(path) !== css && (!there.has(path) || MADE.test(there.get(path)))) quietly(() => replace(join(root, path), css));
  }
  for (const [path, said] of there) if (!named.has(path) && MADE.test(said)) quietly(() => { remove(join(root, path)); tidy(root, dirname(join(root, path))); });
}
