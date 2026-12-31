// Who has changed what. Once nobody has written anything for ten seconds, the program in the background commits it to the git of the folder, under the name of the person or of the agent whose it is; and an agent that has to do with the
// pages again is told what the others have changed since.
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { attempt, PROGRAM, quietly, replace, t } from './base.mjs';
import { FILES, isPage, read, touchedAt, withoutBar } from './pages.mjs';
import { changed, plain } from './changes.mjs';
import { recall } from './links.mjs';
import { check } from './check.mjs';
import { begin, contents, HALF, leftOut, locked, NAME, run } from './history.mjs';

const QUIET = 10_000, MINUTE = 60_000, MOST = 5, folders = new Map();
/** What is known of a folder as long as the program runs: `by` whom each page was written that is not kept yet, and `since` when there are any; until when it was `told` of each who has written it; the last commit made here, `top`; since when somebody is at it by hand, `busy`; and whether it `failed` the last time. */
const of = (root) => folders.get(root) ?? folders.set(root, { by: new Map(), told: new Map() }).get(root);

/** The person has written these [pages], or the agent [who] in the conversation [id]; each comes with the time of that. */
export function wrote(root, pages, id = '', who = t('User', '用户')) {
  // An agent comes upon what others have written, too: it was whoever has told of it first.
  const its = of(root), own = pages.filter(([place, time]) => !(id && time <= its.told.get(place)));
  if (!own.length) return;
  for (const [place, time] of own) {
    its.told.set(place, time);
    its.by.set(place, new Map(its.by.get(place)).set(id, who));
  }
  its.since ??= Date.now();
  clearTimeout(its.timer);
  its.timer = setTimeout(() => keep(root), Math.min(QUIET, its.since + MINUTE - Date.now())).unref();
}
/** Looks every minute whether there is something that nobody has told of. Where files are slow, as those of Windows are in WSL, that takes a hundredth of the time at most. */
export function watch(root) {
  let next = 0;
  setInterval(async () => { const from = Date.now(); if (from < next || of(root).since) return; await keep(root); next = from + 100 * (Date.now() - from); }, MINUTE).unref();
}
/** What there is to say of this when there was a [problem], if any. */
const trouble = (root, problem) => attempt(root, 'history', t('keep the history of the pages', '存页面的修改历史'), () => { if (problem) throw problem; });
/** Makes the first commit, unless there is one, and says why it could not. */
export const first = (root) => begin(root).then(() => trouble(root), (problem) => trouble(root, problem));
/** Commits what was written: one at a time, and nobody waits for it. */
export function keep(root) {
  const its = of(root);
  return its.turn = Promise.resolve(its.turn).then(() => commitAll(root, its)).then(() => null, (problem) => problem).then((problem) => {
    // Once may be chance: somebody else was at it in the same moment.
    const says = !problem || its.failed ? trouble(root, problem) : '';
    its.failed = !!problem;
    if (says) tell(root, { says });
  });
}

