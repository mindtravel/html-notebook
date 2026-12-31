// Random things done to the pages, by hand and by agents: pages, files and folders are moved, renamed, copied, thrown away, brought back and written anew, and some checks are ended halfway. After each whole check: does every link lead to
// what it means? The truth is kept here, apart from the program: every page, file and folder has a number of its own and a place, and each link knows what it means.
//   node test/random/links.mjs [seed] [rounds] [hard]      `hard` also kills checks midway, and has three run at once.
//   NOID=1: as if the system gave files no numbers, as in WSL. FULL=1: says all that was done. WATCH=<place>,<place>: what the program knows of these.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { NAME } from '../running.mjs';
import { randomOf } from './random.mjs';

const [first = Date.now() % 1e6, rounds = 30] = process.argv.slice(2, 4).map(Number), hard = process.argv[4] === 'hard', windows = process.platform === 'win32', noid = process.env.NOID === '1';
const { random, below, pick, chance } = randomOf(first * 7919 + 13), P = path.posix, src = fileURLToPath(new URL('../../src/', import.meta.url));
process.env.PACKUP_LANG = 'en';
const asModule = (code) => 'data:text/javascript,' + encodeURIComponent(code);
const BLIND = asModule("import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module'; const real = fs.statSync; fs.statSync = (file, how) => { const it = real(file, how); if (it && how?.bigint) it.birthtimeNs = 0n; return it; }; syncBuiltinESMExports();");
if (noid) await import(BLIND);
const { check } = await import('../../src/check.mjs'), { serve } = await import('../../src/server.mjs');

const top = fs.mkdtempSync(path.join(os.tmpdir(), 'links ')), root = path.join(top, NAME), at = (place) => path.join(root, place);
for (const name of fs.readdirSync(src, { recursive: true })) if (path.extname(name)) { fs.mkdirSync(path.dirname(at('.program/' + name)), { recursive: true }); fs.copyFileSync(src + name, at('.program/' + name)); }
fs.writeFileSync(at('.program/server.json'), JSON.stringify({ port: 20000 + process.pid * 7 % 40000, key: 'k' }));

// ---- the truth ----

const LINE = '<script src=".nav.js"></script>', log = [], say = (...all) => log.push(all.join(' '));
/** By their numbers: `kind`, `place`, null when it is deleted, and of a page its `words` and `links`. Copies are of one `family`. */
const things = new Map();
let uid = 0, link = 0, round = 0;
/** What the last whole check saw at which place, and what one that was cut off may have seen there. */
const knows = new Map(), perhaps = new Map();
const exists = (place) => fs.existsSync(at(place)), isOut = (place) => place.startsWith('../'), inBin = (it) => it.place.startsWith('Trash/');
const alive = (kind) => [...things.values()].filter((it) => it.place && (!kind || it.kind === kind)), whoIs = (place) => alive().find((it) => it.place === place);
const NAMES = ['总览', '计划', 'a b', 'x#1', '100%', '问答'], FOLDERS = ['', '甲/', '乙/', '甲/丙/', '乙/丙/', windows ? 'Q w/' : 'Q? w/', '丁/'], EXT = { page: '.html', file: '.pdf', folder: '' };
const text = (many = 60) => Array.from({ length: many }, () => String.fromCodePoint(0x4e00 + below(20000))).join('');
const encoded = (place) => place.replaceAll('%', '%25').replaceAll(' ', '%20').replaceAll('#', '%23').replaceAll('?', '%3F');
const spot = (kind, name) => (kind !== 'page' && chance(0.25) ? '../外面/' + pick(['', '里/']) : pick(FOLDERS)) + (name && chance(0.7) ? name : pick(NAMES) + (chance(0.4) ? below(9) : '') + (kind === 'folder' ? ' 夹' : '') + EXT[kind]);
/** A place where nothing is, though something may have been a moment ago. */
const free = (kind, name) => { for (;;) { const place = spot(kind, name); if (!exists(place) && ![...things.values()].some((it) => it.place?.startsWith(place + '/'))) return place; } };

