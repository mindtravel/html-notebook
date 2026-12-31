// A check: every page has its bar, its numbers and its looks, each link leads to where what it means is now, and whoever wrote something is told what is wrong with it.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { attempt, hash, quietly, t } from './base.mjs';
import { added, byLine, flaws, report } from './faults.mjs';
import { DEFAULTS, findPages, read, readTemplates, stateOf, touchedAt, unchanged, writeBars, writeLooks } from './pages.mjs';
import { changedFile, moveChanges, undone } from './changes.mjs';
import { known, near, recall, relink, remember, stateAt, takeStock, trace } from './links.mjs';

/** Has all pages be as they should. Whatever ends this midway, the next one goes on from there. A [quiet] one, that nobody waits for, does nothing while any page is being written.
 * When somebody is there to be [told], says what is wrong with what was written since anybody was, or with [every] page; one that was found wrong is looked at until it is right. Those on which something
 * is gone that the person has changed are put into [back]. */
export function check(root, { every = false, quiet = false, told = false, back = [] } = {}) {
  const { pages, bars, looks, others, unread } = findPages(root), time = Date.now();
  writeBars(root, { pages, bars });
  const states = new Map([...pages].map(([place, file]) => [place, quietly(() => stateOf(file))]));
  if (quiet && [...states.values()].some((it) => Math.abs(time - it?.at / 1e6) < 2000)) return '';
  const was = recall(root), now = takeStock(pages, was, states, time), templates = readTemplates(pages), usual = DEFAULTS.find((it) => templates.has(it));
  // Nothing is given to a page that does not ask for it, unless the person has a template for just these.
  if (usual) for (const it of now.values()) if (!it.gone && it.looks === null) Object.assign(it, { looks: [usual], at: '' });
  writeLooks(root, now, templates, looks);
  // What the person has written since the last check is another file than it was then, and may have been moved after that.
  const files = new Set([...now.values()].map((it) => it.id));
  for (const [place, it] of was ?? []) if (it.text && !it.gone && it.id !== now.get(place)?.id) { const id = changedFile(root, place); if (id && files.has(id)) it.id = id; }
  const moves = trace(root, others, was ?? new Map(), now, time);
  quietly(() => moveChanges(root, moves));
  // When each was written, put there or taken away, for whoever says only after others have looked that it was them.
  if (was) for (const [place, it] of now) {
    const had = was.get(place), { at } = states.get(place) ?? {};
    if (it.text && (at ? at !== had?.at : it.gone === time)) it.wrote = at && had?.text && !had.gone ? at / 1e6 : touchedAt(join(root, place));
  }
  relink(root, pages, was ?? new Map(), now, usual, time);
  const says = !told ? [] : [attempt(root, 'folders', t('read a folder', '读一个文件夹'), () => { if (unread.length) throw Error(unread.join('; ')); }),
    ...[...now].filter(([place, it]) => pages.has(place) && (every || it.known)).map(([place, it]) => attempt(root, hash(place), t(`check ${place}`, `检查 ${place}`), () => judged(root, pages.get(place), place, it, every, back)))];
  remember(root, now);
  return says.filter(Boolean).join('\n');
}
/** What is to be said of the page at [place], of which [it] is known. */
function judged(root, file, place, it, every, back) {
  if (!existsSync(file)) return '';
  const source = read(file), found = it.known ? added(flaws(dirname(file), source, it.known.links), it.known.had ?? []) : [], gone = undone(root, place, source);
  if (gone.length) back.push(place);
  if (found.every((one) => one.once)) delete it.known;
  const all = every ? byLine(flaws(dirname(file), source)) : found;
  return [all.length && report(place, all, all.every((one) => one.once) ? '' : t('Just fix this file.', '把这个文件改好就行。')),
    gone.length && report(place, gone, t('Put this back, unless the user has asked for it to be so.', '把用户改的放回去，除非这就是用户要的。'))].filter(Boolean).join('\n');
}
/** Where what was at [place] is now; null when it is nowhere. It may have been moved this moment: unless it is where the last check saw it, it is looked for. A [quiet] look does not search again for what that did not find. */
export function whereIs(root, place, quiet = false) {
  if (!near(place) || existsSync(resolve(root, place))) return place;
  for (let looked = false; ; looked = true) {
    const all = recall(root) ?? new Map(), it = known(all, place);
    if (it?.to && unchanged(all.get(it.to), stateAt(root, it.to))) return it.to;
    if (looked || quiet && it?.gone && !it.to) return null;
    check(root, { quiet });
  }
}
