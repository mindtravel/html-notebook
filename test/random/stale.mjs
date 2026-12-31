// A person and agents write the same page by turns. An agent writes all of it, from what it has read this moment or some time ago. Of what the person has changed, all that is gone then has to be told, and nothing else.
//   node test/random/stale.mjs [seed] [pages]      SHOW=missed, needless, untrue or nagged prints some of these
import { copyFileSync, mkdirSync, mkdtempSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomOf } from './random.mjs';

process.env.HTML_NOTEBOOK_LANG = 'en';
const [{ handle }, { check }, { numbered }, { read }] = await Promise.all(['browser', 'check', 'html', 'pages'].map((it) => import(`../../src/${it}.mjs`)));
const { SHOW } = process.env, [seed = Date.now() % 1e6, rounds = 500] = process.argv.slice(2).map(Number), { chance, below, pick } = randomOf(seed);
const home = mkdtempSync(join(tmpdir(), 'stale '));

const WORDS = '油漆 刷子 师傅 周三 下午 电话 问价 三家 地板 厨房 水管 开关 窗帘 沙发 尺寸 送货 安装 押金 合同 发票 退货 米白 深灰 防水 验收 尾款 物业 钥匙 邻居 噪音 搬家 纸箱 清单 预算 便宜 质量 保修 三年 阳台 书架 桌子 床垫 冰箱 空调 打孔 胶带 梯子 工具 清运 paint brush Tuesday phone price floor kitchen lamp sofa size order deposit invoice colour grey final keys noise boxes list budget cheap quality shelf table ladder tools'.split(' ');
let number = 100, id = 0;
const talk = () => Array.from({ length: 2 + below(5) }, () => pick(WORDS)).join(pick(['', ' ']));
/** A line. It has a number, by which it is known in what is told; on a [plain] page that is nearly all that tells one line from another. */
const line = (plain) => ({ id: ++id, number: ++number, by: '', ...pick([
  () => ({ kind: 'box', on: false, says: plain ? 'buy thing' : talk() }),
  () => ({ kind: 'p', says: plain ? 'This costs' : talk(), more: plain ? 'paid in three parts' : talk() }),
  () => ({ kind: 'li', says: plain ? pick(['call the shop', '等电话']) : talk() }),
])() });
const KINDS = {
  box: (it) => `<label><input type="checkbox"${it.on ? ' checked' : ''}> ${it.by}${it.says} ${it.number}</label>`,
  p: (it) => `<p>${it.says} ${it.number}，${it.by}${it.more}。</p>`,
  li: (it) => `<ul>\n<li>${it.by}${it.says} ${it.number}</li>\n</ul>`,
};
const html = (page) => ['<h2>Works</h2>', ...page.map((it) => KINDS[it.kind](it)), '<p>End.</p>\n'].join('\n');
const copy = (page) => page.map((it) => ({ ...it }));

const count = { written: 0, old: 0, anew: 0, lost: 0, missed: 0, needless: 0, untrue: 0, nagged: 0 }, shown = [];
const show = (kind, ...what) => { count[kind]++; if (SHOW === kind && shown.length < 8) shown.push(what); };
/** A box is known by its number and whether it is ticked, any other line by its number. */
const marks = (text) => (text?.match(/<label>.*?<\/label>|<li>.*?<\/li>/g) ?? []).map((line) => /checked/.test(line) + line.match(/\d+(?=\D*$)/)[0]);

