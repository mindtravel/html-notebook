// How HTML is read: one tag and what stands in it, a page as a tree, what a person can tick or fill in. The program and the browser, where a
// page is written in (edit.js), both go by this, so neither takes a page for anything else than the other does. Nothing in here needs Node.
import NAMES from './names.mjs';

/** HTML lets these end where the next one starts, or with what is around them. */
export const ENDS = new Set('p li dt dd tr td th thead tbody tfoot colgroup option optgroup rt rp html head body'.split(' '));
export const EMPTY = new Set('area base br col embed hr img input link meta source track wbr'.split(' '));
/** Each of these is a line by itself, or holds some, and ends a paragraph it stands in. */
export const BLOCKS = new Set('address article aside blockquote center dd details dialog dir div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr li listing main menu nav ol p plaintext pre search section summary table ul xmp'.split(' '));
/** Up to these: what is in them ends nothing outside. */
export const KEEPS = new Set('td th caption button object svg math template'.split(' '));
/** What ends open ones, up to what holds them all. */
const NEXT = { li: [['li'], ['ul', 'ol', 'menu']], dt: [['dt', 'dd'], ['dl']], dd: [['dt', 'dd'], ['dl']], option: [['option'], ['select']], optgroup: [['option', 'optgroup'], ['select']] };
const PARTS = ['thead', 'tbody', 'tfoot'];
/** In these nothing is a tag. */
const RAW = 'script|style|textarea|title|iframe|xmp|noembed|noframes';
/** What stands in a tag, up to its end: only what is in quotes behind a `=` may hold a `>`. */
export const INSIDE = /(?:[^>=]|=\s*(?:"[^"]*"|'[^']*'|[^\s"'>][^\s>]*(?![^\s>])|(?=>)))*/.source, TAG = RegExp(`^<${INSIDE}>`);
/** A comment; what a script, style or the like holds, with its tags; or one tag, its slash and its name. */
export const TAGS = RegExp(`<!--.*?-->|<(${RAW})\\b${INSIDE}>.*?</\\1\\s*>|<(/?)(?=([a-z][^\\s/>]*))\\3${INSIDE}>`, 'gis');
/** An attribute with the space before it, its name and its value. */
const ATTRIBUTE = /[\s\/]*([^\s\/>][^\s=\/>]*)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>][^\s>]*))?/g;

