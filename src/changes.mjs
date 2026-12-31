// Two who write the same page: what both have made of it, where they do so at the same time; what has become of it since; and what the person has changed that is gone since an agent has written, who had read the page before that.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hash, lineOf, PROGRAM, quietly, remove, t, writeNote } from './base.mjs';
import { BLOCKS, EMPTY, ENDS, unnumbered } from './html.mjs';
import { faults } from './faults.mjs';
import { phrases, share } from './links.mjs';

/** [text] in pieces that are changed as one: tags and sentences. */
const sentences = (text) => text.match(/<[^>]*>|[^<。！？；\n]+[。！？；]?|[^]/g) ?? [];
/** Tags and words, of which each sign of Chinese is one. */
const words = (text) => text.match(/<[^>]*>|[a-z\d]+|[^]/giu) ?? [];
const silent = (piece) => /^(<(?!input|option|img)|\s*$)/i.test(piece);
/** Sentences with the tags around them: a line of a list, say, a cell, or a box to tick and what stands beside it. */
function lines(text) {
  const all = [];
  let ended = true, says;
  for (const it of sentences(text)) {
    // What closes something belongs to what it closes, and what only opens something to what is in it.
    const closes = it.startsWith('</') || it === '\n';
    if (ended && !closes || !all.length) { all.push(it); says = false; } else all.push(all.pop() + it);
    says ||= !silent(it);
    ended = says && (closes || /[。！？；]$/.test(it));
  }
  return all;
}
/** Where two rows of pieces differ: from where to where in [one], and from where to where in [other]. */
function differences(one, other) {
  // The shortest way from the one to the other (Myers): how far one gets on each diagonal with so many pieces taken out or put in, and what was the same on the way there: where in both, how many, and what was before that. After many it goes on
  // from the furthest place.
  const all = [], end = one.length + other.length;
  let best = [0, 0];
  while (best[0] + best[1] < end) {
    const far = new Map([[1, best]]), slant = best[0] - best[1];
    for (let steps = 0; steps < 256 && best[0] + best[1] < end; steps++) for (let k = -steps; k <= steps; k += 2) {
      const right = far.get(k - 1), down = far.get(k + 1), [start, , way] = k === -steps || k !== steps && right[0] < down[0] ? down : [right[0] + 1, 0, right[2]];
      let x = start, y = x - slant - k;
      while (x < one.length && y < other.length && one[x] === other[y]) { x++; y++; }
      const here = [x, y, x > start ? [start, y - x + start, x - start, way] : way];
      far.set(k, here);
      if (x <= one.length && y <= other.length && x + y > best[0] + best[1]) best = here;
    }
  }
  for (let ends = [one.length, other.length], way = best[2]; ends; way = way?.[3]) {
    const [first, second, many] = way ?? [0, 0, 0];
    if (first + many < ends[0] || second + many < ends[1]) all.unshift([first + many, ends[0], second + many, ends[1]]);
    ends = way && [first, second];
  }
  // Where what was put in, or taken out, may begin a little earlier just as well, it is a whole: from the tag that opens it to what closes it.
  for (const [at, it] of all.entries()) {
    const [row, side] = it[0] === it[1] ? [other, 2] : it[2] === it[3] ? [one, 0] : [], room = it[0] - (all[at - 1]?.[1] ?? 0);
    for (let back = 0; row && back <= room; back++) {
      const [start, end] = [it[side] - back, it[side + 1] - back];
      if (/^<(?!\/)/.test(row[start]) && /^(<\/|\n)/.test(row[end - 1])) { all[at] = it.map((place) => place - back); break; }
      if (row[start - 1] !== row[end - 1]) break;
    }
  }
  return all;
}
/** What [mine] and [theirs] have made of [before], all of these in pieces. Where both have changed the same, it is as [settle] says, which is given all three of that. */
function joined(mine, before, theirs, settle) {
  const all = [mine, theirs].flatMap((row) => differences(before, row).map((it) => ({ row, it }))).sort((one, other) => one.it[0] - other.it[0] || one.it[1] - other.it[1]), whole = [];
  let done = 0;
  while (all.length) {
    let [from, to] = all[0].it, many = 1;
    while (many < all.length && (all[many].it[0] < to || all[many].it[0] === from && all[many].it[1] === to)) to = Math.max(to, all[many++].it[1]);
    const here = all.splice(0, many), [my, their] = [mine, theirs].map((row) => {
      const of = here.filter((it) => it.row === row).map(({ it }) => it);
      return of.length ? row.slice(of[0][2] - of[0][0] + from, of.at(-1)[3] - of.at(-1)[1] + to) : undefined;
    }), tags = (row) => row.some((it) => it.includes('<'));
    // Where nothing was before and each has put in something of its own, a line of a list, say, there is room for both.
    whole.push(before.slice(done, from), !my ? their : !their || my.join('') === their.join('') ? my : from === to && tags(my) && tags(their) ? [...my, ...their] : settle(my, before.slice(from, to), their));
    done = to;
  }
  return [...whole, before.slice(done)].flat();
}
/** What [mine] and [theirs] both changed in [before], as one text; where they changed the same, [mine] stays and `lost` says so. */
export function merge(before, mine, theirs) {
  if (theirs === before || theirs === mine) return { text: mine, lost: false };
  if (mine === before) return { text: theirs, lost: false };
  let lost = false;
  const text = joined(...[mine, before, theirs].map(lines), (...three) => joined(...three.map((row) => sentences(row.join(''))), (mine) => { lost = true; return mine; })).join('');
  // Two changes that do not fit together as HTML: the person's is the one on the screen.
  return faults(text, mine).length ? { text: mine, lost: true } : { text, lost };
}

