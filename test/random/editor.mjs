// Random keys and clicks in random pages. After each it is seen whether it has done anything but what it may; at the end whether the file says what is on the screen, and whether all of it can be undone to the last letter.
// Every fourth page is for bold and italic alone: wherever the cursor has come to, what is typed after Ctrl+B is the other way round.
//   node test/random/editor.mjs [seed] [pages] [keys]      Each page has a seed of its own, the next one after the other. TRACE=1 shows every step.
import { anew, launch, seen, settled, tab } from '../editor.mjs';
import { ends, randomOf } from './random.mjs';

const [first = Date.now() % 1e6, many = 1e6, keys = 40] = process.argv.slice(2).map(Number);
const LOOKS = `<style>body{margin:16px;font:14px sans-serif}.card{border:1px solid #ccc;background:#fff8e1;padding:9px;margin:12px 0}.note{background:#eef;padding:6px}.row{display:grid;grid-template-columns:1fr 1fr;gap:10px}.flex{display:flex;gap:10px}
.tag{background:#eef;border:1px solid #99c;padding:0 4px}.chip{display:inline-block;background:#dfd;padding:2px 6px}.dot{display:inline-block;width:8px;height:8px;background:red}.tip{display:none}code{background:#eee}
h2{border-bottom:1.5px solid #ccc}table{border-collapse:collapse}td{border:1px solid #ccc;padding:4px}main{background:#fff;padding:18px;border:1px solid #ddd}</style>`;
const PICTURE = '<img width="9" height="9" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">';

