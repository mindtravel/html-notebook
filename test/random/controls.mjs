// Random pages with things to tick, pick and fill in, written in whatever way HTML allows, many with a script that sorts, counts, draws or changes others. A person clicks and types.
// Then each control in the file has to be as it is on the screen, or the bar has said that it is not kept; and nothing in the file is another but the tags of what was changed.
//   node test/random/controls.mjs [seed] [pages]      Each page has a seed of its own, the next one after the other.
import * as playwright from 'playwright';
import { running } from '../running.mjs';
import { ends, randomOf } from './random.mjs';

const [first = Date.now() % 1e6, many = 60] = process.argv.slice(2).map(Number);
const WORDS = ['买菜', '写周报', 'a < b 吗', '第一项', '第二项', '看 "论文"', '付款 & 对账', '群 A', '群 B', '跑步', '整理照片', '约医生'], KINDS = ['box', 'box', 'box', 'radio', 'text', 'text', 'select', 'select', 'area', 'range', 'date', 'multi', 'color', 'hidden'];
/** What a page's own script does with the rows R: at once, or whenever something changes. */
const SCRIPTS = {
  reverse: 'R.append(...[...R.children].reverse());',
  shuffle: 'R.append(...[...R.children].sort(() => Math.random() - .5));',
  state: 'if (localStorage.turned) R.append(...[...R.children].reverse());',
  days: "for (const it of R.children) (it.querySelector('td,span,p') ?? it).append('（剩 ' + Math.ceil((Date.UTC(2027, 0, 5 + it.dataset.k * 5 % 7) - Date.now()) / 864e5) + ' 天）'); R.append(...[...R.children].sort((a, b) => a.dataset.k * 5 % 7 - b.dataset.k * 5 % 7));",
  words: "for (const it of R.children) (it.querySelector('td,span,p') ?? it).append('剩 ' + it.dataset.k * 5 % 7 + ' 天');",
  count: "const n = () => { tally.textContent = '勾了 ' + document.querySelectorAll('input:checked').length + ' 个'; }; n(); document.addEventListener('change', n);",
  drawn: "R.insertAdjacentHTML('beforeend', R.localName === 'tbody' ? '<tr><td>画的</td><td><input type=checkbox data-u=x1></td></tr>' : '<li><input type=checkbox data-u=x1> 画的</li>');",
  above: "R.insertAdjacentHTML('afterbegin', R.localName === 'tbody' ? '<tr><td>画的</td><td><input type=checkbox data-u=x1></td></tr>' : '<li><input type=checkbox data-u=x1> 画的</li>');",
  tie: "const boxes = [...document.querySelectorAll('[type=checkbox]:not([data-u=x1])')]; turn.onclick = () => { boxes.forEach((it) => { it.checked = !it.checked; }); };",
  redo: "document.addEventListener('change', () => R.append(R.firstElementChild));",
  ids: "[...R.querySelectorAll('input,select,textarea')].forEach((it, i) => { it.id = 'c' + i; });",
};

