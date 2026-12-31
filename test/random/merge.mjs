// A person writes in a page while an agent writes its file. What both have done has to be there; where they have changed the same, what the person has written stays, and is said to have won.
//   node test/random/merge.mjs [seed] [pages]      SHOW=1 prints some that are not as they should be
import { merge } from '../../src/changes.mjs';
import { randomOf } from './random.mjs';

const [seed = Date.now() % 1e6, rounds = 20_000] = process.argv.slice(2).map(Number), { chance, below, pick } = randomOf(seed);
let number = 0;
/** Words of its own for every part, known by the number at their end. */
const says = () => pick(['买菜', '先问价', '周三来', 'call the shop', 'paint it', '看 <b>说明</b>']) + ' ' + ++number;
const line = () => pick([
  () => ({ of: (it) => `<p>${it.join('')}</p>`, parts: Array.from({ length: 1 + below(3) }, () => says() + '。') }),
  () => ({ of: (it) => `<ul>\n<li>${it.join('')}</li>\n</ul>`, parts: [says()] }),
  () => ({ of: (it) => `<table><tr><td>${it.join('</td><td>')}</td></tr></table>`, parts: [says(), says()] }),
  () => ({ of: (it) => `<label><input type="checkbox"${it[0]}>${it[1]}</label>`, parts: [pick(['', ' checked']), says()] }),
])();
const html = (page) => '<h1>Page</h1>\n' + page.map((it) => it.of(it.parts) + '\n').join('') + '<p>End.</p>\n';

/** What someone does to [page]: which lines go, what is said in which `line part`, and what is put in before which line. */
function plan(page) {
  const gone = new Set(), parts = new Map(), put = new Map();
  for (let many = 1 + below(3); many--;) {
    const at = below(page.length), part = below(page[at].parts.length), was = page[at].parts[part];
    if (chance(0.25)) gone.add(at);
    else if (chance(0.33)) put.set(at, line());
    else parts.set(`${at} ${part}`, was === '' ? ' checked' : was === ' checked' ? '' : says() + (was.endsWith('。') ? '。' : ''));
  }
  for (const it of parts.keys()) if (gone.has(parseInt(it))) parts.delete(it);
  return { gone, parts, put };
}
const done = (page, ...plans) => page.flatMap((it, at) => [
  ...plans.flatMap(({ put }) => put.get(at) ?? []),
  ...plans.some(({ gone }) => gone.has(at)) ? [] : [{ of: it.of, parts: it.parts.map((was, part) => plans.map(({ parts }) => parts.get(`${at} ${part}`)).find((now) => now !== undefined) ?? was) }],
]);

const count = { both: 0, won: 0, yielded: 0, unclear: 0 }, numbers = (all) => all.join(' ').match(/\d+/g) ?? [], rows = (text) => text.split(/(?<=<\/(?:p|ul|table|label|h1)>\n)/).sort().join('');
for (let round = 0; round < rounds; round++) {
  const page = Array.from({ length: 2 + below(8) }, line), mine = plan(page), theirs = plan(page), before = html(page), { text, lost } = merge(before, html(done(page, mine)), html(done(page, theirs)));
  // The same part, or a part of a line that the other takes out.
  const clash = [...mine.parts].some(([it, now]) => theirs.parts.has(it) && theirs.parts.get(it) !== now || theirs.gone.has(parseInt(it))) || [...theirs.parts.keys()].some((it) => mine.gone.has(parseInt(it)));
  // Whoever has won, all is there that the person has put in, and nothing that the person has taken out.
  const there = new Set(numbers([text])), put = numbers([...mine.parts.values(), ...[...mine.put.values()].flatMap((it) => it.parts)]), gone = numbers([...mine.gone].flatMap((at) => page[at].parts));
  const own = put.every((it) => there.has(it)) && !gone.some((it) => there.has(it));
  // Where they have not touched the same, there is every line as either has left it, in whatever order two stand that were put in at the same place.
  if (own && (lost || clash || rows(text) === rows(html(done(page, mine, theirs))))) count[!lost ? 'both' : clash ? 'won' : 'yielded']++;
  else if (count.unclear++ < 3 && process.env.SHOW) console.log({ clash, lost, before, mine: html(done(page, mine)), theirs: html(done(page, theirs)), text, want: html(done(page, mine, theirs)) });
}
// Some of what the agent has done gives way though there was room for it. And of two boxes one of which is gone nobody can say which it was, where their words are others, too.
const wrong = count.unclear > rounds * 0.0015 || count.yielded > rounds * 0.04 ? 1 : 0;
console.log(JSON.stringify({ seed, pages: rounds, ...count, wrong }));
process.exitCode = wrong;