/** A page in which no two letters are the same, so that each can be followed. What has a border or a colour, a box, has its number in `data-b`. */
function make(seed) {
  const { chance, below, pick } = randomOf(seed), some = (from, to) => from + below(to - from + 1);
  let next = 0x4e00, box = 0, id = 0;
  const w = (many = some(1, 4)) => Array.from({ length: many }, () => String.fromCharCode(next++)).join(''), b = () => ` data-b="${++box}"`, nl = () => chance(0.5) ? pick(['\n', '\n  ']) : '', i = () => chance(0.15) ? ` id="i${++id}"` : '';
  const inline = () => pick([
    w, w, w, () => `${w()}<b${i()}>${w()}</b>${w()}`, () => `<b>${w()}</b>`, () => `${w()}<br>${w()}`, () => `${w()}&#${next++};${w()}&nbsp;${w()}`, () => `<span class="tag">${w()}</span>${w()}`, () => `${w()} <a href="x">${w()}</a>`,
    () => `${w()}<code>${w()}</code>${w()}`, () => `<span class="chip">${w()}</span> ${w()}`, () => `${w()}<b>${w()}<code>${w()}</code></b>`, () => `\n  ${w()}\n`, () => `<span class="dot"></span> ${w()}`, () => `${w()}${PICTURE}${w()}`,
    () => `${w()}<span class="tip">${w()}</span>${w()}`, () => `<input type="checkbox"> ${w()}`, () => `${w()}<math><msup><mi>${w(1)}</mi><mn>${w(1)}</mn></msup></math>${w()}`, () => `<math><msqrt><mi>${w(1)}</mi></msqrt></math>${w()}`,
    () => `${w()}<svg width="40" height="18"><text x="2" y="13" font-size="12">${w(2)}</text></svg>${chance(0.5) ? w() : ''}`, () => `${w()}<svg width="9" height="9"><rect width="9" height="9"/></svg>`,
    () => `${w()}<!-- ${w()} --><i>${w()}</i>\n  ${w()}`, () => `${w()}\n${w()} ${w()}`,
  ])();
  const list = (deep) => {
    const tag = pick(['ul', 'ul', 'ol']), loose = chance(0.2);
    const item = () => `<li${i()}>${loose ? `${nl()}<p>${inline()}</p>${nl()}${chance(0.2) ? `<p>${inline()}</p>` : ''}` : inline()}${chance(0.08) ? `<blockquote${b()}><p>${inline()}</p></blockquote>` : ''}${chance(0.04) ? `<table${b()}><tr><td${b()}>${inline()}</td></tr></table>${w()}` : ''}${deep < 2 && chance(0.25) ? nl() + list(deep + 1) : ''}</li>${nl()}`;
    return `<${tag}>${nl()}${Array.from({ length: some(1, 3) }, item).join('')}</${tag}>`;
  };
  const table = () => `<table${b()}>${chance(0.2) ? `<caption>${inline()}</caption>` : ''}${Array.from({ length: some(1, 2) }, () => `<tr>${[0, 1].map((at) => `<td${b()}>${at && chance(0.2) ? '' : chance(0.1) ? `<p>${inline()}</p>` : inline()}</td>`).join('')}</tr>`).join(nl())}</table>`;
  const block = (deep = 0) => pick([
    () => `<figure${b()}><svg viewBox="0 0 400 50" width="400" height="50"><rect width="90" height="40" fill="#cde"></rect><text x="10" y="22">${w()}</text></svg></figure>`,
    () => `<h2${i()}>${inline()}</h2>`, () => `<h2>${inline()}</h2>`, () => `<h3>${inline()}</h3>`, () => `<p${i()}>${inline()}</p>`, () => `<p>${inline()}</p>`, () => `<p class="note"${b()}>${inline()}</p>`, () => list(0), () => list(0), table, table,
    () => `<div class="card"${b()}>${inline()}</div>`, () => `<pre${b()}>${w()}\n${w()}</pre>`, () => `<blockquote${b()}>${inline()}</blockquote>`, () => `<blockquote${b()}>${nl()}<p>${inline()}</p>${nl()}<p>${inline()}</p></blockquote>`, () => `<dl><dt>${inline()}</dt>${nl()}<dd>${inline()}</dd></dl>`,
    () => deep > 1 ? `<p>${inline()}</p>` : `<div class="card"${b()}>${nl()}${blocks(some(1, 3), deep + 1)}</div>`, () => deep > 1 ? `<h3>${inline()}</h3>` : `<section>${nl()}${blocks(some(1, 3), deep + 1)}</section>`, () => deep > 1 ? w() : `<div class="card"${b()}>${inline()}${blocks(1, deep + 1)}${chance(0.5) ? inline() : ''}</div>`,
    () => `<div class="${pick(['row', 'flex'])}">${Array.from({ length: some(2, 3) }, () => `<div class="card"${b()}>${chance(0.5) ? inline() : `<p>${inline()}</p>`}</div>`).join(nl())}</div>`, () => `<div class="flex"><p${b()}>${inline()}</p><p${b()}>${inline()}</p></div>`,
    () => `<figure${b()}>${PICTURE}<figcaption>${inline()}</figcaption></figure>`, () => `<details open${b()}><summary>${inline()}</summary><p>${inline()}</p></details>`, () => '<hr>', () => `<div>${inline()}</div>`, () => '<p><br></p>', () => '<script>1</script>', () => deep ? '' : `${w()}${chance(0.5) ? `<br>${w()}` : ''}\n`,
  ])();
  const blocks = (many, deep) => Array.from({ length: many }, () => block(deep) + nl()).join(''), all = blocks(some(3, 7), 0);
  return LOOKS + (chance(0.3) ? `<main>${all}</main>` : all);
}

