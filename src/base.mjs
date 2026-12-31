// What every part of the program needs: where it lies, the language it speaks, what it keeps for itself, and a few small things.
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The folder this program lies in, `.program` in that of the pages. */
export const HERE = dirname(realpathSync(fileURLToPath(import.meta.url)));
export const PROGRAM = '.program', DAY = 24 * 60 * 60_000, KEPT = 7 * DAY;
export const quietly = (work, otherwise) => { try { return work(); } catch { return otherwise; } };
/** Said in the language it was installed in. */
const language = process.env.PACKUP_LANG ?? quietly(() => JSON.parse(readFileSync(join(HERE, 'server.json'), 'utf8')).language) ?? Intl.DateTimeFormat().resolvedOptions().locale;
export const zh = language.startsWith('zh'), t = (en, cn) => zh ? cn : en;
/** Not by rmSync: on Windows, that of Node 24.0 to 24.13 removes nothing, or ends the program, where the path has other than plain letters. */
export const remove = (file) => quietly(() => unlinkSync(file));
export const group = (list, by) => list.reduce((all, it) => all.set(by(it), [...all.get(by(it)) ?? [], it]), new Map());
export const lineOf = (text, at) => text.slice(0, Math.max(0, at)).split('\n').length;
/** A mark of [text], by which to know it again. */
export const hash = (text) => createHash('sha256').update(text).digest('base64url').slice(0, 16);

/** Has [file] hold [words]: all of them or, when this is ended midway, what it held before. What [then] does with it comes before anybody sees it; where that says `false`, it stays as it is. */
export function replace(file, words, then = () => {}) {
  // Two may write the same one at the same moment.
  const next = join(dirname(file), `.${basename(file)}.${process.pid}.tmp`);
  writeFileSync(next, words);
  try { const said = then(next); if (said !== false) renameSync(next, file); return said; } finally { remove(next); }
}
/** Has the note [file] hold [words], and takes those beside it away that are older than a week. */
export function writeNote(file, words) {
  // Only this one: where the program was taken off, its folder does not come back.
  quietly(() => mkdirSync(dirname(file)));
  for (const it of readdirSync(dirname(file))) quietly(() => { if (Date.now() - statSync(join(dirname(file), it)).mtimeMs > KEPT) unlinkSync(join(dirname(file), it)); });
  writeFileSync(file, words);
}
/** What [work] on the pages in [root] says. Where it fails, that is said, but only once a week while it stays the same: whoever works on the pages asks again after every command. */
export function attempt(root, name, what, work) {
  const note = join(root, PROGRAM, 'failed', name);
  try { const says = work() ?? ''; remove(note); return says; } catch ({ message }) {
    if (quietly(() => readFileSync(note, 'utf8')) === message) return '';
    // Where nothing can be noted, it would be said every time.
    return quietly(() => { writeNote(note, message); return t(`Packup could not ${what}: `, `Packup 没能${what}：`) + message.replace(/\.$/, '') + t('. Please tell the user.', '。请告诉用户。'); }, '');
  }
}

/** Where the program in the background listens, and the key a page shows it; the same from the first time on. */
export const config = (root) => quietly(() => JSON.parse(readFileSync(join(root, PROGRAM, 'server.json'), 'utf8')), {});
export function writeConfig(root, next) {
  replace(join(root, PROGRAM, 'server.json'), JSON.stringify(next));
  return next;
}
/** Where [root] is, as short as a shell takes it: what has to stand in quotes cannot begin with `~`. */
export function shortPath(root) {
  const way = relative(homedir(), root).replaceAll(sep, '/');
  return /^(?!\.\.)[\p{L}\p{N}_./-]+$/u.test(way) ? '~/' + way : root.replaceAll(sep, '/');
}
/** What the folder [root] is called in the address of a page: its name, and what is before that from the first one on that is the same, so that these names lead to it wherever they stand first. */
export const called = (root) => { const names = root.split(sep); return names.slice(names.indexOf(names.at(-1))); };
/** How many of the [names] in an address lead to the folder that is [called] so; the page's own come after these. The bar has this same function: it is written into it. */
export const leading = (names, called) => { const at = names.findIndex((_, at) => called.every((it, more) => it === names[at + more])); return at < 0 ? 0 : at + called.length; };
const PORT = 8918;
/** The address of the program in the background, or of [path] there, with what it is [asked]. The bar has this same function: it is written into it. */
export const programAt = (port, path = '', asked = '') => `http://127.0.0.1:${port}/${path}${asked && '?' + new URLSearchParams(asked)}`;
export function setPort(root, to) {
  const now = config(root), port = to || now.port || PORT;
  if (now.key && now.port === port) return now;
  return writeConfig(root, { ...now, port, key: now.key ?? randomBytes(32).toString('hex') });
}
/** An app such as DeepSeek Harness runs this as itself: started again, it would open its window. */
export const NODE = process.versions.electron ? 'node' : process.execPath;
/** What runs a script, by the ending of its name. */
export const RUNS = { js: [NODE], mjs: [NODE], cjs: [NODE], ...process.platform === 'win32' ? { py: ['python'], ps1: ['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File'], cmd: [], bat: [] } : { py: ['python3'], sh: ['bash'] } };