let clock = 0, moment = 1.5e9;
/** Writes a file, [anew] by putting another in its place. No two at the same moment, as nobody is as fast as this. */
function write(place, says, anew) {
  fs.mkdirSync(path.dirname(at(place)), { recursive: true });
  const to = anew ? path.join(path.dirname(at(place)), '.w' + below(1e9)) : at(place);
  clock = Math.max(Date.now(), clock + 0.01);
  fs.writeFileSync(to, says);
  fs.utimesSync(to, clock / 1e3, clock / 1e3);
  if (anew) fs.renameSync(to, at(place));
}
const body = (it) => `<p data-uid="${it.mark ?? it.uid}">${it.words.join('</p>\n<p>')}</p>\n` + it.links.map((one) => `<a data-k="${one.k}" href="${one.raw.replaceAll('&', '&amp;')}">去</a>`).join('\n') + '\n';
const put = (it, anew) => { write(it.place, (chance(0.5) ? '\uFEFF' : '') + body(it) + (chance(0.5) ? LINE + '\n' : ''), anew); };
/** At a moment that every system can copy exactly. */
const dated = (place) => { moment += 7; fs.utimesSync(at(place), moment, moment); };
const putFile = (place, anew) => { write(place, text(20 + below(20)), anew); dated(place); };
/** The place that [raw] leads to from the page [from]. */
const target = (from, raw) => path.relative(root, fileURLToPath(new URL(raw.replace(/^[a-z]:[\\/]/i, 'file:///$&'), pathToFileURL(at(from))))).split(path.sep).join('/') || '.';
/** An address as an agent would write it. */
function address(from, to, kind) {
  if (chance(0.1)) return 'file://' + (windows ? '/' : '') + encoded(path.resolve(root, to).split(path.sep).join('/')) + (kind === 'page' ? pick(['', '#x']) : '');
  return encoded(path.relative(path.dirname(at(from)), at(to)).split(path.sep).join('/') || '.') + (kind === 'folder' ? pick(['', '/']) : kind === 'page' ? pick(['', '', '#x', '?a=1']) : '');
}
/** What the page says on the disk now: the addresses may have been put right since. */
function load(it) {
  const says = fs.readFileSync(at(it.place), 'utf8');
  for (const one of it.links) {
    const found = says.match(new RegExp(`data-k="${one.k}" href="([^"]*)"`));
    if (!found) fail(`link ${one.k} is not in ${it.place} any more, which says ${says.slice(0, 1500)}`, it.uid);
    one.raw = found[1].replaceAll('&amp;', '&');
  }
}
const isWhole = (raw) => /^file:/.test(raw);
/** A new link on [page] to the thing [to], which is thought to be at its place. */
const aim = (page, to) => { const raw = address(page.place, to.place, to.kind); return { k: ++link, to: to.uid, raw, at: to.place, fresh: true, from: page.place, whole: isWhole(raw) }; };
const some = () => pick(alive(pick(['page', 'page', 'page', 'file', 'file', 'folder']))) ?? pick(alive());

/** Everything in [from] lies in [to] now. */
const carried = (from, to) => { for (const it of alive()) if (it.place === from || it.place.startsWith(from + '/')) { it.place = to + it.place.slice(from.length); it.moves = (it.moves ?? 0) + 1; for (const one of it.links ?? []) if (one.fresh) one.adrift = true; } };
const rename = (from, to) => { fs.mkdirSync(path.dirname(at(to)), { recursive: true }); fs.renameSync(at(from), at(to)); carried(from, to); };
const gone = (it) => { it.alike = it.former; it.last = it.place; it.place = null; it.died = true; };
/** Where that thing is, or the one that took its place when it was gone. */
const successor = (id) => { const it = things.get(id); return !it ? null : it.place ?? (it.heir ? successor(it.heir) : it.last && whoIs(it.last)?.place) ?? null; };
function make(kind, place = free(kind), links = below(4)) {
  const it = { uid: ++uid, kind, place, family: uid, words: [text(), text(30)], links: [] };
  if (kind === 'page') { it.links = Array.from({ length: links }, some).filter(Boolean).map((to) => aim(it, to)); put(it, chance(0.5)); }
  else if (kind === 'file') putFile(place);
  else { fs.mkdirSync(at(place), { recursive: true }); fs.writeFileSync(path.join(at(place), 'in.txt'), 'x'); dated(place); }
  things.set(it.uid, it);
  say('make', kind, it.uid, place, it.links.map((one) => `${one.k}>${one.to}`));
  return it;
}
/** Writes the page [it] again, now and then as another file in its place. */
const rewritten = (it) => { const anew = chance(0.5); it.renewed ||= anew; put(it, anew); return anew ? 'anew' : ''; };

// ---- what is done to it ----