/** A page in which each control has a number of its own in `data-u`; which `scripts` run in it, and the numbers `by` which the person goes on. */
function make(seed) {
  const by = randomOf(seed), { below, chance, pick } = by, some = (most) => 1 + below(most), of = (...all) => pick(all), escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  let u = 0;
  const left = [...WORDS], mix = (all) => all.filter(Boolean).map((it) => [by.random(), it]).sort((one, other) => one[0] - other[0]).map((it) => it[1]);
  const attribute = (name, value) => value === true ? of(name, name, `${name}=""`, `${name}="${name}"`, name.toUpperCase())
    : of(`${name}="${escape(value).replaceAll('"', '&quot;')}"`, `${name}='${escape(value).replaceAll("'", '&#39;')}'`, /^[\w一-龥]+$/.test(value) ? `${name}=${value}` : `${name} = "${escape(value).replaceAll('"', '&quot;')}"`);
  const tag = (name, all, end = '') => `<${chance(0.1) ? name.toUpperCase() : name}${mix(all).map((it) => of(' ', ' ', ' ', '\n  ') + it).join('')}${end && chance(0.3) ? ' /' : ''}>`;
  const text = () => of('', '无', '3 > 2', 'say "hi"', "it's", 'a&amp;b', '两 个  空格', '<b>');
  // Three of ten: each row the same but for its words, and put into another order.
  const uniform = chance(0.3), named = !uniform && chance(0.35), alike = uniform || chance(0.4), pictures = chance(0.15);
  const control = (group, kind = pick(KINDS)) => {
    const id = `data-u=${++u}`, name = named || chance(0.15) ? attribute('name', of('n', 'm', 'k') + (chance(0.6) ? u : '')) : '', input = (type, ...more) => tag('input', [type && attribute('type', type), id, name, ...more], '/');
    if (kind === 'box') return input('checkbox', chance(0.4) && attribute('checked', true), chance(0.3) && attribute('value', text()));
    if (kind === 'text') return input(chance(0.7) && of('text', 'text', 'number', 'tel', 'url'), chance(0.6) && attribute('value', of('', '12', '7')));
    if (kind === 'range') return input('range', attribute('min', '0'), attribute('max', '20'), chance(0.7) && attribute('value', '9'));
    if (kind === 'date') return input('date', chance(0.6) && attribute('value', '2026-12-30'));
    if (kind === 'color') return input('color', chance(0.6) && attribute('value', '#aabbcc'));
    if (kind === 'hidden') return input('hidden', attribute('value', text()));
    if (kind === 'area') return `${tag('textarea', [id, name, chance(0.3) && attribute('rows', '3')])}${of('', '\n', '\n\n')}${of('', '旧的备注', 'a &lt; b\n第二行', '&amp;amp; <b>粗</b>')}</textarea>`;
    if (kind === 'radio') {
      const on = chance(0.7) ? below(3) : -1, both = chance(0.05);
      u--;
      return Array.from({ length: 2 + below(2) }, (_, at) => `<label>${tag('input', [attribute('type', 'radio'), `data-u=${++u}`, attribute('name', 'g' + group), (at === on || both) && attribute('checked', true), chance(0.7) && attribute('value', 'v' + at)], '/')}${of('关注', '要看', '不看')}${at}</label>`).join(' ');
    }
    const close = chance(0.75) ? '</option>' : '', on = chance(0.6) ? below(4) : -1;
    const options = Array.from({ length: 2 + below(3) }, (_, at) => tag('option', [at === on && attribute('selected', true), chance(0.4) && attribute('value', 'x' + at)]) + of('关注', '要看', '不看', '待定') + at + close);
    return `${tag('select', [id, name, chance(0.15) && attribute('multiple', true)])}${chance(0.2) && close ? `<optgroup label="组">${options.slice(0, 1).join('')}</optgroup>${options.slice(1).join('')}` : options.join(of('', '\n'))}</select>`;
  };
  const rows = Array.from({ length: some(7) }, (_, at) => ({ at, word: chance(0.85) && left.length ? left.splice(below(left.length), 1)[0] : pick(WORDS) })), shape = of('table', 'list', 'plain');
  // Each row may have the same: then only its words tell it from another.
  const plan = (uniform || chance(0.5)) && Array.from({ length: some(2) }, () => pick(KINDS));
  const said = (word) => pictures ? `<img src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='${20 + WORDS.indexOf(word) * 4}' height='12'><rect width='99' height='12'/></svg>">` : escape(word);
  const row = ({ at, word }) => {
    const all = (plan || Array.from({ length: some(3) }, () => undefined)).map((kind, i) => control(`${at}_${i}`, kind)).map((it) => alike ? `<label>${/checkbox/i.test(it) ? it + ' 完成' : '备注 ' + it}</label>` : it);
    if (shape === 'table') return `<tr class="row" data-k="${at}"><td>${said(word)}</td>${all.map((it) => `<td>${it}</td>`).join('')}${chance(0.5) ? '</tr>' : ''}`;
    return shape === 'list' ? `<li class="row" data-k="${at}">${all.join(' ')} <span>${said(word)}</span>${chance(0.5) ? '</li>' : ''}` : `<div class="row" data-k="${at}"><p>${said(word)}</p>${all.join('\n')}</div>`;
  };
  const body = rows.map(row).join(of('\n', '')), held = shape === 'table' ? `<table><tbody id="rows">${body}</tbody></table>` : shape === 'list' ? `<ul id="rows">${body}</ul>` : `<section id="rows">${body}</section>`;
  // Some lie right in the page, or in a row of the very same.
  const loose = () => chance(0.35) ? of(() => `${control('l' + u)}\n`, () => `<p>${control('l' + u)}</p>\n`, () => `<p>喝水 ${Array.from({ length: 5 }, () => control('w', 'box')).join('')}</p>\n`, () => `<ul>${Array.from({ length: 4 }, () => `<li>${control('w', 'box')} 一杯水</li>`).join('')}</ul>\n`)() : '';
  const before = loose(), after = loose();
  let scripts = uniform ? mix([of('reverse', 'reverse', 'days', 'state', 'shuffle'), chance(0.3) && 'count', chance(0.2) && 'redo', chance(0.2) && 'tie']) : chance(0.35) ? [] : mix(Object.keys(SCRIPTS).filter((it) => it !== 'ids' && chance(/state|shuffle|above/.test(it) ? 0.15 : 0.35)));
  // Nobody could tell which of two rows that say the same is which, once their order is another one.
  if (new Set(rows.map((it) => it.word)).size < rows.length) scripts = scripts.filter((it) => !/state|shuffle/.test(it));
  // Last of all, as the rows stand then.
  if (scripts.length && chance(0.15)) scripts.push('ids');
  const html = `${chance(0.3) ? '<!doctype html><html><head><meta charset="utf-8"><title>x</title></head><body>' : ''}<h2>${seed}</h2>\n<p id="tally">开头</p>\n${before}${held}\n${after}<button id="turn">反选</button>\n<p>末尾的字</p>${scripts.length ? `<script>{ const R = document.getElementById('rows'); ${scripts.map((it) => `{ ${SCRIPTS[it]} }`).join(' ')} }</script>` : ''}`;
  return { html, scripts, by };
}
/** Runs in a page: what is ticked, picked and filled in, by the numbers. */
const held = (root) => Object.fromEntries([...root.querySelectorAll('[data-u]')].map((el) => [el.dataset.u, /^(checkbox|radio)$/.test(el.type) ? el.checked : el.options ? [...el.options].map((it) => it.selected).join() : el.value]));