/** Runs in the page: `all` letters, each with its box; how each looks; how many there are of every tag; what is picked; how it looks `here`, where the cursor is, and whether that is `sure`. */
function state() {
  const styles = new Map(), looks = {}, all = [], count = {}, picked = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const how = (el) => {
    if (styles.has(el)) return styles.get(el);
    const { fontSize, fontWeight, fontStyle, color, fontFamily } = getComputedStyle(el);
    let behind = '';
    for (let up = el; up && up !== document.body && /^inline/.test(getComputedStyle(up).display); up = up.parentElement) {
      const { textDecorationLine: line, backgroundColor: back } = getComputedStyle(up);
      behind += line.replace('none', '') + (/, 0\)$/.test(back) ? '' : back);
    }
    const it = { b: fontWeight >= 600, i: fontStyle !== 'normal', rest: [fontSize, color, fontFamily.slice(0, 12), behind].join(' ') };
    styles.set(el, it);
    return it;
  };
  const chosen = getSelection(), range = chosen.rangeCount ? chosen.getRangeAt(0) : null, around = (node) => node?.nodeType === 1 ? node : node?.parentElement, at = chosen.anchorNode, near = around(at)?.closest('[contenteditable]'), field = near?.matches('[contenteditable=true]') ? near : null;
  while (walker.nextNode()) {
    const it = walker.currentNode, { data, parentElement: el } = it;
    if (el.closest('style,script,[data-unseen]')) continue;
    const box = el.closest('[data-b]')?.dataset.b ?? '';
    for (const one of data.replace(/\s/g, '')) { all.push(one + box); looks[one] = how(el); }
    if (range && !range.collapsed && range.intersectsNode(it) && !el.closest('[contenteditable=false],[data-unseen]')) picked.push(...data.slice(it === range.startContainer ? range.startOffset : 0, it === range.endContainer ? range.endOffset : undefined).replace(/\s/g, ''));
  }
  // Lines come and go, with the small things before their words; boxes never.
  const small = '.dot,img:not(figure *),input,svg:not(figure *):not(:has(text))', lines = `p,li,br,b,i,span[style],a,code,.tag,.chip,notebook-line,h2,h3,div:not([class]),${small},svg:not(figure *):not(:has(text)) *,.tip`;
  for (const el of document.body.querySelectorAll('*')) if (!el.matches(lines)) { const name = el.localName + (el.className ? '.' + el.className : ''); count[name] = (count[name] ?? 0) + 1; }
  const odd = [...document.body.querySelectorAll('*')].find((el) => !el.dataset.at && !el.dataset.made && !el.closest('svg') && !el.matches('br,tbody,notebook-line'))
    ?? [...document.querySelectorAll('[contenteditable=true] [contenteditable=true], [data-at][style]')].find((el) => el.closest('[contenteditable=false]') === null);
  return {
    all, looks, count, picked, odd: odd?.outerHTML.slice(0, 200), things: document.body.querySelectorAll(small).length, lines: document.querySelectorAll('[contenteditable=true]').length, html: document.body.innerHTML.replaceAll('\uFEFF', ''),
    here: field && chosen.isCollapsed ? how(around(at)) : null, sure: at?.nodeType === 3 && /[^ \t\r\n\f\u00a0]/.test(at.data[chosen.anchorOffset - 1] ?? '') && !at.parentElement.closest('a'),
    field: Boolean(field) && field === document.activeElement, one: Boolean(field && field === around(chosen.focusNode).closest('[contenteditable=true]')), seen: Boolean(field?.checkVisibility() && field.getBoundingClientRect().height),
  };
}
const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', TURN = /^Control\+[bi]$/, GO = /^(Arrow|Home|End|Tab|Shift|click|double|triple|drag|jump|Control\+a)/;