const inside = (to, from) => (to + '/').startsWith(from + '/');
/** The links on [it] to pages and files in its own folder. */
const beside = (it) => it.links.filter((one) => { const to = things.get(one.to); return to?.place && P.dirname(to.place) === P.dirname(it.place) && one.to !== it.uid && to.kind !== 'folder'; });
const ops = {
  page() { make('page'); },
  file() { make('file'); },
  folder() { if (alive('folder').length < 6) make('folder'); },
  move() {
    const it = some();
    if (!it) return;
    const from = it.place, to = free(it.kind, P.basename(from));
    if (inside(to, from)) return;
    rename(from, to);
    say('move', it.uid, from, '=>', to);
  },
  /** A whole folder, with all there is in it. */
  carry() {
    const from = pick([...new Set(alive().filter((it) => !isOut(it.place) && !inBin(it)).map((it) => P.dirname(it.place)).filter((it) => it !== '.'))]);
    if (!from) return;
    const to = pick(['甲', '乙', '丁', '戊', '戊/己', '乙/庚', '甲/丙']);
    if (exists(to) || inside(to, from) || inside(from, to)) return;
    rename(from, to);
    say('carry', from, '=>', to);
  },
  /** In the place of another one. */
  over() {
    const it = pick(alive(pick(['page', 'file']))), other = it && pick(alive(it.kind).filter((one) => one !== it));
    if (!other || alive('page').length < 6) return;
    const from = it.place, to = other.place;
    gone(other);
    other.heir = it.uid;
    if (other.family === it.family) it.overKin = true;
    rename(from, to);
    say('move', it.uid, from, 'over', other.uid, to);
  },
  throwAway() {
    const it = pick(alive().filter((it) => !inBin(it) && !isOut(it.place)));
    if (!it || alive('page').length < 6) return;
    const from = it.place, name = P.basename(from), to = exists('Trash/' + name) ? `Trash/${it.uid} ${name}` : 'Trash/' + name;
    rename(from, to);
    say('throw away', it.uid, from, '=>', to);
  },
  bringBack() {
    const it = pick(alive().filter(inBin));
    if (!it) return;
    const from = it.place, to = it.was && !exists(it.was) && chance(0.5) ? it.was : free(it.kind, P.basename(from));
    if (inside(to, from)) return;
    rename(from, to);
    say('bring back', it.uid, from, '=>', to);
  },
  remove() {
    const it = some();
    if (!it || alive('page').length < 6 || alive().some((one) => one.place.startsWith(it.place + '/'))) return;
    say('remove', it.uid, it.place);
    fs.rmSync(at(it.place), { recursive: true });
    gone(it);
  },
  edit() {
    const it = pick(alive('page'));
    if (!it) return;
    load(it);
    it.words.push(text(12));
    if (chance(0.5)) { const to = some(); it.links.push(aim(it, to)); say('  link', link, 'to', to.uid, 'as', it.links.at(-1).raw); }
    if (chance(0.15)) { it.links.splice(below(it.links.length), 1); it.cut = true; }
    say('edit', it.uid, it.place, rewritten(it));
  },
  /** Another page altogether, but the same file. */
  rewrite() {
    const it = pick(alive('page'));
    if (!it || it.moves || it.copied) return;
    load(it);
    Object.assign(it, { words: [text(80)], former: it.family, family: -it.uid, wholly: true });
    put(it, false);
    say('rewrite', it.uid, it.place);
  },
  replace() {
    const it = pick(alive('file'));
    if (!it) return;
    const anew = chance(0.5);
    putFile(it.place, anew);
    if (anew) it.renewed = true;
    it.written = true;
    say('replace', it.uid, it.place, anew ? 'anew' : '');
  },
  /** Moved, and most of it as it was. */
  moveAndEdit() {
    const it = pick(alive('page'));
    if (!it) return;
    load(it);
    const from = it.place, to = free('page', P.basename(from));
    rename(from, to);
    it.words.push(text(20));
    say('move', it.uid, from, '=>', to, 'and edit', rewritten(it));
  },
  /** Whoever moves it sees to its links. */
  moveAndCorrect() {
    const it = pick(alive('page').filter((it) => !it.moves));
    if (!it) return;
    load(it);
    const from = it.place, to = free('page', P.basename(from)), before = it.links.map((one) => one.raw);
    rename(from, to);
    for (const one of it.links) {
      const meant = things.get(one.to);
      if (!meant?.place) { one.adrift = true; continue; }
      const raw = address(to, meant.place, meant.kind);
      Object.assign(one, { raw, whole: isWhole(raw), at: meant.place, fresh: true, from: to, adrift: before.includes(raw) && !isWhole(raw) });
      one.known &&= knows.get(meant.place) === meant.uid;
    }
    it.corrected = true;
    rewritten(it);
    say('move', it.uid, from, '=>', to, 'and correct');
  },
  /** Written elsewhere, and taken away here. */
  copyAndRemove() {
    const it = pick(alive(pick(['page', 'file'])));
    if (!it) return;
    const from = it.place, to = free(it.kind, P.basename(from)), { atime, mtime } = fs.statSync(at(from));
    fs.mkdirSync(path.dirname(at(to)), { recursive: true });
    fs.copyFileSync(at(from), at(to));
    if (it.kind === 'file' || chance(0.5)) fs.utimesSync(at(to), atime, mtime);
    fs.unlinkSync(at(from));
    carried(from, to);
    it.renewed = true;
    if (it.kind === 'file') it.copiedOver = true;
    say('copy', it.uid, from, '=>', to, 'and remove');
  },
  copy() {
    const it = pick(alive(pick(['page', 'page', 'file'])));
    if (!it) return;
    if (it.kind === 'page') load(it);
    const to = free(it.kind);
    fs.mkdirSync(path.dirname(at(to)), { recursive: true });
    fs.copyFileSync(at(it.place), at(to));
    const one = { ...it, uid: ++uid, mark: it.mark ?? it.uid, place: to, words: [...it.words], links: (it.links ?? []).map((one) => ({ ...one, copy: target(to, one.raw) })), renewed: true, moves: 0 };
    it.copied = one.copied = true;
    things.set(one.uid, one);
    say('copy', it.uid, it.place, 'to', one.uid, to);
  },
  /** The old one is put away, and something new is written in its place. */
  archive() {
    const it = pick(alive('page'));
    if (!it) return;
    const from = it.place, to = free('page', P.basename(from));
    rename(from, to);
    say('put away', it.uid, from, '=>', to);
    if (exists(P.dirname(from))) make('page', from, 1);
  },
  /** With one it leads to, that lies beside it. */
  archiveTwo() {
    const it = pick(alive('page').filter((it) => beside(it).length));
    if (!it) return;
    const other = things.get(pick(beside(it)).to), into = '旧/' + round + '-' + ++uid + '/', old = [it, other].map((one) => [one, one.place]);
    for (const [, from] of old) rename(from, into + P.basename(from));
    say('put away', it.uid, 'and', other.uid, 'to', into);
    for (const [one, from] of old) make(one.kind, from, 0);
  },
  /** An agent still has the old address in mind. */
  late() {
    const it = pick(alive('page')), all = [...knows].filter(([place, id]) => { const to = things.get(id); return !exists(place) && to?.place && !to.loose && to.place !== place; });
    if (!it || !all.length) return;
    const [place, id] = pick(all);
    load(it);
    const one = { ...aim(it, { ...things.get(id), place }), late: true };
    it.links.push(one);
    put(it, false);
    say('link', one.k, 'in', it.uid, 'to', id, 'by its old place', place);
  },
};
const OFTEN = 'page page file folder move move move move carry carry over throwAway throwAway bringBack remove edit edit edit rewrite replace moveAndEdit moveAndEdit moveAndCorrect copyAndRemove copy archive archiveTwo late late'.split(' ');