/** One thing that a person does. What it was. */
async function act(page, scripts, { random, below, pick, chance }) {
  const all = page.locator('[data-u]:visible'), many = await all.count();
  if (!many) return '';
  if (scripts.includes('tie') && chance(0.2)) { await page.click('#turn'); return 'turn'; }
  const el = all.nth(below(many)), { u, type, multiple } = await el.evaluate((it) => ({ u: it.dataset.u, type: it.localName === 'input' ? it.type : it.localName, multiple: it.multiple })), options = el.locator('option');
  if (/checkbox|radio/.test(type)) await el.click();
  else if (type === 'select' && multiple) await options.nth(below(await options.count())).click(chance(0.5) ? { modifiers: ['Control'] } : {});
  else if (/select|range/.test(type)) { await el.focus(); for (let times = 1 + below(3); times--;) await page.keyboard.press(pick(['ArrowDown', 'ArrowUp'])); }
  else if (type === 'date') { await el.focus(); await page.keyboard.type('0102'); }
  else if (type !== 'color') {
    await el.click();
    await page.keyboard.press(pick(['End', 'Home', 'Control+a']));
    await page.keyboard.type(type === 'number' ? '42' : pick(['加的', '"&<', "'x'>", '', '=3']));
    if (type === 'textarea' && chance(0.5)) { await page.keyboard.press('Enter'); await page.keyboard.type('又一行 </b>'); }
  }
  if (random() < 0.3) await page.waitForTimeout(pick([20, 120, 620]));
  return `${u} ${type}`;
}
/** [source] without the tags of what a person can change, and these by their numbers, each without what it says of that. */
const around = (source) => source.replace(/<textarea\b(?:"[^"]*"|'[^']*'|[^'">])*>[^]*?<\/textarea>/gi, '¤').replace(/<(input|option)\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi, '¤');
const tags = (source) => new Map([...source.matchAll(/<(input|textarea)\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)].map(([tag]) => [tag.match(/data-u=(\w+)/)[1], tag]));
const bare = (tag) => tag.replace(/\schecked(?==|[\s>/])(=("[^"]*"|'[^']*'|[^\s>]+))?/gi, '').replace(/\s+/g, ' ').replace(/ (?=\/?>)/g, '').replace(/["']/g, '').replace(/ value=[^\s>]*?(?=\/?>|\s)/, '');

const seeds = Array.from({ length: many }, (_, at) => first + at), it = await running(Object.fromEntries(seeds.map((seed) => ['页/' + seed, make(seed).html])), { HTML_NOTEBOOK_LANG: 'en' });
const browser = await playwright.chromium.launch({ executablePath: process.env.CHROME }), reader = await browser.newPage(), errors = [];
const inFile = (source) => reader.evaluate(([source, held]) => eval(held)(new DOMParser().parseFromString(source, 'text/html')), [source, `(${held})`]);
let done = 0, written = 0, told = 0;
const wrong = [];
for (const seed of seeds) {
  if (Date.now() > ends) break;
  done++;
  const { scripts, by } = make(seed), name = '页/' + seed, was = await it.says(name), log = [], context = await browser.newContext({ viewport: { width: 900, height: 1400 } }), page = await context.newPage(), day = Date.UTC(2027, 0, 4, 12);
  page.on('pageerror', (error) => errors.push(error.message));
  // It is opened on one day and used on the next; its script has another order in mind by then.
  if (scripts.includes('days')) await page.clock.setFixedTime(day);
  await page.goto(it.address(name));
  await page.waitForTimeout(30);
  if (scripts.includes('days')) await page.clock.setFixedTime(day + 864e5);
  if (scripts.includes('state')) await page.evaluate(() => { localStorage.turned = 1; });
  await page.evaluate(() => { const bar = document.querySelector('html-notebook').shadowRoot.querySelector('output'); window.heard = []; new MutationObserver(() => window.heard.push(bar.textContent)).observe(bar, { childList: true, characterData: true, subtree: true }); });
  for (let times = 1 + by.below(6); times--;) log.push(await act(page, scripts, by));
  await page.evaluate(() => document.activeElement?.blur());
  await page.waitForTimeout(620);
  const said = await page.evaluate(() => window.heard), screen = await page.evaluate(`(${held})(document)`), now = await it.says(name), file = await inFile(now), old = await inFile(was), not = said.some((it) => it.startsWith('Not saved')), why = errors.splice(0);
  for (const [u, value] of Object.entries(file)) if (screen[u] !== value && !(not && value === old[u])) why.push(`${u} is ${JSON.stringify(value)} in the file, ${JSON.stringify(screen[u])} on the screen, and was ${JSON.stringify(old[u])}`);
  if (around(now) !== around(was)) why.push('something else is changed');
  const [before, after] = [was, now].map(tags);
  for (const [u, tag] of before) if (file[u] === old[u] && bare(tag) !== bare(after.get(u))) why.push(`the tag of ${u} is changed for nothing: ${tag} → ${after.get(u)}`);
  written += now !== was;
  told += not;
  if (why.length) wrong.push({ seed, why: why.join('\n  '), scripts: scripts.join(), did: log.join(' | '), said: said.join(' / '), was, now });
  await context.close();
}
await browser.close();
await it.close();
for (const it of wrong.slice(0, 5)) console.log('\n' + Object.entries(it).map(([name, value]) => `${name}: ${String(value).slice(0, 2000)}`).join('\n'));
console.log(JSON.stringify({ seed: first, pages: done, written, told, wrong: wrong.map((it) => it.seed) }));
process.exitCode = wrong.length ? 1 : 0;