const named = (place) => place.replace(/\.html$/, ''), pause = () => new Promise(setImmediate);
/** What a commit is called: what is said in [names] of each place. */
function title(names) {
  const all = [...names.values()], pages = [...names.keys()].every(isPage);
  return all.slice(0, MOST).join(t(', ', '、')) + (all.length > MOST ? t(` and more, ${all.length} in all`, ` 等 ${all.length} ${pages ? '页' : '个文件'}`) : '');
}
/** Makes one commit for each who has written something. What the program itself has changed, where links lead to, say, goes along with the last one and is not named. */
async function commitAll(root, its) {
  const time = Date.now(), { by } = its, later = () => { for (const [place, who] of by) its.by.set(place, new Map([...who, ...its.by.get(place) ?? []])); };
  its.by = new Map();
  its.since = undefined;
  try {
    if (!existsSync(join(root, '.git'))) return await begin(root);
    const rows = (await run(root, ['--no-optional-locks', 'status', '--porcelain=v2', '--branch', '--no-ahead-behind', '-z', '-uall', '--no-renames'])).toString().split('\0');
    if (rows.includes('# branch.oid (initial)')) return await begin(root);
    // Whoever commits something by hand is let finish it first, but not for ever: what is staged stays so, and all else goes on.
    const busy = locked(root) || rows.some((it) => /^(1 [^.]|u )|^# branch\.head \(detached\)/.test(it)) || ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD'].some((it) => existsSync(join(root, '.git', it)));
    if (busy && time - (its.busy ??= time) < HALF) return later();
    its.busy = undefined;

    // Each file that is not as it was, with the number of what git has of it. Not what has a git of its own, nor what Office puts beside a file that is open.
    const files = new Map(), nobodys = new Set();
    for (const row of rows) {
      // However many there are, a page that is written in need not wait.
      await pause();
      const [, mode, blob, place] = /^1 \.\S \S+ \d+ \d+ (\d+) (\w+) \w+ (.+)$/s.exec(row) ?? /^\?()() (.+)$/s.exec(row) ?? [];
      if (!place || mode === '160000' || /\/$|(^|\/)~\$/.test(place) || leftOut(root, place)) continue;
      files.set(place, /[^0]/.test(blob) && blob);
      // Where nobody knows who has written it, it waits for a minute: the hook of an agent may be just about to say so.
      if (!by.has(place) && Math.abs(time - touchedAt(join(root, place))) > MINUTE) nobodys.add(place);
    }
    // Nor has anybody checked what nobody has told of.
    if ([...nobodys].some(isPage)) check(root, { quiet: true });
    const pages = [...files.keys()].filter(isPage), old = pages.filter((it) => files.get(it)), gone = pages.filter((it) => !existsSync(join(root, it)));
    const said = old.length ? contents(await run(root, ['cat-file', '--batch'], old.map((it) => files.get(it) + '\n').join(''))) : [], had = new Map(old.map((place, at) => [place, said[at]]));
    // Where a page is that is gone from its place, as a check has found, and which one that was.
    const places = gone.length ? recall(root) : null, from = new Map(gone.map((place) => [places?.get(place)?.to, place]).filter(([to]) => files.get(to) === false)), moved = new Set(from.values());

    const all = new Map(), beside = new Map(), rest = [];
    /** Has the first of these [paths] go into the commit of those who have written it, and with it where it was before. What has become of it is [how], and its words have changed in these [spots]. */
    const put = (paths, how = '', spots = []) => {
      const [place, before] = paths, who = new Map(paths.flatMap((it) => [...by.get(it) ?? []])), name = named(place);
      if (!who.size) { if (!nobodys.has(place)) return; who.set('?', t('Others', '其他')); }
      const key = [...who.keys()].sort().join(' ');
      if (!all.has(key)) all.set(key, { key, ids: [...who.keys()], who: [...new Set(who.values())].join(t(', ', '、')), files: [], names: new Map(), pages: [] });
      const it = all.get(key);
      it.files.push(...paths);
      it.gone ||= how === 'gone';
      it.names.set(place, how === 'gone' ? t('deleted ', '删掉 ') + name : before ? `${named(before)} → ${name}` : name);
      if (!isPage(place)) return;
      it.pages.push({ page: name, how, from: before && named(before), spots: spots.slice(0, MOST).map((pair) => brief(pair, 200)), many: spots.length });
      for (const folder of [posix.dirname(place), name + FILES]) if (key !== '?' || !beside.has(folder)) beside.set(folder, it);
    };
    for (const place of pages) {
      await pause();
      if (moved.has(place)) continue;
      const before = from.get(place), kept = had.get(before ?? place), was = kept && withoutBar(kept), is = quietly(() => read(join(root, place))), spots = kept && is !== undefined ? changed(was, is) : [];
      if (is === undefined) put([place], 'gone');
      else if (before) put([place, before], 'moved', spots);
      else if (!kept) put([place], 'new');
      // Where links lead to is changed by the program, unless somebody says that it was they; the numbers always are.
      else if (spots.length || by.has(place) && plain(was) !== plain(is)) put([place], '', spots);
      else rest.push(place);
    }
    /** Whose page lies beside [file], or in a folder around it. */
    const near = (file) => { for (let at = posix.dirname(file); ; at = posix.dirname(at)) if (beside.has(at) && (at !== '.' || !file.includes('/'))) return beside.get(at); else if (at === '.') return; };
    for (const file of files.keys()) if (!isPage(file)) {
      await pause();
      const it = near(file), lost = !existsSync(join(root, file));
      if (/(^|\/)\./.test(file)) rest.push(file);
      else if (it) { it.files.push(file); it.gone ||= lost; } else put([file], lost ? 'gone' : '');
    }

    const left = [...all.values()].sort((one, other) => (other.key === its.top?.key) - (one.key === its.top?.key)), these = ['--pathspec-from-file=-', '--pathspec-file-nul'];
    for (const { key, ids, who, files, gone, names, pages } of left) {
      const { top } = its, own = new Set(files), paths = [...files, ...key === left.at(-1).key ? rest : []].join('\0');
      await run(root, ['--literal-pathspecs', 'add', ...these], paths);
      // The last entry goes on for half an hour, unless what is deleted now is found in it, or it may be on its way to another computer. Whether it is still the last one is asked at the last moment.
      const goesOn = top?.key === key && time - top.begun < HALF && !gone && !(await run(root, ['remote'])).length && (await run(root, ['rev-parse', 'HEAD'])).toString().startsWith(top.commit);
      if (goesOn) for (const [place, name] of top.names) if (!own.has(place)) names.set(place, name);
      const said = await run(root, [...NAME, '--literal-pathspecs', 'commit', '--only', ...these, ...goesOn ? ['--amend', '--allow-empty'] : [], `--author=${who} <packup@localhost>`, '-m', title(names)], paths);
      its.top = { commit: /^\[.*? ([\da-f]+)\] /.exec(said)[1], key, begun: goesOn ? top.begun : time, names };
      if (pages.length) tell(root, { ids, who, pages: pages.slice(-20), more: Math.max(0, pages.length - 20) });
    }
  } catch (problem) { later(); throw problem; }
}

// ---- what the others have changed ----

const noteIn = (root) => join(root, PROGRAM, 'news.json'), heard = (root) => quietly(() => JSON.parse(readFileSync(noteIn(root), 'utf8')), []);
/** Has the agents be told of it. */
const tell = (root, it) => quietly(() => replace(noteIn(root), JSON.stringify([...heard(root), { at: Date.now(), ...it }].slice(-100))));
/** Two texts, each in no more than [most] signs, from where they differ on when they are longer. */
function brief([was, is], most) {
  let from = 0;
  while (from < was.length && was[from] === is[from]) from++;
  from = Math.max(was.length, is.length) > most && from > 20 ? from - 10 : 0;
  return [was, is].map((it) => (from ? '…' : '') + it.slice(from, from + most) + (it.length > from + most ? '…' : ''));
}
/** What the conversation [id] is told of what the others have changed [since] then, the person before all. Not what that one has changed on the pages [back], for there it is told that this is gone. */
export function news(root, id, since, back) {
  const fresh = heard(root).filter((it) => it.at > since && !it.ids?.every((one) => one === id)), all = [];
  let more = 0;
  for (const { ids, who, pages = [], more: others = 0 } of fresh) {
    more += others;
    for (const { page, how, from, spots, many } of pages) {
      const person = !ids.join('');
      if (person && back.includes(page + '.html')) continue;
      more += many - spots.length;
      if (how) all.push({ person, who, page, how, from });
      for (const [was, is] of spots) {
        // Where something was changed several times, only from what to what.
        const had = all.find((it) => it.who === who && it.page === page && it.is && it.is === was);
        if (had) had.is = is; else all.push({ person, who, page, was, is });
      }
    }
  }
  const said = all.filter((it) => it.how || it.was !== it.is).sort((one, other) => one.person - other.person);
  more += Math.max(0, said.length - MOST);
  return [...fresh.flatMap((it) => it.says ?? []), ...said.slice(-MOST).map(({ who, page, how, from, ...pair }) => {
    if (how === 'new') return t(`${who} wrote a new page, ${page}`, `${who} 新写了 ${page}`);
    if (how === 'gone') return t(`${who} deleted ${page}`, `${who} 删掉了 ${page}`);
    if (how) return t(`${who} moved ${from} to ${page}`, `${who} 把 ${from} 移到了 ${page}`);
    const [was, is] = brief([pair.was, pair.is], 80);
    return !was ? t(`${who} added to ${page}: “${is}”`, `${who} 在 ${page} 加了“${is}”`) : !is ? t(`${who} took out of ${page}: “${was}”`, `${who} 在 ${page} 删了“${was}”`) : t(`${who} changed ${page}: “${was}” → “${is}”`, `${who} 改了 ${page}：“${was}”→“${is}”`);
  }), more ? t(`${more} more: git log -p`, `还有 ${more} 处，用 git log -p 看`) : ''].filter(Boolean).join('\n');
}