for (let round = 0; round < rounds; round++) {
  const root = join(home, `${round}`), plain = chance(0.3);
  mkdirSync(join(root, '.program'), { recursive: true });
  // Two written at the same moment look the same, so each is some seconds later than the one before.
  let name = 'page 0', names = 0, clock = Date.now() / 1000 - 100_000;
  const file = (it = name) => join(root, it + '.html'), write = (says, to = name) => { writeFileSync(file(to), says); utimesSync(file(to), clock += 10, clock); };
  /** What an agent is told after its command; whoever only looks after the pages before that takes nothing away from it. */
  const told = () => { if (chance(0.3)) check(root); return check(root, { told: true }); };
  // Every state there was, and what the person has made of which line last.
  let page = Array.from({ length: 4 + below(12) }, () => line(plain));
  const states = [copy(page)], made = new Map();
  const make = (what, it, value) => made.set(`${what} ${it.id}`, { value, at: states.length }), by = (what, it, value) => made.get(`${what} ${it.id}`)?.value === value, of = (page, id) => page.find((it) => it.id === id);
  write(html(page));
  told();

  for (let step = 0; step < 14; step++) {
    if (chance(0.6)) {
      const was = html(page);
      for (let many = 1 + below(2); many--;) {
        const it = pick(page), what = below(100);
        if (what < 20) { const it = line(plain); page.splice(below(page.length + 1), 0, it); make('added', it, true); }
        else if (what < 32 && page.length > 3) { page.splice(page.indexOf(it), 1); make('added', it, false); }
        else if (it.kind === 'box') { it.on = !it.on; make('on', it, it.on); }
        else { it.number = ++number; make('number', it, it.number); }
      }
      if (html(page) !== was) { const { says } = await handle(root, 'save', name, JSON.stringify({ before: read(file()), text: numbered(html(page)) })); if (says) throw Error(says); }
      states.push(copy(page));
      if (chance(0.3) && told()) show('needless', 'nobody else has written it');
      continue;
    }
    // The page is put elsewhere, and what the person has changed goes along. The next one of its kind in its place, or one made of it, is not blamed for that.
    if (chance(0.1)) {
      const old = name, next = `page ${++names}`, copied = chance(0.4);
      if (copied) copyFileSync(file(), file(next)); else { renameSync(file(), file(name = next)); if (chance(0.3)) told(); }
      if (copied || chance(0.7)) write(html(pick(states)), copied ? next : old);
      const said = told();
      if (said) show('needless', { page: html(page), copied, said });
      continue;
    }
    // All of it in other words is what the person has asked for: nothing was written back.
    if (chance(0.05)) {
      const now = Array.from({ length: 4 + below(12) }, () => line(false));
      write(html(now));
      const said = told();
      count.anew++;
      if (said) show('needless', { page: html(page), written: html(now), said });
      page = now;
      states.splice(0, Infinity, copy(page));
      made.clear();
      continue;
    }
    const last = states.length - 1, from = chance(0.5) ? last : Math.max(0, last - below(6)), now = copy(states[from]);
    for (let many = below(3); many--;) if (chance(0.5)) now.splice(below(now.length + 1), 0, line(plain)); else pick(now).by += pick(['soon ', '（急）', pick(WORDS)]);
    write(html(now));
    const said = told(), story = () => ({ read: html(states[from]), page: html(page), written: html(now), said });
    count.written++;
    count.old += from < last;
    // All that the person has made of the page, and is on it still, has to be in what the agent has written.
    const lost = [
      ...page.filter((it) => !of(now, it.id) && by('added', it, true)).map((it) => ['added', it]), ...now.filter((it) => !of(page, it.id) && by('added', it, false)).map((it) => ['removed', it]),
      ...page.filter((it) => of(now, it.id)).flatMap((it) => ['number', 'on'].filter((what) => it[what] !== of(now, it.id)[what] && by(what, it, it[what])).map((what) => [what, it])),
    ];
    count.lost += lost.length;
    const missed = lost.filter(([, it]) => !said.includes(` ${it.number}`));
    for (const one of missed) show('missed', ...one, story());
    if (said && !lost.length) show('needless', story());
    // What is said the person has made has to be so on the page, whatever others have put in there since.
    const there = marks(html(page));
    for (const it of said.matchAll(/has made this “([^”]*)”, and it is|“([^”]*)”, which the user has added/g)) for (const one of marks(it[1] ?? it[2])) if (!there.includes(one)) show('untrue', one, story());
    if (missed.length) break;
    // Told, the agent puts back what the person has changed, unless the person has asked for it to be so: then all is void of this that it had not read.
    if (!lost.length) page = now;
    else if (chance(0.3)) { page = now; for (const [what, it] of made) if (it.at > from) made.delete(what); }
    if (lost.length) write(html(page));
    const again = told();
    if (again) show('nagged', again, story());
    states.push(copy(page));
  }
}
rmSync(home, { recursive: true });
for (const it of shown) console.log('-----', ...it);
// Where two agents have had old copies, and lines say nearly the same, nobody can tell every time who has read what.
const wrong = count.missed > count.lost * 0.03 || count.needless + count.untrue > count.written * 0.01 || count.nagged ? 1 : 0;
console.log(JSON.stringify({ seed, pages: rounds, ...count, wrong }));
process.exitCode = wrong;