// ---- where a link may lead ----

const counts = { followed: 0, stayed: 0, taken: 0, dead: 0, loose: 0, clicks: 0, looks: 0 };
/** Says why it is wrong, with what was done last, and to each of [ids]. */
function fail(why, ...ids) {
  const about = ids.filter(Boolean).map((id) => `\n-- about ${id}\n` + log.filter((it) => new RegExp(`(^|[ ,>])${id}($|[ ,>])`).test(it)).slice(-16).join('\n')).join('');
  console.log(`seed ${first} round ${round}: ${why}\n${log.slice(process.env.FULL ? 0 : -30).join('\n')}${about}\n${root}`);
  process.exit(1);
}
/** Where the program may have seen that thing. */
const seenAt = (id) => [...[...knows].filter(([, one]) => one === id), ...[...perhaps].filter(([, all]) => all.includes(id))].map(([place]) => place);
/** Who ever was at which place. */
const ever = new Map();
function note() {
  for (const it of alive()) {
    if (!ever.has(it.place)) ever.set(it.place, new Set());
    const all = ever.get(it.place);
    for (const id of all) if (id !== it.uid) things.get(id).ousted = true;
    all.add(it.uid);
  }
  forget();
}
/** Where that thing is, or was last, or what is so much like it that it may be taken for it when it is gone. */
function fate(id, seen = new Set()) {
  const it = things.get(id);
  if (it.place || seen.has(id)) return it.place ? [it.place] : [];
  seen.add(id);
  const kin = [...things.values()].filter((one) => one !== it && one.kind === it.kind && [it.family, it.alike].includes(one.family));
  return [successor(id), it.last, ...kin.flatMap((one) => fate(one.uid, seen)), ...it.heir ? fate(it.heir, seen) : []].filter(Boolean);
}
/** What a link that is read as leading to [here] may lead to. */
const heirs = (here) => [here, ...[...ever.get(here) ?? []].flatMap((id) => fate(id))];
/** Every place that is reached from [place] when a file is what is at its place: one took it, that one was moved, another took the place it had then. */
function chain(place, all = new Set()) {
  if (!all.has(place)) { all.add(place); for (const id of ever.get(place) ?? []) if (things.get(id).kind !== 'page') for (const [it, ids] of ever) if (ids.has(id)) chain(it, all); }
  return all;
}
/** Written anew while one that says the same was made. */
const fresh = (it) => it.renewed || noid;
const unsure = (it) => (fresh(it) || it.shaken) && [...things.values()].some((one) => one !== it && (one.place ? one.copied || fresh(one) || one.shaken : one.died) && one.family === it.family);
/** Something else is where that thing once was: a file is what is at its place, as a program may save it by putting another there. */
const ousted = (it) => it.kind !== 'page' && it.ousted;
/** Where any page of that family ever was. */
const homes = (page) => [...ever].filter(([, all]) => [...all].some((id) => things.get(id).family === page.family)).map(([place]) => place);