/** The words and controls of [text] one after the other, each with what comes before it: a space where it stands in another line than the last one. */
function readable(text) {
  let space = '';
  return sentences(text).flatMap((it) => {
    const name = /^<\/?([a-z]+\d?)/i.exec(it)?.[1].toLowerCase(), before = space;
    if (!silent(it)) { space = ''; return [[it, before]]; }
    if (!name || [BLOCKS, ENDS, EMPTY].some((some) => some.has(name))) space = ' ';
    return [];
  });
}
/** [text] without the numbers of its controls, also those from when this was HTML Notebook. */
export const plain = (text) => unnumbered(text).replace(/ data-notebook="\d+"/g, '');
/** What has become of a page that said [was] and says [is]: of each place what was there, and what is there now, as words and controls, or with the tags where only these are others. Where links lead to and the numbers of controls do not count: the program sees to these. */
export function changed(was, is) {
  const [one, other] = [was, is].map((it) => lines(plain(it))), flat = (text) => text.replace(/\s+/g, ' ').trim();
  return differences(one, other).map(([from, to, start, end]) => [one.slice(from, to), other.slice(start, end)].map((row) => row.join('')))
    .filter((pair) => new Set(pair.map((it) => flat(it.replace(/\b(href|src)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')))).size > 1).map((pair) => {
      const rows = pair.map(readable), [less, more] = rows.toSorted((a, b) => a.length - b.length), many = more.length - less.length;
      // Where something was only put in, or taken out, that is all there is to say.
      const at = many ? [0, many].find((at) => less.every(([it], n) => it === more[at + n][0])) : undefined, left = rows.map((row) => at === undefined ? row : row === more ? more.toSpliced(at, less.length) : []);
      return new Set(left.map((row) => row.map(([it]) => it).join(''))).size > 1 ? left.map((row) => flat(row.map(([it, space]) => space + it).join(''))) : pair.map(flat);
    });
}

// ---- what the person has changed ----

// An agent may write a page from what it had read some time ago, and nobody would see that what the person has changed since is gone. So that is kept for a week: for each time the person has changed something, with nothing written by others in
// between, what the page said then, `is`, which file it was, `id`, and how that was made step by step, the last one first: from which line on, how many, and what was there `before`. And whether an agent was `told` that this is gone.
const changesOf = (root, place) => join(root, PROGRAM, 'changes', hash(place)), changesIn = (file) => quietly(() => JSON.parse(readFileSync(file, 'utf8')), []);
/** The person has changed the page at [place]: it said [was] and says [is], and is the file [id] now. */
export function keepChange(root, place, was, is, id) {
  const file = changesOf(root, place), [old, text] = [was, is].map(unnumbered), [before, now] = [old, text].map(lines), all = changesIn(file), steps = all.at(-1)?.is === old ? all.pop().steps : [];
  let head = 0, tail = 0, note;
  while (head < before.length && before[head] === now[head]) head++;
  while (tail < Math.min(before.length, now.length) - head && before.at(-1 - tail) === now.at(-1 - tail)) tail++;
  all.push({ is: text, id, steps: [[head, now.length - head - tail, before.slice(head, before.length - tail)], ...steps].slice(0, 100) });
  while ((note = JSON.stringify(all)).length > 1024 * 1024 && all.length > 1) all.shift();
  writeNote(file, note);
}
/** Which file the page at [place] was when the person had changed it last. */
export const changedFile = (root, place) => changesIn(changesOf(root, place)).at(-1)?.id;
/** Has all this go along with the pages that were moved: each of [moves] says from where, and to where. */
export function moveChanges(root, moves) {
  const all = moves.map(([from, to]) => [to, changesIn(changesOf(root, from))]);
  for (const place of moves.flat()) forgetChanges(root, place);
  for (const [place, it] of all) if (it.length) writeNote(changesOf(root, place), JSON.stringify(it));
}
export const forgetChanges = (root, place) => remove(changesOf(root, place));
/** Says how unlike lines are to those of [other]: first by how many are not the same, then by their words, wherever these stand. They are put in, and changed, bit by bit. */
function unlike(other) {
  const more = new Map(), sums = { lines: [0, 0], words: [0, 0], tags: [0, 0] }, add = (it, by, sum) => {
    const had = more.get(it) ?? 0, has = had + by;
    more.set(it, has);
    sum[0] += Math.max(has, 0) - Math.max(had, 0);
    sum[1] += Math.max(-has, 0) - Math.max(-had, 0);
  }, count = (row, by = 1) => {
    for (const line of row) {
      add('=' + line, by, sums.lines);
      // Many a line has the same tags, but for those that say what is ticked or picked.
      for (const it of words(line)) add(it, by, silent(it) ? sums.tags : sums.words);
    }
    return Math.max(...sums.lines) * 1e8 + (sums.words[0] + sums.words[1]) * 1e4 + sums.tags[0] + sums.tags[1];
  };
  count(other, -1);
  return count;
}
/** Which of [all] these changes whoever wrote [now] had not read, not all of them or none, and what was there then, with the steps made till then: of all the page ever said, what is most like [now] is what was read. */
function unread(all, now) {
  let least = Infinity, found, newer = [];
  for (const it of all.toReversed()) {
    const count = unlike(now);
    let text = lines(it.is), differs = count(text);
    if (differs < least) { least = differs; found = newer; }
    it.steps.forEach(([at, many, before], undone) => {
      count(text.slice(at, at + many), -1);
      text = [...text.slice(0, at), ...before, ...text.slice(at + many)];
      differs = count(before);
      if (differs < least) { least = differs; found = [[it, { text, steps: it.steps.slice(undone + 1) }], ...newer]; }
    });
    newer = [[it, { text, steps: [] }], ...newer];
  }
  return new Map(found);
}
/** Whether [now] was made of what was there [before], and not of what the person has made of that, [mine]: most of it is still there, and less is other. What the person has taken out has to be there with every word: another line of a list may well be like it. */
function madeOf(before, now, mine) {
  const [was, is, should] = [before, now, mine].map((row) => words(row.join('')).filter((it) => !silent(it))), apart = (one) => differences(one, is).reduce(([gone, put], [from, to, start, end]) => [gone + to - from, put + end - start], [0, 0]);
  const [gone, put] = apart(was), other = apart(should);
  return (should.length ? gone * 2 < was.length : !gone) && gone + put < other[0] + other[1];
}
/** What the person has changed on the page at [place], and is as it was before now that it says [source]. */
export function undone(root, place, source) {
  const file = changesOf(root, place), all = changesIn(file);
  if (!all.length) return [];
  const kept = JSON.stringify(all), text = unnumbered(source), now = lines(text), since = unread(all, now), [read] = since.values();
  // A page that says something else altogether is another one: what the person has changed went with all the rest.
  if (share({ some: [...phrases(read ? read.text.join('') : all.at(-1).is)] }, phrases(text)) <= 0.3) { remove(file); return []; }
  let whole = now;
  for (const [it, read] of since) if (!it.told) whole = joined(lines(it.is), read.text, whole, (mine, before, theirs) => madeOf(before, theirs, mine) ? mine : theirs);
  const gone = differences(now, whole);
  // What has been told, and is not there now either, is meant to be so.
  const note = JSON.stringify(all.flatMap((it) => {
    const then = since.get(it);
    return !then || !it.told ? { ...it, told: !!then && gone.length > 0 } : then.steps.length ? { is: then.text.join(''), steps: then.steps } : [];
  }));
  if (note !== kept) writeNote(file, note);
  const cut = (row) => { const text = row.join('').trim(); return text.length > 500 ? text.slice(0, 500) + '…' : text; };
  return gone.map(([from, to, start, end]) => {
    const is = cut(now.slice(from, to)), should = cut(whole.slice(start, end));
    return { line: lineOf(text, now.slice(0, from).join('').length), says: !is ? t(`“${should}”, which the user has added, is gone`, `用户加的“${should}”没有了`)
      : !should ? t(`“${is}”, which the user has taken out, is back`, `用户删掉的“${is}”又有了`)
        : t(`the user has made this “${should}”, and it is “${is}” again`, `用户改成了“${should}”，又被写回了“${is}”`) };
  });
}