let names;
/** What stands for [name], `rarr` say; when it is [bare], without its `;`, only for those that may be. */
function sign(name, bare) {
  names ??= new Map(NAMES.split(' ').map((it) => { const at = it.indexOf(':'); return [it.slice(0, at), it.slice(at + 1)]; }));
  return names.get(name + '*') ?? (bare ? undefined : names.get(name));
}
/** The sign with this number. Some numbers still mean what they did on an old Windows. */
const numbering = (code) => !code || code > 0x10FFFF || code >= 0xD800 && code < 0xE000 ? '\uFFFD' : code >= 0x80 && code < 0xA0 ? new TextDecoder('windows-1252').decode(Uint8Array.of(code)) : String.fromCodePoint(code);
/** [text] with every sign that is written as `&rarr;`, `&#8594;` or `&#x2192;` as itself. In the [value] of an attribute, `&copy=` is a part of an address. */
export const decode = (text, value) => !text.includes('&') ? text : text.replace(/&(?:#x([\da-f]+)|#(\d+)|([a-z][a-z\d]*))(;?)/gi, (all, hex, number, name, end, at) => {
  if (!name) return numbering(hex ? parseInt(hex, 16) : +number);
  if (end && sign(name)) return sign(name);
  // What may do without its end may have other letters right behind it.
  for (let to = name.length; to > 1; to--) {
    const it = sign(name.slice(0, to), true), next = name[to] ?? text[at + all.length] ?? '';
    if (it) return value && /[a-z\d=]/i.test(next) ? all : it + name.slice(to) + end;
  }
  return all;
});
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** [tag] taken apart as a browser does it: how it begins, its attributes, each with the space before it, and how it ends. */
function apart(tag) {
  const [start] = tag.match(/^<[^\s\/>]+/), its = [...tag.slice(start.length).matchAll(ATTRIBUTE)].map(([text, name, value]) => ({ text, name: name.toLowerCase(), value }));
  return { start, its, end: tag.slice(start.length + its.reduce((sum, it) => sum + it.text.length, 0)) };
}
export function attributes(tag) {
  const found = {};
  for (const { name, value = '' } of apart(tag).its) found[name] ??= decode(value.replace(/^(["'])(.*)\1$/s, '$2'), true);
  return found;
}
/**
 * [tag] with its attribute [name] as [value] says: none at all for `null`, only its name for `true`. All else stays as it is written, and all of it where a browser may read what else there is in another way. Whoever changes a tag
 * does it by this.
 */
export function attribute(tag, name, value) {
  const { start, its, end } = apart(tag), at = its.findIndex((it) => it.name === name), space = its[at]?.text.match(/^[\s\/]*/)[0] ?? ' ';
  if (at < 0 && value === null) return tag;
  if (start + its.map((it) => it.text).join('') + end !== tag || !/^[\s\/]*>$/.test(end) || its.some((it) => it.name[0] === '=')) return tag;
  const now = value === null ? [] : [{ text: space + name + (value === true ? '' : `="${escape(value)}"`), value: value === true ? undefined : '"' }];
  const all = [...its.slice(0, at < 0 ? its.length : at), ...now, ...at < 0 ? [] : its.slice(at + 1).filter((it) => it.name !== name), { text: end }];
  // Where the space or the quote is gone that kept two apart, there has to be one: a slash, too, would belong to the value before it.
  return all.reduce(({ made, last }, it) => ({ made: made + (/^[\s>]/.test(it.text) || /^["']/.test(last ?? '') || it.text[0] === '/' && last === undefined ? '' : ' ') + it.text, last: it.value }), { made: start }).made;
}
/** [source] with what [how] gives in the place of the tag of each of [all]; one for which it gives `null` stays. */
export function retagged(source, all, how) {
  let from = 0;
  const parts = [];
  for (const it of all) {
    const tag = how(it) ?? it.tag;
    if (tag === it.tag) continue;
    parts.push(source.slice(from, it.at), tag);
    from = it.at + it.tag.length;
  }
  return parts.join('') + source.slice(from);
}

/** [source] as a tree, about as a browser builds it: each element with its name, attributes, place and tag, and text as strings; and all texts with their places. */
export function parse(source) {
  const root = { name: '', at: 0, attributes: {}, inside: [] }, open = [root], all = [], texts = [];
  let from = 0;
  const words = (until) => { if (until <= from) return; const text = source.slice(from, until); open.at(-1).inside.push(text); texts.push({ at: from, text, in: open.at(-1) }); };
  const upTo = (names, stop) => {
    let to = open.length;
    for (let at = to - 1; at > 0 && open[at].name !== 'template' && !stop.includes(open[at].name); at--) if (names.includes(open[at].name)) to = at;
    open.length = to;
  };
  for (const match of source.matchAll(TAGS)) {
    words(match.index);
    from = match.index + match[0].length;
    const name = (match[1] ?? match[3])?.toLowerCase();
    if (!name) continue;
    if (match[2]) { const at = open.findLastIndex((it) => it.name === name); if (at > 0) open.length = at; continue; }
    const tag = match[1] ? match[0].match(TAG)[0] : match[0];
    if (BLOCKS.has(name)) upTo(['p'], [...KEEPS]);
    if (NEXT[name]) upTo(...NEXT[name]);
    const put = (element) => { open.at(-1).inside.push(element); return element; }, made = (name) => ({ name, at: match.index, tag: '', attributes: {}, inside: [], in: open.at(-1) });
    const row = name === 'tr', cell = name === 'td' || name === 'th';
    if (row || cell || PARTS.includes(name)) {
      // Outside of a table these are nothing; in one, they end all that stands in their way, and get the body and the row they lack. A template may be of nothing but some of them.
      const table = open.findLastIndex((it) => it.name === 'table' || it.name === 'template');
      if (table < 0 || open[table].name === 'template' && open[table + 1] && !['tr', 'td', 'th', ...PARTS].includes(open[table + 1].name)) continue;
      const to = open.findLastIndex((it, at) => at >= table && (at === table || (row || cell) && PARTS.includes(it.name) || cell && it.name === 'tr'));
      open.length = to + 1;
      if ((row || cell) && open.at(-1).name === 'table') open.push(put(made('tbody')));
      if (cell && PARTS.includes(open.at(-1).name)) open.push(put(made('tr')));
    }
    const element = put({ name, at: match.index, tag, attributes: attributes(tag), inside: match[1] ? [match[0].slice(tag.length).replace(/<\/[^<]*$/, '')] : [], in: open.at(-1) });
    all.push(element);
    if (match[1] || EMPTY.has(name) || tag.endsWith('/>') && open.concat(element).some((it) => it.name === 'svg' || it.name === 'math')) continue;
    // A script that is not ended yet, as when a page is written in several goes, is all that follows.
    if (RAW.split('|').includes(name)) { element.inside.push(source.slice(from)); return { root, all, texts }; }
    open.push(element);
  }
  words(source.length);
  return { root, all, texts };
}
export const within = (it, test) => { for (let up = it.in; up; up = up.in) if (test(up)) return up; };
export const below = (it) => it.inside.filter((one) => typeof one !== 'string').flatMap((one) => [one, ...below(one)]);

/** What is filled in only for the moment. All else that a person can pick, tick or fill in is kept. */
export const PASSING = ['search', 'password', 'file', 'button', 'submit', 'reset', 'image'];
export const keeps = (it) => it.name === 'input' ? !PASSING.includes(it.attributes.type?.toLowerCase()) : /^(select|textarea)$/.test(it.name);
const NUMBER = 'data-notebook';
/**
 * [source] with a number in each tag that is kept. A script may give it another place on the screen and other words around it, but the number stays with it: so what the person changes there is changed in the file, however the page is
 * written. Of two with the same number, as when a line was copied, the second gets another.
 */
export function numbered(source) {
  const all = parse(source).all.filter((it) => keeps(it) && !within(it, (up) => /^(template|noscript)$/.test(up.name))), taken = new Set();
  let last = Math.max(0, ...all.map((it) => parseInt(it.attributes[NUMBER]) || 0));
  return retagged(source, all, ({ tag, attributes: { [NUMBER]: number } }) => {
    if (number && !taken.has(number)) { taken.add(number); return null; }
    const made = attribute(tag, NUMBER, `${last + 1}`);
    if (made !== tag) last++;
    return made;
  });
}
/** [source] without these numbers, which only the program needs. */
export const unnumbered = (source) => source.includes(NUMBER) ? retagged(source, parse(source).all.filter(keeps), (it) => attribute(it.tag, NUMBER, null)) : source;