/** `all` places to which the link [l] on [page] may lead now; it is `loose` when that is less than certain, `dead` when what it means is gone. */
function right(l, page) {
  const t = things.get(l.to), all = new Set(), add = (places) => { for (const it of places) all.add(it); }, kin = alive().filter((it) => t && it.family === t.family && it.uid !== t.uid).map((it) => it.place);
  const place = l.at, seen = knows.get(place), passed = perhaps.get(place) ?? [], others = [seen, ...passed].filter(Boolean).flatMap((id) => fate(id)), asWritten = () => { for (const from of homes(page)) add(heirs(target(from, l.raw))); };
  if (exists(place)) {
    add([place, ...t ? fate(t.uid) : [], ...passed.flatMap((id) => fate(id))]);
    if (t) add(seenAt(t.uid).filter((it) => exists(it) || !t.place));
    return { all };
  }
  // One that is not there any more, and was not known at this place: whoever wrote the link knew more than the program could.
  const unseen = !t || seen !== t.uid && !l.known;
  if (!t?.place) {
    add([place, ...passed.flatMap((id) => fate(id)), ...t ? fate(t.uid) : []]);
    if (t) for (const one of things.values()) if (one.family === t.family) add(seenAt(one.uid));
    if (unseen) { add(others); asWritten(); }
    return { all, dead: true };
  }
  all.add(t.place);
  // Another one may have been seen there meanwhile.
  const passing = [...new Set(passed)].filter((id) => id !== t.uid);
  if (passing.length) {
    add([...seenAt(t.uid).filter(exists), ...passing.flatMap((id) => fate(id)), ...others]);
    if (!seen || passing.some((id) => things.get(id).kind !== 'page')) all.add(place);
    return { all, loose: true };
  }
  if (t.copied || noid || unsure(t)) add(kin);
  // Moved to where the one it was a copy of has just been deleted, and written anew: it looks as if that one was changed, and this one deleted.
  if (unsure(t)) all.add(place);
  // It was put right in a check that was cut off, and then something else was put there.
  add(seenAt(t.uid).filter((it) => it !== place && exists(it)));
  // One whose number and words changed at once is another one. On Linux nobody can say where a file is outside of the root.
  const sameName = P.basename(place) === P.basename(t.place), number = t.kind !== 'page' && t.renewed && !(t.copiedOver && !t.written && !isOut(t.place) && sameName) || t.kind === 'page' && fresh(t) && (t.wholly || t.overKin)
    || noid && (t.kind === 'folder' || t.kind === 'file' && (t.written || !sameName) || t.wholly), far = !windows && (isOut(t.place) || isOut(place) || t.astray);
  if (!(unseen || number || far || t.loose || l.late && t.kind !== 'page')) return { all };
  add(seenAt(t.uid));
  if (l.late) for (const [it, ids] of ever) if (ids.has(t.uid) && (t.ousted || exists(it))) add(t.ousted ? [...heirs(it), ...chain(it)] : [it]);
  if (t.former) add(alive('page').filter((it) => it.family === t.former).map((it) => it.place));
  add([place, ...others]);
  asWritten();
  return { all, loose: true };
}