/** What is done next: a key by its name, `type` or `paste` with the words, `click`, `double`, `triple` or `drag` with the places, `jump` for the cursor to go into any line. */
function next({ random, below, pick, chance }, letter) {
  const dice = random(), spot = () => `${below(790)},${42 + below(550)}`;
  if (dice < 0.27) return 'type ' + letter();
  if (dice < 0.30) return 'type  ';
  if (dice < 0.46) return 'Enter';
  if (dice < 0.60) return 'Backspace';
  if (dice < 0.65) return 'Delete';
  if (dice < 0.74) return pick(['ArrowRight', 'ArrowRight', 'ArrowLeft']);
  if (dice < 0.78) return pick(['ArrowUp', 'ArrowDown']);
  if (dice < 0.81) return pick(['Home', 'End', 'Tab', 'Shift+Tab']);
  if (dice < 0.85) return pick(['Shift+ArrowRight', 'Shift+ArrowLeft', 'Shift+Home', 'Shift+End', 'Control+a']);
  if (dice < 0.87) return pick(['Control+Backspace', 'Control+Delete']);
  if (dice < 0.91) return pick(['click ', 'click ', 'double ', 'triple ']) + spot();
  if (dice < 0.92) return `drag ${spot()} ${spot()}`;
  if (dice < 0.94) return 'jump';
  if (dice < 0.96) return chance(0.7) ? 'Control+z' : 'Control+y';
  if (dice < 0.98) return pick(['Control+b', 'Control+i']);
  const [one, other] = [letter(), letter()];
  return 'paste ' + pick([`${one}\n${other}`, `${one}\r\n\r\n${other}\n`, `${one}${other}`]);
}
async function press({ page }, frame, key, { random, below }) {
  const [what, ...more] = key.split(' '), point = (it) => it.split(',').map(Number);
  if (what === 'type') await page.keyboard.type(key.slice(5));
  else if (what === 'paste') await frame.evaluate((text) => {
    const data = new DataTransfer(), at = document.activeElement;
    if (!at.matches('[contenteditable=true]')) return;
    data.setData('text/plain', text);
    data.setData('text/html', `<h2><b>${text}</b></h2>`);
    at.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, key.slice(6));
  else if (what === 'jump') await jump(frame, random);
  else if (/^(click|double|triple)$/.test(what)) await page.mouse.click(...point(more[0]), { clickCount: { click: 1, double: 2, triple: 3 }[what] });
  else if (what === 'drag') { await page.mouse.move(...point(more[0])); await page.mouse.down(); await page.mouse.move(...point(more[1]), { steps: 3 }); await page.mouse.up(); }
  else for (let times = what.startsWith('Shift+Arrow') ? 1 + below(4) : 1; times--;) await page.keyboard.press(what);
  if (/^(Arrow(Up|Down)|click|double|triple|drag|Control\+[bi]$)/.test(what)) await settled(frame);
}
/** The cursor goes somewhere into the words of any line; whether there is one. */
const jump = (frame, random) => frame.evaluate(([line, part, off]) => {
  const all = [...document.querySelectorAll('[contenteditable=true]')].filter((it) => it.checkVisibility()), to = all[Math.floor(line * all.length)], texts = [];
  if (!to) return false;
  const walker = document.createTreeWalker(to, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) if (walker.currentNode.data.trim() && !walker.currentNode.parentElement.closest('[contenteditable=false],.tip,script,style')) texts.push(walker.currentNode);
  const text = texts[Math.floor(part * texts.length)];
  to.focus();
  getSelection().collapse(text ?? to, text ? Math.floor(off * (text.length + 1)) : 0);
  return true;
}, [random(), random(), random()]);
/** The line with the cursor, to be shown. */
const cursor = (frame) => frame.evaluate(() => {
  const { anchorNode: at, anchorOffset, isCollapsed, focusNode, focusOffset } = getSelection(), line = (at?.nodeType === 1 ? at : at?.parentElement)?.closest('[contenteditable=true]'), said = (node, off) => `${node.nodeType === 3 ? JSON.stringify(node.data) : node.localName}@${off}`;
  return at ? `${said(at, anchorOffset)}${isCollapsed ? '' : ' … ' + said(focusNode, focusOffset)} in ${(line ?? at.parentElement).outerHTML.replace(/ (data-at|data-b|contenteditable)="[^"]*"/g, '').replaceAll('\uFEFF', '^').slice(0, 400)}` : 'nowhere';
});

/** What is wrong with what [key] has made of the page: how it was `before` and is `now`; undefined when nothing is. */
function judged(key, last, before, now, first, home) {
  const [what] = key.split(' '), turns = TURN.test(what), goes = GO.test(what), backs = /^Control\+[zy]$/.test(what), cuts = /^(Control\+)?(Backspace|Delete)$/.test(what), adds = /^(Enter|paste)$/.test(what);
  const letters = (it) => it.all.map((one) => one[0]).join(''), old = letters(before), is = letters(now), alike = (one, other) => JSON.stringify(one) === JSON.stringify(other);
  if (now.odd) return `a tag nobody wrote: ${now.odd}`;
  // Every box is there as it was, and each letter in its own.
  for (const name of new Set([...Object.keys(first.count), ...Object.keys(now.count)])) {
    const [was, has] = [first.count[name] ?? 0, now.count[name] ?? 0];
    if (has > was || has < was && !/^(ul|ol)$/.test(name)) return `${was} ${name} became ${has}`;
  }
  for (const [letter, ...box] of now.all) if (home[letter] === undefined) home[letter] = box.join(''); else if (home[letter] !== box.join('')) return `${letter} went from box ${home[letter]} to ${box.join('')}`;
  if (before.field && !/^(click|drag|double|triple|Tab|Shift\+Tab|Control\+y)$/.test(what) && !(now.field && now.seen)) return now.field ? 'the cursor is in a line nobody sees' : 'the cursor is in no line';
  // Lines come and go one at a time, and small things only with them.
  if (!backs && (now.things < before.things && !(cuts && now.lines < before.lines) || now.things > before.things && !(adds && now.lines > before.lines))) return `${before.things} things became ${now.things}`;
  if (!backs && Math.abs(now.lines - before.lines) > (what === 'paste' ? 2 : 1)) return `${before.lines} lines became ${now.lines}`;
  if (before.field && now.lines !== before.lines && !adds && !cuts && !backs) return 'a line more or less';
  const left = [...old];
  for (const one of before.picked) if (left.includes(one)) left.splice(left.indexOf(one), 1);
  const cut = left.join('');
  if (turns) {
    // Bold and italic change just that, and just the words that are picked; with none picked, what is written next is so.
    const kind = what.at(-1), same = (one, other) => ['b', 'i', 'rest'].every((it) => it === kind || one[it] === other[it]), wanted = before.field && before.one ? !before.picked.every((one) => before.looks[one][kind]) : null;
    if (before.picked.length) for (const one of new Set(old)) if (now.looks[one][kind] !== (before.picked.includes(one) ? wanted ?? before.looks[one][kind] : before.looks[one][kind]) || !same(before.looks[one], now.looks[one])) return `${one} looks otherwise`;
    if (before.field && !alike(before.picked, now.picked)) return `other words are picked: ${now.picked.join('')}`;
    if (before.field && before.here && before.sure && (!now.here || now.here[kind] === before.here[kind] || !same(before.here, now.here))) return 'what is written next would not be so';
    return before.field && (old !== is || now.lines !== before.lines) ? 'words changed' : undefined;
  }
  if (what === 'type' && key[5] !== ' ' && before.field && before.here && before.sure && TURN.test(last) && !alike(now.looks[key[5]], before.here)) return 'what is written looks otherwise';
  if (goes) for (const one of new Set(old)) if (!alike(before.looks[one], now.looks[one])) return `${one} looks otherwise`;
  if (!before.field) return !backs && old !== is ? 'words changed where no cursor is' : undefined;
  if (goes) { const bare = (it) => it.html.replace(/ (style|data-through|open)="[^"]*"/g, ''); return bare(before) === bare(now) ? undefined : 'the page changed'; }
  if (what === 'Enter') return is === cut ? undefined : 'words changed';
  if (cuts) return [...is].some((one) => !old.includes(one)) || (before.picked.length ? is !== cut : !what.startsWith('Control') && old.length - is.length > 1) ? 'something else is deleted' : undefined;
  const words = /^(type|paste)$/.test(what) ? key.slice(what.length + 1).replace(/\s/g, '') : '';
  if (!words) return undefined;
  let same = 0;
  while (same < cut.length && cut[same] === is[same]) same++;
  return cut.slice(0, same) + words + cut.slice(same) === is ? undefined : 'words changed';
}

/** One page, and as many keys. What is wrong, if anything. */
async function play(it, seed) {
  const { page, errors } = it, html = make(seed), by = randomOf(seed + 1e6), log = [], { says, frame } = await it.open(html);
  const wrong = (why, more = {}) => ({ why, keys: log.join(' '), ...more, page: html.replace(LOOKS, '') });
  if (says !== 'Editing') return wrong('not opened: ' + says);
  // Opened, all looks as it did when it was read.
  const read = await anew(page, html), opened = await frame.evaluate((seen) => { const still = [...document.querySelectorAll('[data-still]')], out = eval(`(${seen})()`); still.forEach((it) => { it.dataset.still = ''; }); return out; }, seen.toString());
  for (const what of ['looks', 'lines']) if (read[what] !== opened[what]) return wrong(`opened, it has other ${what}`, { read: read[what], opened: opened[what] });
  if (Math.abs(read.height - opened.height) > 1) return wrong('opened, it is not as high');
  if (!await jump(frame, by.random)) return;
  const first = await frame.evaluate(state), home = Object.fromEntries(first.all.map((one) => [one[0], one.slice(1)]));
  let was = first, typed = 0;
  while (log.length < keys) {
    const key = next(by, () => LETTERS[typed++]);
    if (typed > LETTERS.length) break;
    if (TURN.test(key)) { await settled(frame); was = await frame.evaluate(state); }
    await press(it, frame, key, by);
    const now = await frame.evaluate(state), why = errors.length ? 'ERROR ' + errors.splice(0).join(' / ') : judged(key, log.at(-1) ?? '', was, now, first, home);
    log.push(JSON.stringify(key).slice(1, -1));
    if (process.env.TRACE) console.log(log.at(-1).padEnd(16), await cursor(frame));
    if (why) return wrong(why, { before: was.all.join(' '), now: now.all.join(' '), picked: was.picked.join('') });
    was = now;
  }
  const all = async (key) => { for (let i = 0; i < keys + 5; i++) await page.keyboard.press(key); };
  await frame.evaluate(() => focus());
  await all('Control+y');
  // What is on the screen is in the file, and looks the same.
  const bare = (await frame.evaluate(() => document.body.innerHTML)).replace(/ (contenteditable|data-still|data-unseen|data-through|data-at|data-made)="[^"]*"|\uFEFF/g, '')
    .replace(/<pre\b[^>]*>((?:(?!<\/pre>)[^])*)<br><\/pre>/g, (all, inner) => inner.replace(/<[^>]*>/g, '').trim() ? all.replace(/<br><\/pre>$/, '</pre>') : all).replace(/(<pre\b[^>]*>)\n/g, '$1\n\n');
  const text = await it.save(), screen = await anew(page, bare), file = await anew(page, text), more = { file: text.replace(LOOKS, '') };
  // Nothing empty is left behind: no link, no label, nothing bold.
  const hollow = (html) => html.match(/<(a|b|i|em|strong|code|span)\b(?![^>]*\bdot\b)[^>]*><\/\1>/g) ?? [];
  if (hollow(text).length > hollow(html).length) return wrong('something empty is left in the file: ' + hollow(text).join(' '), more);
  for (const what of ['looks', 'lines']) if (file[what] !== screen[what]) return wrong(`the file has other ${what}`, { ...more, screen: screen[what], read: file[what] });
  // The line of code that was emptied is a hair lower.
  if (Math.abs(file.height - screen.height) > 1) return wrong(`the file is ${file.height} high, the screen ${screen.height}`, more);
  await all('Control+z');
  const undone = await it.save();
  // What was ticked is not a word.
  if (undone.replace(/(<input\b[^>]*) checked/g, '$1') !== html) return wrong('it is not undone', { ...more, undone: undone.replace(LOOKS, '') });
  await all('Control+y');
  const again = await it.save();
  if (again !== text) return wrong('it is not done again', { ...more, again: again.replace(LOOKS, '') });
  if (errors.length) return wrong('ERROR ' + errors.splice(0).join(' / '), more);
}

/** The same keys in the same page three times: then a letter is typed, as it comes, after Ctrl+B, and after Ctrl+I. */
async function turned(it, seed) {
  const html = make(seed), by = randomOf(seed + 2e6), log = [], looks = {};
  for (let more = 2 + by.below(12); more--;) {
    const dice = by.random();
    log.push(dice < 0.2 ? 'type a' : dice < 0.35 ? 'Enter' : dice < 0.6 ? 'Backspace' : dice < 0.68 ? 'Delete' : dice < 0.8 ? by.pick(['ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown']) : dice < 0.84 ? by.pick(['Home', 'End'])
      : dice < 0.87 ? `click ${by.below(790)},${42 + by.below(550)}` : dice < 0.92 ? by.pick(['Control+z', 'Control+y']) : by.pick(['Shift+ArrowRight', 'Control+b', 'Control+i', 'Shift+ArrowLeft']));
  }
  for (const turn of ['', 'b', 'i']) {
    const { says, frame } = await it.open(html);
    if (says !== 'Editing' || !await jump(frame, randomOf(seed + 3e6).random)) return;
    for (const key of log) {
      if (TURN.test(key)) await settled(frame);
      await press(it, frame, key, { below: () => 0 });
      if (GO.test(key) || /^Control\+[zy]$/.test(key)) await settled(frame);
    }
    await settled(frame);
    if (it.errors.length) return { why: 'ERROR ' + it.errors.splice(0).join(' / '), keys: log.join(' '), page: html.replace(LOOKS, '') };
    // Only for a cursor in a line, with nothing picked.
    if (!await frame.evaluate(() => { const { isCollapsed, anchorNode: at } = getSelection(); return isCollapsed && !!(at?.nodeType === 1 ? at : at?.parentElement)?.closest('[contenteditable=true]')?.contains(document.activeElement); })) return;
    if (turn) await it.page.keyboard.press('Control+' + turn);
    await it.page.keyboard.type('Ω');
    looks[turn] = (await frame.evaluate(state)).looks['Ω'];
    if (process.env.TRACE) console.log(turn || '-', await cursor(frame));
  }
  if (!looks['']) return;
  for (const kind of ['b', 'i']) if (!looks[kind] || ['b', 'i', 'rest'].some((it) => (looks[kind][it] === looks[''][it]) === (it === kind))) return { why: `not the other way round after Ctrl+${kind.toUpperCase()}`, keys: log.join(' '), looks: JSON.stringify(looks), page: html.replace(LOOKS, '') };
}

const browser = await launch(), wrong = [];
let seed = first, done = 0;
await Promise.all(Array.from({ length: Math.min(many, 8) }, async () => {
  const it = await tab(browser);
  while (seed < first + many && Date.now() < ends) {
    const at = seed++, why = await (at % 4 === 3 ? turned : play)(it, at).catch((problem) => ({ why: 'threw: ' + problem.message }));
    done++;
    if (why) wrong.push({ seed: at, ...why });
  }
}));
await browser.close();
for (const it of wrong.slice(0, 5)) console.log('\n' + Object.entries(it).map(([name, value]) => `${name}: ${String(value).slice(0, 1200)}`).join('\n'));
console.log(JSON.stringify({ seed: first, pages: done, wrong: wrong.map((it) => it.seed) }));
process.exitCode = wrong.length ? 1 : 0;
