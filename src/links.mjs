// Links follow what was moved. A link writes a place, but means what is there. The system gives each file and folder a number that stays with it
// wherever it is moved. Which one was at which place is remembered of every page, and of all else that links lead to. So whatever was moved, what a
// link leads to, the page it stands on or a folder around either, one rule puts it right: it leads from where the page is now to where the other is
// now. Where something new has taken the place, the link stays with the place. Nobody is told, and a page has nothing in it but plain addresses.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { DAY, group, hash, KEPT, PROGRAM, quietly, replace } from './base.mjs';
import { numbered, parse, TAGS } from './html.mjs';
import { addressOf, DRIVE, isLocal, named, outside, references, relativePath, rewrite } from './addresses.mjs';
import { flaws } from './faults.mjs';
import { change, decodeBytes, FILES, LINE, read, stateOf, templatesOf, unchanged, withLooks, withoutBar } from './pages.mjs';
import { git } from './history.mjs';

// ---- what is remembered ----

/** Every three words of a page that follow one another, as numbers; three signs of Chinese, which has no spaces to tell words by. */
export function phrases(source) {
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
export function recall(root) {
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
/** Has the next check know what is known [now]. */
export function remember(root, now) {
  const file = join(root, PROGRAM, MEMORY), words = JSON.stringify(Object.fromEntries(now));
  if (quietly(() => readFileSync(file, 'utf8')) !== words) quietly(() => replace(file, words));
}

/** Each of the [pages] as it is [now]; only one that is not in the state it [was] is read. */
export function takeStock(pages, was, states, time) {
  const now = new Map();
  for (const [place, file] of pages) {
    const seen = was?.get(place), state = states.get(place);
    if (state && !(unchanged(seen, state) && !seen.gone && seen.looks !== undefined)) quietly(() => {
      const bytes = readFileSync(file), source = withoutBar(bytes), text = hash(source);
      if (!source.trim()) return;
      // Where one was gone, only the same one is known again.
      const { gone, to, ...before } = seen?.gone && seen.text !== text ? {} : seen ?? {}, { links, had } = before;
      now.set(place, { ...before, ...before.text === text ? { looks: templatesOf(parse(source)) } : gist(dirname(file), source), ...state, since: before.since ?? (was ? time : 0) });
      // Also when it says once more what it said the last time, for in between the person may have changed something.
      if (before.text !== text || before.at) now.get(place).known ??= { links, had };
      if (decodeBytes(bytes) !== numbered(source) + LINE + '\n') now.get(place).at = '';
    });
    if (!now.has(place) && seen) now.set(place, { ...seen });
  }
  return now;
}

// ---- where it is now ----

const drives = new Map();
/** What a program of Windows itself answers. */
const askWindows = (name, words) => { const folder = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32'); return execFileSync(join(folder, name), words, { cwd: folder, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, windowsVerbatimArguments: true, timeout: 8000 }).toString(); };
/** Whether it can be told what is at [place]. Outside of the notebook that is of use only on Windows, which finds a file by its number, and on its own drives: one on another computer would have everybody wait. */
export function near(place) {
  if (!outside(place)) return true;
  if (process.platform !== 'win32' || place.startsWith('/')) return false;
  const drive = place.slice(0, 2);
  if (drive !== '..' && !drives.has(drive)) drives.set(drive, quietly(() => !!askWindows('mountvol.exe', [drive, '/L']), false));
  return drive === '..' || drives.get(drive);
}
export const stateAt = (root, place) => quietly(() => stateOf(resolve(root, place)), null);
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
export const share = ({ some = [] }, all) => some.filter((one) => all.has(one)).length / some.length;
/** Whether the page [here] is the one that was there, maybe with something written in it. */
const samePage = (here, it) => here.text === it.text || sameFile(here, it) || share(it, new Set(here.some)) > 0.3;
const ending = (a, b) => { let same = 0; while (same < a.length && a.at(-1 - same) === b.at(-1 - same)) same++; return same; };

/** Brings what [was] known up to date with the pages there are [now] and all the [others]: where each thing is that is not where it was, and of each page that came from elsewhere, from where. Gives the pages that were moved: from where, and to where. */
export function trace(root, others, was, now, time) {
  const moves = [], pages = [...now], numbers = new Map(pages.map(([place, it]) => [it.id, place])), lost = [], found = new Map(), said = new Map();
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
    moves.push([old, place]);
  }
  for (const [place, it] of lost) if (found.has(it.to) && now.get(place).gone) now.set(place, { ...it, to: found.get(it.to) });
  return moves;
}

/** What is [known] of [place], where a link may have written it in other letters, small or capital. */
export const known = (all, place) => all.get(place) ?? [...all].find(([one]) => one.toLowerCase() === place.toLowerCase())?.[1];

/** Has every link lead to where what it means is [now], and puts in the bar's line and the numbers where they lack, and the line of the template [usual] where nothing says how the page looks. */
export function relink(root, pages, was, now, usual, time) {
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
  if (work.some(([, it, next]) => next.size || !it.at)) remember(root, now);
  for (const [place, it, next] of work) try {
    if (next.size || !it.at) {
      const file = pages.get(place), { source, is } = change(file, (source) => {
        // What has been written since is another page, which the next check looks at.
        if (hash(source) !== it.text) throw Error('Written meanwhile');
        return numbered(withLooks(rewrite(source, ({ link, address }) => link && next.get(address) || null), usual));
      });
      Object.assign(it, gist(dirname(file), source), is);
    }
    delete it.from; delete it.old;
  } catch { it.at = ''; }
}
