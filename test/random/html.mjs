// The same HTML read by src/html.mjs and by a real browser: tags and texts put together at random, and pages as people write them, with every end tag left out that may be.
//   node test/random/html.mjs [seed] [pages]
import { attribute, attributes, decode, parse, TAGS } from '../../src/html.mjs';
import NAMES from '../../src/names.mjs';
import { launch } from '../editor.mjs';
import { randomOf } from './random.mjs';

const [seed = Date.now() % 1e6, rounds = 4000] = process.argv.slice(2).map(Number), { below, chance, pick } = randomOf(seed);
const many = (most, make) => Array.from({ length: below(most + 1) }, make).join('');

// ---- one tag, and what it is when one of its attributes is another ----

const BITS = [' ', ' ', ' ', '\n', '\t', '/', '=', '="', '"', "'", "='", 'a', 'b', 'href', 'HREF', 'checked', 'x', 'y.html', '<', '>', '&amp;', '&copy', '&copy=', '&rarr;', '&#39;', '&quot;', '中文', 'a="1"', "b='2'", 'href=旧.html', ' title="href=1"'];
const tags = [];
while (tags.length < rounds * 5) {
  const [found] = ('<p' + many(8, () => pick(BITS)) + pick(['>', ' >', '/>', ' />', '">', "'>"])).matchAll(TAGS);
  // Nobody writes a name or a value like these, and a browser has rules of its own for them.
  if (found?.index !== 0 || /[\s/"'=]=|=\s*>/.test(found[0])) continue;
  const [tag] = found, name = pick(['href', 'checked', 'a', 'b', 'data-notebook']), value = pick([null, null, true, '', '新 "页" <1>&copy=2.html', "it's"]);
  tags.push({ tag, name, value, own: attributes(tag), made: attribute(tag, name, value) });
}

// ---- signs written as names and numbers ----

const names = NAMES.split(' ').map((it) => it.slice(0, it.indexOf(':')).replace('*', ''));
const texts = [...names.flatMap((name) => [`&${name};`, `&${name}`, `&${name}x;`, `&${name}=1`, `&${name} `, `&${name}1`]), ...Array.from({ length: 700 }, (_, code) => `&#${code};`), '&#xD800;', '&#1114112;', '&#99999999999999;', '&#;', '&#x;', '&;', '& ', '&&amp;', '&amp;amp;', '&#x41g', '&#65a',
  ...Array.from({ length: rounds * 3 }, () => many(4, () => pick([() => '&' + pick(names), () => pick(names) + ';', () => '&#' + below(300), () => pick(['&', ';', '#', 'x', '=', ' ', '中'])])()))].map((text) => ({ text, words: decode(text), value: decode(text, true) }));

// ---- whole pages ----

/** `<name>` with what is [inside], and mostly with its end, which HTML lets one leave out when [free]. */
const put = (name, inside, free = false) => `<${chance(0.1) ? name.toUpperCase() : name}${pick(['', '', '', ' class="a > b"', " title='it is \"so\"'", ' id=x', ' hidden'])}>${inside}${free && chance(0.4) ? '' : `</${name}>`}${pick(['', '\n', '\n  '])}`;
const words = () => many(3, () => pick(['买菜 ', 'a &lt; b ', '<b>粗<i>斜</i></b>', '<a href="x.html?a=1&amp;b=2">链接</a>', '<br>', '<img src="a.png" alt=">">', '<!-- <p>不算</p> -->', '<input type=checkbox checked>', '<svg width="9"><rect width="9"/><g><circle r="2"/></g></svg>', '3 > 2 ', '<span>字</span>'])) || '字';
const cells = (deep) => many(3, () => put(pick(['td', 'td', 'th']), chance(0.2) ? block(deep + 1) : words(), true)), lines = (deep) => many(3, () => put('tr', cells(deep), true));
const block = (deep = 0) => deep > 3 ? put('p', words(), true) : pick([
  () => put('p', words(), true), () => put('p', words(), true), () => put(pick(['h1', 'h2']), words()), () => put('div', chance(0.5) ? words() : blocks(deep + 1)),
  () => put(pick(['ul', 'ol']), many(4, () => put('li', words() + (chance(0.3) ? block(deep + 1) : ''), true))),
  () => put('dl', many(4, () => put(pick(['dt', 'dd']), words(), true))),
  () => put('table', (chance(0.2) ? put('caption', words()) : '') + (chance(0.4) ? put('thead', lines(deep), true) + put('tbody', lines(deep), true) : lines(deep))),
  () => put('select', many(3, () => put('option', pick(['一', '二 &amp; 三']), true)) + (chance(0.3) ? put('optgroup', many(2, () => put('option', '四', true)), true) : '')),
  () => put('textarea', '<b>不是标签</b> &amp;'), () => put('style', 'p > b { content: "</b>" }'), () => put('script', 'if (1 < 2) document.title = "<p>";'), () => put('pre', '\n  a\n<b>b</b>\n'), () => '<hr>',
  () => put('details', put('summary', words()) + block(deep + 1)), () => put('section', blocks(deep + 1)), () => put('template', block(deep + 1)), () => put('template', chance(0.5) ? lines(deep) : cells(deep)),
])();
const blocks = (deep = 0) => block(deep) + many(3, () => block(deep));
/** Each element with those around it, and its attributes. The body that a table gets by itself is nobody's. */
const told = (it, way = '') => it.inside.filter((one) => typeof one !== 'string').flatMap((one) => one.name === 'tbody' && !one.tag ? told(one, way) : [[`${way}>${one.name}`, Object.entries(one.attributes).sort(), one.name === 'tbody'], ...told(one, `${way}>${one.name}`)]);
const pages = Array.from({ length: rounds }, () => blocks()).map((source) => ({ source, tree: told(parse(source).root).filter(([, , body]) => !body).map(([way, all]) => [way.replaceAll('>tbody', ''), all]) }));

// ---- what a browser says ----

const browser = await launch(), page = await browser.newPage();
const wrong = await page.evaluate(({ tags, texts, pages }) => {
  const read = (html) => new DOMParser().parseFromString('<!doctype html><body>' + html, 'text/html'), all = (el) => [...el.attributes].map((it) => [it.name, it.value]).sort(), same = (one, other) => JSON.stringify(one) === JSON.stringify(other);
  const wrong = [], is = (what, said, got, want) => { if (!same(got, want)) wrong.push({ what, said, got, want }); };
  let refused = 0;
  for (const { tag, name, value, own, made } of tags) {
    const { firstElementChild: was, textContent: rest } = read(tag + 'END').body;
    is('where a tag ends', tag, rest, 'END');
    is('its attributes', tag, Object.entries(own).sort(), all(was));
    const want = [...all(was).filter(([it]) => it !== name), ...value === null ? [] : [[name, value === true ? '' : value]]].sort(), now = read(made + 'END').body;
    if (made === tag && !same(want, all(was))) refused++; else is(`with ${name} ${value}`, tag, [made, all(now.firstElementChild), now.textContent], [made, want, 'END']);
  }
  is('few tags stay as they are because they can be read in two ways', `${refused} of ${tags.length}`, refused < tags.length / 50, true);
  for (const { text, words, value } of texts) {
    is('words', text, words, read('<p>.' + text).querySelector('p').textContent.slice(1));
    is('a value', text, value, read(`<p title="${text}">`).querySelector('p').title);
  }
  const told = (it, way = '') => [...(it.content ?? it).children].flatMap((one) => one.localName === 'tbody' ? told(one, way) : [[`${way}>${one.localName}`, all(one)], ...told(one, `${way}>${one.localName}`)]);
  for (const { source, tree } of pages) { const want = told(read(source).body), at = tree.findIndex((it, at) => !same(it, want[at])); is('a page', source, at < 0 && tree.length === want.length ? 0 : [tree.length, at, tree[at]], at < 0 && tree.length === want.length ? 0 : [want.length, at, want[at]]); }
  return wrong;
}, { tags, texts, pages });
await browser.close();
for (const it of wrong.slice(0, 5)) console.log(it);
console.log(JSON.stringify({ seed, tags: tags.length, texts: texts.length, pages: pages.length, wrong: wrong.length }));
process.exitCode = wrong.length ? 1 : 0;