// ---- is it so? ----

/** After a whole check that has [said] so. */
function verify(said) {
  for (const page of alive('page')) {
    if (!exists(page.place)) fail(`${page.place} is not there`, page.uid);
    const says = fs.readFileSync(at(page.place), 'utf8'), words = (html) => html.replace(/href="[^"]*"/g, '').trim();
    if (!says.endsWith(LINE + '\n') || says.split(LINE).length !== 2 || !fs.existsSync(path.join(path.dirname(at(page.place)), '.nav.js'))) fail(`no bar in ${page.place}`);
    const old = page.links.map((one) => ({ ...one }));
    load(page);
    if (words(says.replace('\uFEFF', '').replace(LINE + '\n', '')) !== words(body(page))) fail(`more than links is changed in ${page.place}`);
    for (const [n, l] of page.links.entries()) {
      const to = target(page.place, l.raw), was = old[n], t = things.get(l.to), parts = (raw) => [isWhole(raw), raw.split(/[?#]/)[0].endsWith('/'), ...raw.split(/[?#]/).slice(1)].join();
      if (parts(l.raw) !== parts(was.raw) || isWhole(l.raw) !== was.whole) fail(`link ${l.k} was ${was.raw} and is ${l.raw}`, page.uid);
      let { all, loose, dead } = right({ ...l, raw: was.raw }, page);
      const asWritten = () => { for (const from of homes(page)) for (const it of heirs(target(from, was.raw))) all.add(it); };
      // Written before the page was moved again: read from where it is now, it may have led to something else. One link less and one more, it looks as if whoever moved it had seen to the others.
      if (l.adrift || page.cut && page.moves || l.copy && page.moves || page.links.some((_, m) => m !== n && old[m].raw === was.raw && old[m].at !== was.at) || fresh(page) && (page.wholly || page.overKin || unsure(page))) { loose = true; asWritten(); }
      if (l.copy && !page.moves) {
        const here = target(page.place, was.raw);
        loose = true;
        if (!exists(here)) asWritten();
        else all = new Set([here, ...[...things.values()].some((it) => it !== page && it.family === page.family && (!it.place || it.moves && fresh(it))) || seenAt(page.uid).length ? all : []]);
      }
      // What it said was nowhere when it was seen for the first time: it may name where that was last.
      if (loose && !exists(to)) for (const from of homes(page)) for (const id of ever.get(target(from, was.raw)) ?? []) for (const [it, ids] of ever) if (ids.has(id)) all.add(it);
      if (!all.has(to)) fail(`link ${l.k} on page ${page.uid} ${page.place} leads to ${to}, not to ${[...all].join(' or ')}; it was at ${l.at} and written ${was.raw}, now ${l.raw}, means ${l.to}\nsaid: ${said}`, page.uid, l.to);
      counts[loose ? 'loose' : dead ? 'dead' : to !== t?.place ? 'taken' : to !== l.at ? 'followed' : 'stayed']++;
      const now = whoIs(to);
      l.to = now ? now.uid : to === l.at ? l.to : undefined;
      l.at = to;
      l.fresh = l.adrift = l.copy = l.late = undefined;
      l.known ||= !!now && now.kind !== 'page';
      // It leads nowhere, though what it meant is somewhere: from now on nobody can tell what it means.
      if (!now && things.get(l.to)?.place) l.to = undefined;
    }
  }
  for (const it of said.split('\n').filter(Boolean)) if (!/leads to .* which is not there$|^Just fix this file\.$/.test(it)) fail('said: ' + said);
}
const states = () => JSON.stringify(alive('page').map((it) => { const { ino, mtimeNs } = fs.statSync(at(it.place), { bigint: true }); return [it.place, `${ino}`, `${mtimeNs}`]; }));
/** After a whole check the program knows of every page, and of what is linked. */
function learn() {
  const linked = new Set(alive('page').flatMap((it) => it.links.map((one) => one.at)));
  // Another one was there for a moment, and may have been seen.
  for (const [place, ids] of perhaps) if (!exists(place) && ids.some((id) => id !== knows.get(place))) knows.delete(place);
  // With another number and other words at once nobody knows it again.
  for (const [place, id] of knows) { const it = things.get(id); if (fresh(it) && (it.kind === 'page' ? it.wholly || unsure(it) || it.overKin : !it.copiedOver || it.written) && it.place !== place) knows.delete(place); }
  for (const [place, id] of knows) { const it = things.get(id); if (it.kind !== 'page' && (it.place === place ? !linked.has(place) : it.place && !linked.has(it.place))) knows.delete(place); }
  for (const it of alive()) { it.loose = !(it.kind === 'page' || linked.has(it.place)); if (!it.loose) knows.set(it.place, it.uid); if (!inBin(it)) it.was = it.place; }
  perhaps.clear();
  inherit();
  for (const it of things.values()) { it.moves = 0; it.cut = it.died = it.former = it.shaken = it.astray = it.overKin = it.renewed = it.written = it.wholly = it.copied = it.corrected = it.copiedOver = false; }
}

// ---- checks that do not come to their end, and a person who clicks ----

const DEAF = asModule("globalThis.fetch = async () => { throw Object.assign(Error('no'), { cause: { code: 'EPERM' } }); };"), command = [...noid ? ['--import', BLIND] : [], '--import', DEAF, at('.program/packup.mjs')];
const runOne = () => new Promise((done) => { spawn(process.execPath, command, { stdio: 'ignore' }).on('close', done); });
const inherit = () => { for (const it of things.values()) if (!it.place && !it.heir && it.last) it.heir = whoIs(it.last)?.uid; };
const maybeSeen = () => { inherit(); for (const it of alive()) { if (isOut(it.place)) it.astray = true; perhaps.set(it.place, [...perhaps.get(it.place) ?? [], it.uid]); } };
/** A check that is ended after so many files were written, one that waits for nobody, one that is killed, three at once. */
async function halfway() {
  const before = new Map(alive('page').map((it) => { load(it); return [it, it.links.map((one) => one.raw)]; })), kind = random();
  maybeSeen();
  for (const it of alive('page')) it.shaken = true;
  if (kind < 0.5) {
    const { renameSync } = fs;
    let left = below(chance(0.5) ? 4 : 14);
    say('ended after', left);
    fs.renameSync = (...paths) => { if (left-- <= 0) throw Error('ended'); return renameSync(...paths); };
    syncBuiltinESMExports();
    try { check(root); } finally { fs.renameSync = renameSync; syncBuiltinESMExports(); }
  } else if (kind < 0.7 || !hard) {
    say('quiet');
    // It does nothing where a page was written this moment.
    if (chance(0.8)) alive('page').forEach((it, more) => { const then = new Date(Date.now() - 1e4 - 10 * more); fs.utimesSync(at(it.place), then, then); });
    check(root, { quiet: true });
  } else if (kind < 0.9) {
    const after = 40 + below(90);
    say('killed after', after);
    spawnSync(process.execPath, ['-e', `const it = require('child_process').spawn(process.execPath, ${JSON.stringify(command)}, { stdio: 'ignore' }); setTimeout(() => { it.kill('SIGKILL'); process.exit(); }, ${after})`]);
  } else { say('three at once'); await Promise.all([runOne(), runOne(), runOne()]); }
  for (const [it, was] of before) { load(it); it.links.forEach((one, n) => { if (one.raw !== was[n]) one.fresh = true; }); }
}
const asked = (what, page, body) => fetch(`http://127.0.0.1:${port}/page?${new URLSearchParams({ key: 'k', do: what, page })}`, { method: 'POST', body }).then((it) => it.json());
/** Pages that are on the screen since a while, as they were then; and in `lost` what could not be told from there any more. */
let screen = [];
/** The person clicks there: a link leads to what it means, whatever has been moved, this moment or before. */
async function click() {
  const shown = pick(screen);
  if (!shown) return;
  const page = things.get(shown.uid), l = pick(shown.links);
  maybeSeen();
  if (chance(0.3) && page.place && page.place !== shown.place) {
    const { to } = await asked('look', shown.place.slice(0, -5), JSON.stringify({ at: 1 }));
    counts.looks++;
    say('look', shown.uid, shown.place, 'is at', to);
    if (!exists(shown.place) && !page.renewed && !page.copied && !noid && !shown.lost.has(shown.uid) && to !== undefined && to + '.html' !== page.place) fail(`the open page ${shown.uid} ${shown.place} is said to be at ${to}, but is at ${page.place}`, shown.uid);
  }
  if (!l) return;
  const t = things.get(l.to), { to, says } = await asked('follow', shown.place.slice(0, -5), l.raw), first = target(shown.place, l.raw);
  const lands = to === null ? null : to === undefined ? first : path.relative(root, isWhole(to) ? fileURLToPath(to) : at(decodeURIComponent(to))).split(path.sep).join('/') || '.';
  counts.clicks++;
  say('click', l.k, 'on', shown.uid, 'from', shown.place, l.raw, 'lands at', lands);
  // Certain as long as the program saw it there, and has not lost it since.
  const sure = l.seen && t?.place && page.links.some((it) => it.k === l.k) && !ousted(t) && !t.renewed && !t.copied && !t.loose && !shown.lost.has(l.to) && !noid && !(!windows && (isOut(t.place) || isOut(first)));
  if (lands === null) {
    if (exists(first)) fail(`${first} is there, but the click says: ${says}`);
    if (sure) fail(`link ${l.k} on the open page ${shown.uid} says: ${says}, but ${t.uid} is at ${t.place}`, t.uid, shown.uid);
    return;
  }
  const kin = t ? alive().filter((it) => it.family === t.family).map((it) => it.place) : [];
  if (exists(first) ? lands !== first : lands !== t?.place && !kin.includes(lands) && sure) fail(`link ${l.k} on the open page ${shown.uid} lands at ${lands}; ${first} ${exists(first) ? 'is there' : `means ${t?.uid} at ${t?.place}`}`, t?.uid, shown.uid);
  if (!exists(lands) && !isOut(lands)) fail(`link ${l.k} lands at ${lands}, where nothing is`, t?.uid);
}
const open = () => {
  for (const page of alive('page')) if (chance(0.15)) screen.push({ uid: page.uid, place: page.place, lost: new Set(), links: page.links.map((one) => ({ ...one, seen: things.get(one.to)?.place === one.at })) });
  screen = screen.slice(-25);
};
/** What was lost sight of since a page was opened, or has another in its place, cannot be told from there any more. */
function forget() {
  for (const shown of screen) {
    for (const it of things.values()) if (!it.place || it.loose || !windows && isOut(it.place) || it.renewed && (it.kind !== 'page' || it.wholly || unsure(it) || it.overKin)) shown.lost.add(it.uid);
    if ((whoIs(shown.place)?.uid ?? shown.uid) !== shown.uid || (knows.get(shown.place) ?? shown.uid) !== shown.uid) shown.lost.add(shown.uid);
    for (const l of shown.links) {
      const first = target(shown.place, l.raw), here = whoIs(first);
      if (here && here.uid !== l.to || knows.get(first) !== undefined && knows.get(first) !== l.to || (perhaps.get(first) ?? []).some((id) => id !== l.to)) l.seen = false;
    }
  }
}
/** What the program knows of the places in WATCH, after all that is done. */
function watch() {
  if (!process.env.WATCH) return;
  const watched = process.env.WATCH.split(',');
  let all = {};
  try { all = JSON.parse(fs.readFileSync(at('.program/places.json'), 'utf8')); } catch { /* Nothing yet. */ }
  for (const [place, it] of Object.entries(all)) if (watched.includes(place) || watched.includes(it.to)) say('   ', place, JSON.stringify({ to: it.to, from: it.from, old: it.old, links: it.links, gone: it.gone, since: it.since, text: it.text?.slice(0, 5), id: it.id?.slice(-6), at: it.at?.slice(-8) }));
}

await serve(root);
const { port } = JSON.parse(fs.readFileSync(at('.program/server.json'), 'utf8'));
for (let i = 0; i < 6; i++) make('page');
make('file');
make('file');
make('folder');
note();
for (; round < rounds; round++) {
  say('--- round', round);
  for (let many = 1 + below(5); many > 0; many--) {
    ops[pick(OFTEN)]();
    note();
    if (chance(0.08)) { await halfway(); watch(); }
    if (chance(0.12)) { await click(); watch(); }
  }
  if (chance(0.3)) await halfway();
  forget();
  const said = check(root, { told: true });
  watch();
  verify(said);
  const before = states(), again = check(root, { told: true });
  if (again && again !== said) fail('said for nothing: ' + again);
  if (states() !== before) fail('written again for nothing');
  learn();
  forget();
  open();
  if (chance(0.3)) await click();
}
console.log(JSON.stringify({ seed: first, rounds, ...counts, wrong: 0 }));
fs.rmSync(top, { recursive: true, force: true });
process.exit();
