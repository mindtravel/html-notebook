// Writing in a page. The file is drawn once more above the page, each of its elements numbered before any script runs. Every line of it becomes
// a field that takes words, plain, bold or italic, and nothing else: whatever more there is to a page is an agent's to change. What is typed is
// taken over into a tree of the file's own pieces, which, put together again, are the file: so nothing else in it changes, and nothing a script
// drew gets into it. The bar (nav.js) loads this when Edit is pressed; notebook.mjs writes the file.
/** Its first words in the bar's language. */
let t = (en) => en;

const FIELD = '[contenteditable=true]', PART = 'notebook-line';
const UNSEEN = 'script,style,template,noscript,link,meta,title,[data-unseen]', THINGS = 'img,svg,picture,audio,video,canvas,iframe,object,math', CONTROLS = 'button,select,input,textarea';
/** What is a line by itself, or holds some, also while nobody sees it. */
const BLOCK = /^(address|article|aside|blockquote|d[dlt]|details|dialog|div|fieldset|fig(ure|caption)|footer|form|h[1-6r]|header|li|main|nav|[ou]l|p|pre|section|summary|table)$/;
/** Bold and italic: the tags for them, the style they stand for, and whether that is seen. */
const LOOKS = {
  b: { tags: 'b,strong', style: 'font-weight', value: 'bold', seen: ({ fontWeight }) => fontWeight >= 600 },
  i: { tags: 'i,em', style: 'font-style', value: 'italic', seen: ({ fontStyle }) => fontStyle !== 'normal' },
};
/** What stands in a tag, up to its end: a quote begins something that may hold a `>` only after a `=`. */
const INSIDE = /(?:[^>=]|=\s*(?:"[^"]*"|'[^']*'|(?![\s"'])))*/.source;
/** A comment; what a script, style or the like holds, with its tags; or one tag. */
const TAGS = RegExp(`<!--.*?-->|<(script|style|textarea|title|iframe|xmp|noembed|noframes)\\b${INSIDE}>.*?</\\1\\s*>|<(/?)(?=([a-z][^\\s/>]*))\\3${INSIDE}>`, 'gis');
/** What nobody sees and nobody reads: on either side of the cursor it keeps it in the element it is in. */
const HOLD = '\uFEFF', nothing = (part) => !part.textContent.replaceAll(HOLD, '');
/** Stands for `&` in the tree, so that words stay as they were written, and begins a comment that stands for an end tag. */
const MARK = '\uE000';
const plain = document.createElement('textarea');
const decode = (raw) => { if (!raw.includes(MARK)) return raw; plain.innerHTML = '.' + raw.replaceAll(MARK, '&'); return plain.value.slice(1); };
const escape = (words) => words.replaceAll('&', MARK + 'amp;').replaceAll('<', MARK + 'lt;').replaceAll('>', MARK + 'gt;');
/**
 * In a line the mouse and the keys are the person's: this hears them before any script of the page can, which is why it is a script of the page's
 * own, the first. All else of the page works as ever, to turn a slide or open a panel. `data-editing` tells it that it is written in.
 */
const FIRST = `<script>document.documentElement.dataset.editing = '';
for (const type of 'pointerdown pointerup mousedown mouseup click dblclick auxclick contextmenu selectstart dragstart keydown keypress keyup'.split(' '))
  addEventListener(type, (event) => window['html-notebook']?.(event), true);
document.currentScript.remove()</script>`;
/** What there is to see in [el], piece by piece: words, line breaks, and what is neither. */
const pieces = (el) => [...el.childNodes].flatMap((it) => it.nodeType === 3 ? /[^ \t\r\n\f\uFEFF]/.test(it.data) ? it : [] : it.nodeType !== 1 || it.matches(UNSEEN) ? [] : it.matches('br,[contenteditable=false]') ? it : pieces(it));
/** Whether [thing] is no more than what stands before words: a dot, a box to tick. */
const small = (thing) => !thing.textContent.trim() && thing.getBoundingClientRect().height < 32;
const isEnd = (node) => node.nodeType === 8 && node.data[0] === MARK;
const kids = (node) => [...node.childNodes].filter((it) => !isEnd(it));

/** [source] as a tree of its pieces: `write` puts them together, `html` is the same page to be drawn. */
function read(source) {
  const all = [...source.matchAll(TAGS)], find = (tag) => all.find((it) => it[0].toLowerCase().startsWith(tag)), end = (it) => it.index + it[0].length;
  const body = find('<body'), head = find('</head'), last = find('</body') ?? find('</html');
  const from = body ? end(body) : head ? end(head) : source.match(/^\s*(<!doctype[^>]*>\s*)?(<html\b[^>]*>\s*)?/i)[0].length, to = last?.index ?? source.length;
  const pieces = [];
  let marked = '', at = from;
  for (const match of all) {
    if (match.index < from || match.index >= to) continue;
    const [tag, raw, slash, named] = match, name = raw ?? named, number = pieces.length;
    marked += source.slice(at, match.index).replaceAll('&', MARK);
    at = end(match);
    if (!name) { marked += tag; continue; }
    marked += slash ? `<!--${MARK}${number}-->${tag}` : tag.slice(0, name.length + 1) + ` data-at="${number}"` + tag.slice(name.length + 1);
    // The browser drops a line break that comes first in these.
    const line = /^pre$/i.test(name) && !slash && source[at] === '\n' ? '\n' : '';
    marked += line;
    at += line.length;
    pieces.push({ text: tag + line, raw: Boolean(raw) });
  }
  marked += source.slice(at, to).replaceAll('&', MARK);
  const tree = new DOMParser().parseFromString('<!doctype html><body>' + marked, 'text/html').body;
  // An end tag also ends what nobody ended before it, and is found in there; it belongs to the one it names, so that what is added stays inside.
  const ends = [], walker = document.createTreeWalker(tree, NodeFilter.SHOW_COMMENT);
  while (walker.nextNode()) if (isEnd(walker.currentNode)) ends.unshift(walker.currentNode);
  for (const it of ends) {
    const named = it.parentElement.closest(CSS.escape(pieces[it.data.slice(1)].text.match(/[^<\/\s>]+/)[0]));
    while (named && it.parentElement !== named && !it.nextSibling) it.parentElement.after(it);
  }
  // What a template holds is no child of it.
  const inner = (node) => [...(node.content?.childNodes ?? node.childNodes)].map(put).join('');
  function put(node) {
    if (node.nodeType === 3) return node.data.replaceAll(MARK, '&');
    if (node.nodeType === 8) return isEnd(node) ? pieces[node.data.slice(1)].text : `<!--${node.data}-->`;
    const { at, made } = node.dataset ?? { at: node.getAttribute('data-at') };
    if (made) return made + (/^<(br|img|input)\b|(\/|<\/[^>]*)>$/i.test(made) ? '' : `${inner(node)}</${node.localName}>`);
    if (at === undefined || at === null) return inner(node);
    const { text, raw } = pieces[at], all = raw ? '' : inner(node);
    return text + (/^<pre\b[^]*[^\n]$/i.test(text) && all[0] === '\n' ? '\n' : '') + all;
  }
  /** The tag of [node] in the file, unless the browser has made something else of it. */
  const tag = (node) => { const { text } = pieces[node.getAttribute('data-at')] ?? {}; return text?.match(/[^<\/\s>]+/)[0].toLowerCase() === node.localName.toLowerCase() ? text : undefined; };
  return { tree, tag, raw: (node) => pieces[node.getAttribute('data-at')]?.raw, put: (node, how) => { const piece = pieces[node.getAttribute('data-at')]; piece.text = how(piece.text); }, write: () => source.slice(0, from) + inner(tree) + source.slice(to),
    html: source.slice(0, from) + (body ? '' : '<body>') + marked.replace(RegExp(`<!--${MARK}\\d+-->`, 'g'), '').replaceAll(MARK, '&') };
}
const words = (tree) => decode(tree.textContent).replace(/\s+/g, '');

/** [tag] with its attribute [name] as [value] says: none at all for `null`, only its name for `true`. All else stays as it is written. */
function attribute(tag, name, value) {
  const now = value === null ? '' : name + (value === true ? '' : `="${value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}"`);
  let there = false;
  const made = tag.replace(/(\s*)([^\s"'<>\/=]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?/g, (all, space, its, at) => {
    if (its.toLowerCase() !== name) return all;
    const first = !there;
    there = true;
    // Without a space a slash would belong to the value before it.
    return first && now ? space + now : tag[at + all.length] === '/' ? ' ' : '';
  });
  return there || !now ? made : made.replace(/\s*\/?>$/, (end) => ` ${now}${end}`);
}
const ticked = (el) => /^(checkbox|radio)$/.test(el.type);
/** Takes over into [file], where [node] stands for it, what the control [el] on the screen holds. `false` where a script has given it something else to choose from. */
function hold(file, node, el) {
  if (el.localName === 'select') {
    if (`${[...node.options].map((it) => decode(it.value))}` !== `${[...el.options].map((it) => it.value)}`) return false;
    [...node.options].forEach((it, at) => { it.selected = el.options[at].selected; });
    for (const it of node.options) file.put(it, (tag) => attribute(tag, 'selected', it.selected || null));
  } else if (el.localName === 'textarea') {
    // The browser drops a line break that comes first.
    file.put(node, (all) => all.replace(/^(<textarea\b(?:"[^"]*"|'[^']*'|[^'">])*>\n?)[^]*(?=<\/textarea\s*>$)/i, (_, tag) => tag + (el.value[0] === '\n' && !tag.endsWith('\n') ? '\n' : '') + el.value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')));
    node.textContent = el.value;
  } else if (ticked(el)) {
    node.checked = el.checked;
    // Of some only one can be picked.
    const others = el.type === 'radio' && el.checked ? [...file.tree.querySelectorAll('[type=radio][checked]')].filter((it) => !it.checked && it.name === node.name && it.form === node.form) : [];
    for (const it of [node, ...others]) file.put(it, (tag) => attribute(tag, 'checked', it.checked || null));
  } else { node.value = el.value; file.put(node, (tag) => attribute(tag, 'value', el.value)); }
  return true;
}

/** The page on the screen and its file side by side, every line of words a field. What the person types is taken over; where a script has put something, the file stays as it is. */
function fields(doc, file, controls) {
  const twin = new Map(), live = new Map(), was = new Map(), foreign = new Set(), numbered = new Map();
  const style = (el) => doc.defaultView.getComputedStyle(el), place = (node) => [node.parentNode, node.previousSibling, node.nextSibling];
  for (const it of doc.querySelectorAll('[data-at]')) if (!numbered.has(it.dataset.at)) numbered.set(it.dataset.at, it);
  function pair(el, node) {
    twin.set(el, node);
    live.set(node, el);
    if (file.raw(node)) return;
    const [here, there] = [[...el.childNodes], kids(node)];
    const same = here.length === there.length && here.every((it, at) => it.nodeType === there[at].nodeType && it.localName === there[at].localName
      && (it.nodeType === 1 ? it.getAttribute('data-at') === there[at].getAttribute('data-at') : it.nodeType === 8 || it.data === decode(there[at].data)));
    if (!same) foreign.add(el);
    there.forEach((it, at) => {
      if (same && it.nodeType === 3) was.set(here[at], { raw: it.data });
      if (it.nodeType !== 1) return;
      const drawn = it.hasAttribute('data-at') ? numbered.get(it.getAttribute('data-at')) : here[at]?.localName === it.localName ? here[at] : null;
      if (drawn) pair(drawn, it);
    });
  }

  /** Whether [node] is part of a line, with nothing in it that is one by itself. */
  const inline = (node) => {
    if (node.nodeType !== 1) return true;
    const { display } = style(node);
    return (display === 'none' ? !BLOCK.test(node.localName) : /^(inline|contents|ruby|math)/.test(display)) && (node.matches(`${THINGS},${CONTROLS}`) || [...node.childNodes].every(inline));
  };
  /** Whether there are words of the file in [node]. */
  const words = (node) => node.nodeType === 3 ? Boolean(node.data.trim()) : twin.has(node) && !foreign.has(node) && !node.matches(`${UNSEEN},${THINGS},${CONTROLS}`) && [...node.childNodes].some(words);
  /** The lines in [el]: each an element that holds one and nothing else, or a run of what stands beside something that is no part of a line. */
  function found(el) {
    if (el.matches(`${UNSEEN},${THINGS},${CONTROLS}`)) return [];
    const nodes = [...el.childNodes], all = [], blank = (it) => it.nodeType === 3 ? !it.data.trim() : it.nodeType !== 1 || it.matches(UNSEEN);
    if (nodes.every(inline) && !foreign.has(el) && !el.matches('body,summary')) {
      const things = [...el.querySelectorAll(`${THINGS},${CONTROLS}`)], empty = !el.textContent.trim() && (el.querySelector('br') || el.matches('td,th,li,dt,dd') && !things.length) && things.every(small);
      if (empty || nodes.some(words)) return [el];
    } else if (!foreign.has(el)) for (let from = 0, to; from < nodes.length; from = to + 1) {
      for (to = from; to < nodes.length && inline(nodes[to]); to++);
      const run = nodes.slice(from, to);
      while (run.length && blank(run[0])) run.shift();
      while (run.length && blank(run.at(-1))) run.pop();
      if (run.some(words)) all.push(run);
    }
    const taken = new Set(all.flat());
    return [...all, ...nodes.filter((it) => twin.has(it) && !taken.has(it)).flatMap(found)];
  }
  /** Makes them fields. All is looked at before anything is changed: after a change the browser would lay the page out once more to tell. */
  function open() {
    const lines = found(doc.body), marks = [];
    for (const line of lines) for (const it of [line].flat().filter((it) => it.nodeType === 1).flatMap((it) => [it, ...it.querySelectorAll('*')])) {
      const { display, cursor } = style(it);
      // The page does something when it is clicked, and is to go on doing it.
      if (cursor === 'pointer' && !it.closest('a,summary')) marks.push([it, 'data-acts', '']);
      if (it === line || it.localName === 'br') continue;
      // Nobody gets into what has no words of the file: a picture, a box to tick, a dot before the words.
      if (display === 'none') marks.push([it, 'data-unseen', '']);
      else if (foreign.has(it) || it.matches(`${THINGS},${CONTROLS}`) || it.offsetWidth && !it.textContent.trim() && !it.querySelector('br')) marks.push([it, 'contenteditable', 'false']);
    }
    for (const line of lines) {
      const el = Array.isArray(line) ? doc.createElement(PART) : line;
      // The browser draws a run as a block, too, but beside the mark of a list or a panel that stands inside.
      if (el !== line) { if (style(line[0].parentElement).listStylePosition === 'inside') el.style.display = 'inline'; line[0].before(el); el.append(...line); }
      el.setAttribute('contenteditable', 'true');
    }
    for (const [it, name, value] of marks) {
      // The browser asks only what is of HTML whether it may write there: in the words of a formula or a drawing it would.
      const el = value && it.matches('math,svg:has(text)') ? doc.createElement(PART) : it;
      el.setAttribute(name, value);
      if (el !== it) { it.before(el); el.append(it); }
    }
  }
  /** What there is to see and nobody can write in is seen to be so. */
  function still(el) {
    for (const it of el.children) {
      if (it.matches(FIELD)) for (const thing of it.querySelectorAll('[contenteditable=false]')) { if (!thing.matches(CONTROLS) && !thing.parentElement.closest('[data-still]') && (pieces(thing).length || thing.matches(THINGS))) thing.dataset.still = ''; }
      else if (it.querySelector(`${FIELD},${CONTROLS}`)) still(it);
      else if (!it.matches(`${UNSEEN},${CONTROLS}`) && (it.textContent.trim() || it.matches(THINGS) || it.querySelector(THINGS))) it.dataset.still = '';
    }
  }

  /** The words of a text as they go into the file. Around what is typed the browser fixes spaces and drops line breaks that do not show; they are put back, but where something else has come beside them, or they would show. */
  function text(node) {
    const { raw, place: before } = was.get(node) ?? {}, old = raw === undefined ? '' : decode(raw), around = place(node), data = node.data.replaceAll(HOLD, '');
    // Beside a link or a bold word a line break shows as a space, which the person may have taken out.
    const shows = (it, on) => it && (it.nodeType === 8 || it.nodeType === 3 && !it.data.trim() || it.nodeType === 1 && it.matches(UNSEEN) ? shows(it[on], on) : it.nodeType === 3 || it.localName !== 'br' && /^(inline|math)/.test(style(it).display));
    const stays = (side) => before && before[0] === around[0] && before[side] === around[side] && !shows(around[side], ['', 'previousSibling', 'nextSibling'][side]);
    if (raw !== undefined && data === old) return raw;
    // A space by itself holds its line open.
    if (data && !data.trim() && old.trim()) return data;
    const now = data.replace(/(\S)\u00a0(?=\S)/g, '$1 ');
    // In code every space and line break is seen.
    const code = /^pre/.test(style(node.parentElement).whiteSpace);
    const first = code || !stays(1) || /^\s/.test(now) ? '' : old.match(/^(\s*\n\s*)?/)[0], last = code || !stays(2) || /\s$/.test(now) ? '' : old.slice(first.length).match(/(\s*\n\s*)?$/)[0];
    const then = old.slice(first.length, old.length - last.length), most = Math.min(then.length, now.length), alike = (one, two) => one === two || !code && !(one + two).trim();
    let head = 0, tail = 0;
    while (tail < most && alike(then.at(-1 - tail), now.at(-1 - tail))) tail++;
    while (head < most - tail && alike(then[head], now[head])) head++;
    return escape(first + then.slice(0, head) + now.slice(head, now.length - tail) + then.slice(then.length - tail) + last);
  }
  function take(node) {
    const { ownerDocument: made } = file.tree;
    if (node.nodeType === 3) return [made.createTextNode(text(node))];
    if (node.nodeType !== 1) return [made.createComment(node.data)];
    // Words were deleted here, and none written in their place.
    const emptied = (it) => it.textContent && nothing(it) && [...it.children].every(emptied);
    if (emptied(node) && !node.matches(FIELD)) return [];
    if (twin.has(node)) { sync(node); return [twin.get(node)]; }
    // The break that held an empty line open shows nothing once there are words or a picture before it.
    if (node.localName === 'br') { const all = pieces(node.closest(FIELD) ?? node.parentElement), at = all.indexOf(node); if (at === all.length - 1 && all[at - 1]?.localName !== 'br' && all.some((it) => it.nodeType === 3 || it.localName !== 'br' && !small(it))) return []; }
    // One line more is made of the tags the file has, of which only one may keep the name. Of anything else that is new, but for what we have made, the words count.
    const inside = [...node.childNodes].flatMap(take), tag = file.tag(node) ?? node.dataset.made, own = tag ? ['id', 'data-notebook'].reduce((it, name) => attribute(it, name, null), ticked(node) ? attribute(tag, 'checked', node.checked || null) : tag) : node.localName === 'br' ? '<br>' : null;
    // What was made for words to come and got none is nothing.
    if (!own || node.dataset.made && !inside.length) return inside;
    const el = made.createElement(node.localName);
    el.dataset.made = own;
    el.append(...inside);
    return [el];
  }
  function sync(el) {
    const node = twin.get(el);
    if (file.raw(node)) return;
    if (foreign.has(el)) { for (const it of kids(node)) if (live.has(it)) sync(live.get(it)); return; }
    node.replaceChildren(...[...el.childNodes].flatMap(take), ...[...node.childNodes].filter(isEnd));
  }

  for (const it of doc.querySelectorAll('[contenteditable]')) it.removeAttribute('contenteditable');
  pair(doc.body, file.tree);
  open();
  still(doc.body);
  for (const [it, kept] of was) kept.place = place(it);
  const held = new Map([...live].filter(([, el]) => el.matches(controls.kinds)).map(([node, el]) => [el, { node, holds: controls.holds(el) }]));
  return {
    take() {
      sync(doc.body);
      for (const [el, was] of held) if (controls.holds(el) !== was.holds) { hold(file, was.node, el); was.holds = controls.holds(el); }
    },
    /** Cuts the text [node] before and behind some of its words, and gives these. Each part stays in the file as it is written there. */
    split(node, from, to) {
      const { data } = node, whole = data.length, bare = (it) => it.replaceAll(HOLD, ''), cut = (...parts) => parts.map(bare).join(MARK).replace(/\s+/g, ' ').trim();
      if (!from && to === whole) return node;
      let raw = text(node);
      const made = [[0, from], [from, to], [to, whole]].map(([one, two]) => {
        const wanted = cut(data.slice(one, two), data.slice(two));
        // What is written as `&nbsp;` is longer than what it says, and a line break of the source than the space it shows as.
        let end = bare(data.slice(one, two)).length;
        while (end < raw.length && cut(decode(raw.slice(0, end)), decode(raw.slice(end))) !== wanted) end++;
        const it = doc.createTextNode(decode(raw.slice(0, end)));
        was.set(it, { raw: raw.slice(0, end) });
        raw = raw.slice(end);
        return it;
      });
      node.replaceWith(...made.filter((it, at) => it.data || at === 1));
      return made[1];
    },
    /** Whether a line that is put into [el] gets into the file. */
    known: (el) => !foreign.has(el) && (twin.has(el) || Boolean(file.tag(el))),
    /** A script has put something there: nobody types in it any more. */
    other(records) {
      for (const { type, target } of records) {
        if (type === 'attributes') continue;
        let el = target.nodeType === 1 ? target : target.parentElement;
        if (el?.localName === PART) el = el.parentElement;
        if (!twin.has(el)) continue;
        foreign.add(el);
        for (const it of [el, ...el.querySelectorAll(`:scope > ${PART}`)]) if (it.closest(FIELD)) it.setAttribute('contenteditable', 'false');
      }
    },
  };
}

/** What the person writes, step by step, to be taken back. A step is what it changed on the screen and where the cursor was, before and after; taken back, it tells the way forth again. [other] is told what scripts change, [changed] that the person is done for a moment. */
function steps(doc, other, changed) {
  const back = [], forth = [], chosen = doc.getSelection(), cursor = () => [chosen.anchorNode, chosen.anchorOffset, chosen.focusNode, chosen.focusOffset];
  let now = null, composing = false, timer = 0;
  // What changes between a key and its `input` is the browser's doing, so the person's; all else is a script's.
  const observer = new MutationObserver((records) => { if (now) now.changes.push(...records); else other(records); });
  observer.observe(doc.body, { childList: true, characterData: true, characterDataOldValue: true, subtree: true, attributeFilter: ['contenteditable'], attributeOldValue: true });
  const later = () => { clearTimeout(timer); timer = setTimeout(() => composing ? later() : changed(), 800); };
  const begin = (kind) => {
    other(observer.takeRecords());
    const mine = now = { kind, changes: [], at: cursor() };
    // No `input` comes when somebody stops the key.
    setTimeout(() => { if (now === mine) { now = null; other(mine.changes); } });
  };
  const end = () => {
    const step = now ?? { changes: [], at: cursor() }, last = back.at(-1);
    now = null;
    step.changes.push(...observer.takeRecords());
    later();
    if (!step.changes.length) return;
    forth.length = 0;
    // Letters written one after another are one step.
    if (last && step.kind === last.kind && /^(insert(Composition)?Text|deleteContentBackward)$/.test(step.kind)
      && (last.composing || Date.now() - last.time < 1000 && step.at.every((it, at) => it === last.end[at]))) {
      last.changes.push(...step.changes);
      Object.assign(step, { changes: last.changes, at: last.at });
      back.pop();
    }
    back.push(Object.assign(step, { time: Date.now(), end: cursor(), composing }));
  };
  const revert = (changes) => {
    for (const { type, target, addedNodes, removedNodes, nextSibling, oldValue } of changes.reverse()) {
      if (type === 'characterData') { target.data = oldValue; continue; }
      if (type === 'attributes') { if (oldValue) target.setAttribute('contenteditable', oldValue); else target.removeAttribute('contenteditable'); continue; }
      for (const it of addedNodes) it.remove();
      for (const it of removedNodes) target.insertBefore(it, nextSibling?.parentNode === target ? nextSibling : null);
    }
  };
  const go = (from, to) => {
    const step = from.pop();
    if (!step) return;
    other(observer.takeRecords());
    revert(step.changes);
    to.push({ changes: observer.takeRecords(), at: step.end, end: step.at });
    const [node] = step.at, el = node.nodeType === 3 ? node.parentElement : node;
    el.closest(FIELD)?.focus({ preventScroll: true });
    chosen.setBaseAndExtent(...step.at);
    el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    later();
  };
  return {
    begin, later, undo: () => go(back, forth), redo: () => go(forth, back),
    end() { if (!now?.own) end(); },
    /** Does something of ours as one step, and tells what it answers: `false` means that nothing was done. */
    act(how, kind) {
      begin(kind);
      now.own = true;
      const made = how();
      if (made !== false) end(); else { observer.takeRecords(); now = null; }
      return made;
    },
    /** What [how] tells, a part of such a step of which nothing is to stay. */
    tried(how) { now.changes.push(...observer.takeRecords()); const told = how(); revert(observer.takeRecords()); observer.takeRecords(); return told; },
    composes(yes) { composing = yes; if (!yes && back.length) back.at(-1).composing = false; },
    stop: () => clearTimeout(timer),
  };
}

/**
 * The lines of a page. Within one the browser writes, and cannot do more. That there is one more or one less, and the way from one to the next, is
 * done here, by moving what is there: so a tag is never made up. One more line is the very same as the one the cursor is in, whatever that is: the
 * dot, the size, but none of the words. In a box one sees, of a table or a card, it stands in the box.
 */
function lines(win, { known, split }, tried) {
  const doc = win.document, chosen = doc.getSelection(), style = (el) => win.getComputedStyle(el), element = (node) => node.nodeType === 1 ? node : node.parentElement;
  const cellOf = (node) => element(node)?.closest(FIELD), bare = (part) => !part.textContent.trim() && !part.querySelector('[contenteditable=false]'), br = () => doc.createElement('br');
  /** The fields there are to go to. */
  const all = () => [...doc.querySelectorAll(FIELD)].filter((it) => it.checkVisibility({ visibilityProperty: true }));
  const span = (from, set) => { const range = doc.createRange(); range.selectNodeContents(from); set?.(range); return range; };
  /** Whether [el] is drawn as a box. A rule above or below it makes none. */
  const framed = (el) => { const { backgroundColor, backgroundImage, boxShadow, borderLeftWidth, borderRightWidth } = style(el); return parseFloat(borderLeftWidth) || parseFloat(borderRightWidth) || backgroundImage !== 'none' || boxShadow !== 'none' || !/, 0\)$|^transparent$/.test(backgroundColor); };
  /** Whether what is in [el] stands side by side. */
  const beside = (el) => { const { display, flexDirection, gridTemplateColumns } = style(el); return /flex/.test(display) ? !/column/.test(flexDirection) : /grid/.test(display) && gridTemplateColumns.includes(' '); };
  /** What there can be one more or one less of that holds [cell]: with what stands first in the item of a list, the item. */
  const row = (cell) => {
    const { parentElement: up } = cell, el = up.matches('li') && up.querySelector(FIELD) === cell && bare(span(up, (it) => it.setEndBefore(cell)).cloneContents()) ? up : cell;
    return el.matches('li,p,div,h1,h2,h3,h4,h5,h6') && known(el.parentElement) && !framed(el) && !beside(el.parentElement) ? el : null;
  };
  /** The small things before the words of [cell], which a line like it has, too: a dot, a box to tick. */
  const marks = (cell) => {
    const all = pieces(cell), at = all.findIndex((it) => it.nodeType === 3 || it.localName === 'br'), before = at < 0 ? all : all.slice(0, at);
    return before.every(small) ? before : [];
  };
  /** Whether [el], all of the line [cell], has nothing in it but these, and no other line. */
  const empty = (el, cell) => !el.textContent.trim() && el.querySelectorAll('[contenteditable=false]').length === marks(cell).length && [...el.querySelectorAll(FIELD)].every((it) => it === cell);
  /** Whether nothing else stands before the cursor in [el], its line or a part of it, and whether nothing stands behind it. */
  const begins = (el = cellOf(chosen.anchorNode)) => pieces(span(el, (it) => it.setEnd(chosen.anchorNode, chosen.anchorOffset)).cloneContents()).length <= marks(cellOf(el)).filter((it) => el.contains(it)).length;
  const ends = (el) => !pieces(span(el, (it) => it.setStart(chosen.anchorNode, chosen.anchorOffset)).cloneContents()).some((it) => it.localName !== 'br');
  /** Takes out the row [el], and a list with no other; `false` where a box would be left with nothing to type in, or what stands around it would become one line. */
  const remove = (el) => {
    const { parentElement: up } = el;
    if ([el.previousElementSibling, el.nextElementSibling].every((it) => it?.localName === PART)) return false;
    if ([...up.children].every((it) => it === el || it.matches(UNSEEN))) return up.matches('ul,ol') && known(up.parentElement) && remove(up);
    el.remove();
    return true;
  };

  /** [el] once more, with nothing in it. */
  const copy = (el) => { const made = el.cloneNode(false); made.removeAttribute('id'); return made; };
  /** The words that are picked, text by text, with where they begin and end in it. */
  const picked = () => {
    const range = chosen.getRangeAt(0);
    return pieces(cellOf(chosen.anchorNode)).filter((it) => it.nodeType === 3 && range.intersectsNode(it))
      .map((it) => [it, it === range.startContainer ? range.startOffset : 0, it === range.endContainer ? range.endOffset : it.length]).filter(([{ data }, from, to]) => data.slice(from, to).trim());
  };
  /** An empty text for the words that come next, where the browser would write them. Only it knows where that is, behind a link at the end of which the cursor is, say; so it writes there once. */
  const coming = () => {
    const [node, at, long, before, up] = tried(() => { doc.execCommand('insertText', false, HOLD); const { anchorNode: node, anchorOffset: at } = chosen; return [node, at - 1, node.length - 1, node.previousSibling, node.parentNode]; });
    // It took away spaces that do not show there, and would before these words.
    if (node.isConnected) { const from = code(node) || /[^ \t\r\n\f]$/.test(node.data.slice(0, at)) ? at : at + node.length - long; return split(node, from, from); }
    const text = doc.createTextNode('');
    if (before) before.after(text); else up.prepend(text);
    return text;
  };
  /** Whether [node] is seen bold, say. */
  const is = (node, name) => LOOKS[name].seen(style(element(node)));
  /** Whether [el] makes its words that and nothing else. */
  const only = (el, name) => {
    if ([...el.attributes].some((it) => !/^data-(at|made)$/.test(it.name) && !(it.name === 'style' && el.localName === 'span'))) return false;
    const plain = el.parentElement.insertBefore(doc.createElement('notebook-plain'), el), [one, two] = [style(el), style(plain)], same = [...one].every((it) => it === LOOKS[name].style || one.getPropertyValue(it) === two.getPropertyValue(it));
    plain.remove();
    return same;
  };

  /** The cursor before the first word of [cell]. */
  const head = (cell) => {
    const first = pieces(cell)[marks(cell).length], range = doc.createRange();
    if (first?.nodeType === 3) return chosen.collapse(first, first.data.search(/[^ \t\r\n\f\uFEFF]/));
    range.selectNodeContents(cell);
    if (first) range.setEndBefore(first);
    chosen.collapse(range.endContainer, range.endOffset);
  };
  /** The cursor before the first word of [cell], or at its [end]. */
  const enter = (cell, end) => {
    cell.focus({ preventScroll: true });
    head(cell);
    if (end) chosen.modify('move', 'forward', 'documentboundary');
    cell.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  };
  /** The cursor past what nobody sees, [forward] or back. */
  const pass = (forward) => {
    let { anchorNode: node, anchorOffset: at } = chosen;
    while (node.nodeType === 3 && node.data[forward ? at : at - 1] === HOLD) at += forward ? 1 : -1;
    chosen.collapse(node, at);
  };
  /** Whether there is a place to go to in this line. */
  const inside = (forward) => {
    if (!forward && marks(cellOf(chosen.anchorNode)).length) return !begins();
    pass(forward);
    const { anchorNode: node, anchorOffset: at } = chosen;
    chosen.modify('move', forward ? 'forward' : 'backward', 'character');
    const moved = node !== chosen.anchorNode || at !== chosen.anchorOffset;
    chosen.collapse(node, at);
    return moved;
  };

  /** Puts what is in [lower] behind what is in [upper], and tells the place between: what Enter had split is one again, and line breaks of the source that did not show are gone. */
  const knit = (upper, lower) => {
    for (const it of [upper.lastChild, lower.firstChild]) if (it?.nodeType === 3 && nothing(it)) it.remove();
    const { lastChild: one } = upper, { firstChild: two } = lower, own = (it) => it?.dataset?.at ?? it?.dataset?.made;
    if (own(one) && own(one) === own(two)) { const place = knit(one, two); two.remove(); upper.append(...lower.childNodes); return place; }
    if (one?.nodeType === 3) one.data = one.data.replace(/\s*\n\s*$/, '');
    if (two?.nodeType === 3) two.data = two.data.replace(/^\s*\n\s*/, '');
    const place = [upper, upper.childNodes.length];
    upper.append(...lower.childNodes);
    return place;
  };
  /** Whether every space and line break shows where [node] is. */
  const code = (node) => /^(pre|break)/.test(style(element(node)).whiteSpace);
  /** A line with no words, and the last one of [cell] when it is empty and the cursor is in it, has a break of its own, or it would not be seen, nor typed in beside a drawing. */
  const hold = (cell) => {
    const { anchorNode: node, anchorOffset: at } = chosen, part = (set) => pieces(span(cell, set).cloneContents()), none = !pieces(cell).some((it) => it.nodeType === 3 || it.localName === 'br');
    if (none || !code(cell) && !part((it) => it.setStart(node, at)).length && part((it) => it.setEnd(node, at)).at(-1)?.localName === 'br') cell.append(br());
  };
  /** Keeps the cursor in the element it is in, at whose edge the browser would write beside it, and a space before it seen. */
  const stay = () => {
    let { anchorNode: node, anchorOffset: at } = chosen;
    if (node.nodeType !== 3) { if (node.matches(FIELD)) return; node = node.insertBefore(doc.createTextNode(''), node.childNodes[at] ?? null); at = 0; }
    if (at && at < node.length) return;
    if (!node.data.startsWith(HOLD + HOLD, at)) node.insertData(at, HOLD + HOLD);
    chosen.collapse(node, at + 1);
  };
  /** Deletes what is picked, or what a key of this [kind] is to delete: words and line breaks, and what held nothing else. `false` when there are none, but a picture, say. The cursor stays in the element that held them all, a link or a bold word, for what is written in their place. */
  const cut = (kind) => {
    const { anchorNode, anchorOffset } = chosen, cell = cellOf(anchorNode), back = kind && !kind.endsWith('Forward');
    if (kind) pass(!back);
    if (kind) chosen.modify('extend', back ? 'backward' : 'forward', /Word/.test(kind) ? 'word' : /Line/.test(kind) ? 'lineboundary' : 'character');
    if (chosen.isCollapsed) return;
    const range = chosen.getRangeAt(0), { startContainer: from, startOffset: start, endContainer: to, endOffset: end } = range, kept = element(range.commonAncestorContainer), held = [...cell.querySelectorAll('*')].filter((it) => it.textContent);
    const walker = doc.createTreeWalker(cell, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT), gone = [];
    while (walker.nextNode()) { const it = walker.currentNode; if ((it.nodeType === 3 ? it.length : it.localName === 'br') && range.intersectsNode(it) && !element(it).closest(`[contenteditable=false],${UNSEEN}`)) gone.push(it); }
    let words = false;
    for (const it of gone) {
      const at = it === from ? start : 0, many = (it === to ? end : it.length) - at;
      // What is written in their place is behind a picture that stood before them.
      if (!words && many !== 0) { if (it.nodeType === 3) range.setStart(it, at); else range.setStartBefore(it); }
      if (it.nodeType === 3 && many < it.length) { if (many) it.deleteData(at, many); } else it.remove();
      words ||= many !== 0;
    }
    if (!words) { chosen.collapse(anchorNode, anchorOffset); return false; }
    for (const it of held.reverse()) if (it !== cell && it !== kept && nothing(it) && !it.firstElementChild) it.remove();
    if (back) chosen.collapse(range.endContainer, range.endOffset); else chosen.collapse(range.startContainer, range.startOffset);
    hold(cell);
    stay();
  };
  return {
    pass, cut,
    /** The cursor is never in a formula or a picture, but at the side of it that is nearer, nor before the small things that stand before the words. What is picked neither begins nor ends in one. */
    settle() {
      const cell = cellOf(chosen.anchorNode);
      if (!cell) return;
      const range = chosen.getRangeAt(0), last = marks(cell).at(-1), still = (node) => pieces(cell).find((it) => it.nodeType === 1 && it.contains(node)), from = still(range.startContainer), to = still(range.endContainer);
      if (!chosen.isCollapsed) { if (from) range.setStartBefore(from); if (to) range.setEndAfter(to); return; }
      if (from) {
        const { left, width } = from.getBoundingClientRect();
        if (range.getBoundingClientRect().left > left + width / 2) range.setStartAfter(from); else range.setStartBefore(from);
        range.collapse(true);
      }
      if (last && range.comparePoint(last.parentNode, [...last.parentNode.childNodes].indexOf(last)) >= 0) head(cell);
    },
    /** Enter: one more line below, the very same but for its words; those behind the cursor go there. */
    enter() {
      cut();
      const from = element(chosen.anchorNode), cell = cellOf(from), el = row(cell), first = begins(cell), last = ends(cell), out = doc.createRange();
      // A link or a label that begins or ends here goes on in no other line, and nothing does where there are words on both sides.
      for (let it = from; it !== cell; it = it.parentElement) {
        if ((first || last) && !it.matches('a') && !framed(it)) continue;
        if (ends(it)) out.setStartAfter(it); else if (begins(it)) out.setStartBefore(it); else break;
        chosen.collapse(out.startContainer, out.startOffset);
      }
      const { anchorNode: node, anchorOffset: at } = chosen;
      // Words go on as they were, bold or large, but not as a link.
      const on = () => { if (!element(chosen.anchorNode).closest('a')) stay(); };
      if (!el) {
        const range = chosen.getRangeAt(0);
        if (!code(node)) { range.insertNode(br()); chosen.collapse(range.endContainer, range.endOffset); hold(cell); return on(); }
        if (node.nodeType === 3) node.insertData(at, '\n'); else range.insertNode(doc.createTextNode('\n'));
        chosen.collapse(node.nodeType === 3 ? node : node.childNodes[at], node.nodeType === 3 ? at + 1 : 1);
        return stay();
      }
      const lead = marks(cell), around = [], like = new Map(), line = copy(el);
      for (let it = from; it !== el; it = it.parentElement) around.unshift(it);
      like.set(el, line);
      let made = line;
      if (first || last) {
        for (const it of around) { if (it.contains(node)) made = made.appendChild(copy(it)); like.set(it, made); }
        made.append(br());
        // What is below the words of an item is below the last one.
        if (last && el !== cell && cell.nextElementSibling) while (cell.nextSibling) line.append(cell.nextSibling);
        el[last ? 'after' : 'before'](line);
      } else {
        line.append(span(el, (it) => it.setStart(node, at)).extractContents());
        // A line break of the source was a space here, and is to be one when the two are one again.
        const words = pieces(line)[0];
        if (node.nodeType === 3) node.data = node.data.replace(/\s*\n\s*$/, ' ');
        if (words.nodeType === 3) words.data = words.data.replace(/^\s*\n\s*/, ' ');
        for (const it of around) { if (it.contains(node)) made = made.firstChild; like.set(it, made); }
        for (const it of line.querySelectorAll('[id]')) if (el.querySelector(`[id=${CSS.escape(it.id)}]`)) it.removeAttribute('id');
        el.after(line);
        hold(cell);
      }
      for (const [it, made] of [...like].reverse()) {
        const mark = lead.findLast((mark) => it.contains(mark) && !around.some((one) => it.contains(one) && it !== one && one.contains(mark)));
        if (!mark) continue;
        const part = span(it, (range) => range.setEndAfter(mark)).cloneContents();
        for (const it of part.querySelectorAll('*')) { it.removeAttribute('id'); it.removeAttribute('checked'); it.checked &&= false; }
        made.prepend(part);
      }
      const next = line.closest(FIELD) ?? line.querySelector(FIELD);
      if (first && !last) return;
      enter(next);
      hold(next);
      on();
    },
    /** Whether what is picked is bold, and italic; nothing is told where there are no words. */
    looks() { const all = picked(); return all.length ? Object.fromEntries(Object.keys(LOOKS).map((name) => [name, all.every(([it]) => is(it, name))])) : null; },
    /** Makes the words that are picked bold, say, or no longer where all of them are; with none picked, those that are written next. No other word and no other tag changes. `false` when there are none. */
    mark(name) {
      const { tags, style, value } = LOOKS[name], { anchorNode: node, anchorOffset: at, isCollapsed: none } = chosen, cell = cellOf(node), range = chosen.getRangeAt(0), back = range.startContainer !== node || range.startOffset !== at;
      const all = none ? [coming()] : picked().map((it) => split(...it));
      if (!all.length) return false;
      if (none) all[0].data = HOLD + HOLD;
      const yes = !all.every((it) => is(it, name)), css = (value) => `span style="${style}:${value}"`, into = (it, el) => { it.before(el); el.append(it); return el; };
      for (const it of all) {
        // What has made it the way it is goes, and stays around the others that it held.
        for (let el; is(it, name) !== yes && (el = it.parentElement.closest(yes ? `span[style="${style}:normal"]` : `${tags},span[style="${style}:${value}"]`)) && el !== cell && cell.contains(el) && only(el, name);) {
          const rest = pieces(el).filter((one) => !all.includes(one) && one.localName !== 'br');
          el.replaceWith(...el.childNodes);
          for (const one of rest) if (is(one, name) === yes) into(one, copy(el));
        }
        // The page may have its own way with a tag, or its words so by themselves.
        for (const tag of yes ? [name, css(value)] : [css('normal')]) {
          if (is(it, name) === yes) break;
          const el = into(it, span(cell).createContextualFragment(`<${tag}>`).firstChild);
          el.dataset.made = `<${tag}>`;
          if (is(it, name) !== yes) el.replaceWith(it);
        }
      }
      // Two of the same side by side are one.
      for (const el of cell.querySelectorAll(`${tags},span`)) for (let next; (next = el.nextSibling)?.nodeType === 1 && next.cloneNode(false).isEqualNode(el.cloneNode(false)) && only(el, name);) { el.append(...next.childNodes); next.remove(); }
      const ends = [[all[0], 0], [all.at(-1), all.at(-1).length]];
      if (none) chosen.collapse(all[0], 1); else chosen.setBaseAndExtent(...(back ? ends.reverse() : ends).flat());
    },
    /** A key that deletes, where a line ends: an empty line goes, and two lines become one where nothing stands between them. Nothing is told within a line. */
    join(forward) {
      if (inside(forward)) return;
      const cells = all(), here = cellOf(chosen.anchorNode), at = cells.indexOf(here), there = cells[at + (forward ? 1 : -1)], [upper, lower] = forward ? [here, there] : [there, here];
      const to = there ?? cells[at + (forward ? -1 : 1)], line = row(here), other = there && row(there);
      if (to && line && empty(line, here) && remove(line)) { enter(to, cells.indexOf(to) < at); return true; }
      if (!other || empty(other, there) && remove(other) || !line) return true;
      const low = forward ? other : line, end = (el) => !el || el.matches(FIELD) ? el : el.matches('ul,ol,li') ? end(el.lastElementChild) : null;
      const above = (el) => { let it = el.previousElementSibling; while (it?.matches(UNSEEN)) it = it.previousElementSibling; return it ?? (el.parentElement.matches('ul,ol') ? above(el.parentElement) : null); }, before = above(low);
      let into = upper;
      // What lies below the words of an item stays where it is, under the item before.
      const rest = low === lower ? [] : [...low.childNodes].slice([...low.childNodes].indexOf(lower) + 1), under = rest.some((it) => it.nodeType === 1), { parentElement: up } = low;
      if (end(before) !== upper || under && upper.closest('li') !== before) return true;
      for (const it of marks(lower)) it.remove();
      if (under && upper === before) { into = doc.createElement(PART); into.append(...upper.childNodes); upper.append(into); upper.removeAttribute('contenteditable'); into.setAttribute('contenteditable', 'true'); }
      if (into.lastChild?.localName === 'br') into.lastChild.remove();
      const place = bare(lower) ? [into, into.childNodes.length] : knit(into, lower);
      if (under) into.parentElement.append(...rest);
      low.remove();
      if (up.matches('ul,ol') && !up.childElementCount) up.remove();
      into.focus({ preventScroll: true });
      chosen.collapse(...place);
      return true;
    },
    /** Tab: on to the next cell of a table, or back; `false` where there is none. */
    tab(forward) {
      const cells = all().filter((it) => it.closest('td,th')), at = cells.indexOf(cellOf(chosen.anchorNode)), next = cells[at + (forward ? 1 : -1)];
      if (at < 0) return false;
      if (next) enter(next, true);
    },
    /** Words that were copied, line by line, as they would be typed. */
    paste(text) {
      cut();
      const every = code(chosen.anchorNode), parts = text.split(every ? /\r?\n/ : /\s*\n\s*/);
      for (const [at, words] of (every ? parts : parts.filter(Boolean)).entries()) { if (at) this.enter(); if (words) doc.execCommand('insertText', false, words); }
    },
    /** An arrow where this line ends goes on in the next one; `false` within it, where the browser does. */
    move(name) {
      const forward = /Right|Down/.test(name), cells = all(), here = cellOf(chosen.anchorNode), next = cells[cells.indexOf(here) + (forward ? 1 : -1)];
      if (/Left|Right/.test(name)) { if (inside(forward)) return false; if (next) enter(next, !forward); return; }
      const range = chosen.getRangeAt(0), beside = range.startContainer.childNodes[range.startOffset] ?? range.startContainer.childNodes[range.startOffset - 1];
      const now = range.getClientRects()[0] ?? (beside?.nodeType === 1 ? beside : element(range.startContainer)).getBoundingClientRect(), words = span(here).getBoundingClientRect();
      if (words.height && (forward ? now.bottom < words.bottom - now.height / 2 : now.top > words.top + now.height / 2)) return false;
      // The nearest straight up or down, and of some side by side the one the cursor is at. Where nothing is there, the one before or behind.
      const aside = (el) => { const { left, right } = el.getBoundingClientRect(); return Math.max(left - now.left, now.left - right, 0); }, outer = (el) => el.parentElement.contains(here) ? el : outer(el.parentElement);
      const there = cells.filter((it) => it !== here).map((it) => { const { top, bottom, height } = it.getBoundingClientRect(); return { it, height, way: forward ? top - now.bottom : now.top - bottom }; })
        .filter(({ it, way }) => way > -now.height / 2 && aside(outer(it)) < 2).sort((one, two) => one.way - two.way);
      const line = there.filter(({ way }) => way < there[0].way + there[0].height / 2).sort((one, two) => aside(one.it) - aside(two.it))[0]?.it ?? next;
      if (!line) return;
      enter(line, !forward);
      const { top, bottom } = span(line).getBoundingClientRect(), point = [now.left, forward ? top + 3 : bottom - 3];
      const place = doc.caretPositionFromPoint?.(...point) ?? doc.caretRangeFromPoint?.(...point), node = place?.offsetNode ?? place?.startContainer;
      if (node && line.contains(node) && !bare(line) && !element(node).closest('[contenteditable=false]')) chosen.collapse(node, place.offset ?? place.startOffset);
    },
  };
}

/** Makes [win], in which [file] is drawn, writable; [changed] is called when the person has typed, [refuse] when something is an agent's to do. Returns what takes it all over into the file. */
function writable(win, file, controls, changed, refuse) {
  const doc = win.document, chosen = doc.getSelection();
  // First of all, so that whatever the page says counts: the browser breaks the lines of a field in its own way, and a table would be drawn otherwise.
  doc.head.insertAdjacentHTML('afterbegin', `<style>:where(${FIELD}){overflow-wrap:inherit;line-break:inherit}${PART}:not(#_){all:unset;display:block;-webkit-user-modify:read-write}${PART}:not(#_)[contenteditable=false]{display:inline}[contenteditable=false]{-webkit-user-modify:read-only!important}[data-still]{opacity:.35!important}[data-through]{pointer-events:none!important}
    ${FIELD}:focus{outline:1.5px solid #f0ad45!important;outline-offset:4px!important}${FIELD}:is(td,th):focus{outline-offset:-2px!important}:where(${FIELD}:focus),${PART}:not(#_):focus{border-radius:5px}
    ${FIELD},${FIELD} *{-webkit-user-select:text!important;user-select:text!important;cursor:text!important;caret-color:var(--caret,auto)!important}</style>`);
  const page = fields(doc, file, controls), step = steps(doc, page.other, changed), line = lines(win, page, step.tried);
  const cellOf = (node) => (node?.nodeType === 1 ? node : node?.parentElement)?.closest(FIELD);
  /** Whether what is picked, or the cursor, is in one line. */
  const inside = () => { const cell = cellOf(chosen.anchorNode); return cell && cell === cellOf(chosen.focusNode); };
  // Whatever in a line has the keys, a button that was clicked, say, but what takes words itself.
  const on = (type, heard) => win.addEventListener(type, (event) => { if (cellOf(event.target) && !event.target.matches('input,textarea')) heard(event); }, true);

  on('beforeinput', (event) => {
    const { inputType: kind } = event, picked = !chosen.isCollapsed;
    if (kind.startsWith('history')) { event.preventDefault(); return step[kind === 'historyUndo' ? 'undo' : 'redo'](); }
    if (!inside()) return event.preventDefault();
    if (!picked && !event.isComposing) line.settle();
    const deletes = kind.startsWith('delete'), own = event.isComposing ? null : /^insert(Paragraph|LineBreak)$/.test(kind) ? () => line.enter() : deletes ? () => picked ? line.cut() : line.join(kind.endsWith('Forward')) ?? line.cut(kind) : null;
    if (own || !event.isComposing && !/^insert(\w*Text|FromComposition)$/.test(kind)) { event.preventDefault(); if (own && step.act(own, kind) === false) refuse(); return; }
    step.begin(kind);
    if (picked && !event.isComposing) { line.cut(); line.settle(); }
  });
  on('input', () => step.end());
  for (const type of ['input', 'change', 'click']) win.addEventListener(type, ({ target }) => { if (type === 'click' ? !cellOf(target) : target.matches?.(controls.kinds)) step.later(); }, true);
  on('compositionstart', () => { if (!chosen.isCollapsed && inside()) step.act(() => line.cut()); step.composes(true); });
  on('compositionend', () => step.composes(false));
  on('paste', (event) => { event.preventDefault(); if (inside()) step.act(() => line.paste(event.clipboardData.getData('text/plain'))); });

  // Above the words that are picked there are two buttons, for bold and italic. One that is on already is seen to be.
  const bar = doc.createElement('div'), mark = (name) => { line.settle(); if (!inside() || step.act(() => line.mark(name)) === false) refuse(); };
  bar.style.cssText = 'all:initial;position:fixed;z-index:2147483647;display:none;padding:3px;border-radius:8px;background:#222;box-shadow:0 2px 10px #0005';
  for (const [value, title] of [['b', t('Bold', '加粗')], ['i', t('Italic', '斜体')]]) {
    const button = Object.assign(doc.createElement('button'), { value, title, textContent: value.toUpperCase() });
    button.style.cssText = `all:unset;cursor:pointer;font:${value === 'i' ? 'italic ' : ''}600 13px system-ui;padding:4px 9px`;
    bar.append(button);
  }
  doc.documentElement.append(bar);
  let pressed = false;
  const show = () => {
    const looks = !pressed && !chosen.isCollapsed && inside() && line.looks();
    bar.style.display = looks ? 'flex' : 'none';
    if (!looks) return;
    for (const it of bar.children) it.style.color = looks[it.value] ? '#f0ad45' : '#fff';
    const { left, top, bottom } = chosen.getRangeAt(0).getBoundingClientRect();
    bar.style.left = Math.max(4, Math.min(left, win.innerWidth - bar.offsetWidth - 4)) + 'px';
    bar.style.top = (top > bar.offsetHeight + 8 ? top - bar.offsetHeight - 6 : bottom + 6) + 'px';
  };
  doc.addEventListener('scroll', show, { passive: true, capture: true });

  const key = (event) => {
    const { key: name, shiftKey, altKey } = event, held = event.ctrlKey || event.metaKey;
    if (event.isComposing || altKey) return;
    if (held && !shiftKey && LOOKS[name.toLowerCase()]) { event.preventDefault(); return mark(name.toLowerCase()); }
    if (held && /^u$/i.test(name) || name === 'Tab' && !held) { event.preventDefault(); if (name !== 'Tab' || line.tab(!shiftKey) === false) refuse(); }
    if (!/^Arrow/.test(name) || !inside()) return;
    const forward = /Right|Down/.test(name), aside = /Left|Right/.test(name);
    if (!chosen.isCollapsed) {
      if (shiftKey) return;
      // From a picture that is picked the browser would go astray.
      chosen[forward ? 'collapseToEnd' : 'collapseToStart']();
      line.settle();
      // The buttons are over the line above, where the cursor may go now.
      show();
      if (aside) return event.preventDefault();
    } else line.settle();
    if (aside) line.pass(forward);
    if (!held && !shiftKey && line.move(name) !== false) event.preventDefault();
  };
  let picking = false, meant = false;
  win['html-notebook'] = (event) => {
    const { type, target } = event, el = target.nodeType === 1 ? target : target.parentElement ?? doc.body, cell = el.closest(CONTROLS) ? null : cellOf(el);
    if (type === 'mousedown' && event.detail < 2) meant = bar.contains(el);
    if (bar.contains(el)) {
      event.stopImmediatePropagation();
      // The words stay picked. Of three clicks that pick a line the last may be on what has come up under the mouse, and is not meant for it.
      if (type === 'mousedown') event.preventDefault();
      if (type === 'click' && el.value && meant) mark(el.value);
      return;
    }
    if (/^pointer(down|up)$/.test(type)) { pressed = type === 'pointerdown'; show(); }
    // A link leads nowhere, for this page would be gone; only to a place in it.
    const to = type === 'click' ? el.closest('a[href]')?.getAttribute('href') : undefined;
    if (to !== undefined) { event.preventDefault(); if (!cell && to.startsWith('#')) win.location.hash = to; }
    if (type === 'keydown' && (event.ctrlKey || event.metaKey) && /^[zy]$/i.test(event.key) && !el.matches('input,textarea')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return step[event.shiftKey || /y/i.test(event.key) ? 'redo' : 'undo']();
    }
    // Where words are picked and the mouse ends beside the line, that is no click on the page.
    const beside = picking && !cell && /^(pointerup|mouseup|click)$/.test(type);
    if (/^(pointer|mouse)down$/.test(type)) picking = Boolean(cell); else if (type === 'click') picking = false;
    if (type === 'click' && chosen.rangeCount) line.settle();
    if (beside) return event.stopImmediatePropagation();
    if (!cell) {
      if (type === 'click' && !el.closest(`${CONTROLS},a,summary,label,[onclick]`) && (el.closest(THINGS) || [...el.childNodes].some((it) => it.nodeType === 3 && it.data.trim()))) refuse();
      return;
    }
    if (type === 'click' && el.closest('[data-still]')) refuse();
    if (event.key !== 'Escape' && (event.key || !el.closest('[data-acts]'))) event.stopImmediatePropagation();
    if (type === 'keydown') key(event);
    // Dragged, words would go out of their line; and clicked, those of a panel would fold it.
    if (type === 'dragstart' || type === 'click' && cell.closest('summary')) event.preventDefault();
  };
  // Something empty laid over words, to be clicked, is reached through.
  win.addEventListener('mouseover', ({ target: el, clientX, clientY }) => {
    if (!cellOf(el) && !el.textContent.trim() && !el.closest(THINGS) && doc.elementsFromPoint(clientX, clientY).some((it) => !it.contains(el) && cellOf(it))) el.dataset.through = '';
  }, true);
  // The browser gives the cursor the colour set for the words, which is not always the one they are seen in: none at all where a picture or a gradient fills them.
  doc.addEventListener('selectionchange', () => {
    if (chosen.rangeCount && chosen.isCollapsed) line.settle();
    show();
    const at = chosen.anchorNode, el = at?.nodeType === 3 ? at.parentElement : at;
    if (cellOf(el)) { const seen = win.getComputedStyle(el).webkitTextFillColor; doc.documentElement.style.setProperty('--caret', /^rgb\(|^#/.test(seen) ? seen : '#4b8bf5'); }
  });
  return () => { step.stop(); page.take(); };
}

/** What the bar says when the page was to be written: it was, or this is why not. */
const told = ({ says, lost }) => says ? t('Not saved: ', '没有保存：') + says + t('. What you changed is still on the screen', '。你改的还在屏幕上')
  : lost ? t('Saved. The same place was changed elsewhere too; yours was kept', '已保存。别处同时改了同一处，留下的是你改的') : t('Saved', '已保存');

/**
 * What the person picks, ticks and fills in while reading goes into the file as well: [mine] is how that was when the page was loaded, with a number for each control in it. Gives what puts there each of `controls.all` that holds
 * something else than it did; that answers as the program does.
 */
export function keep({ source: mine, says, ask, controls: { all, kinds, holds }, t: say }) {
  t = say;
  const own = (file) => [...file.tree.querySelectorAll(kinds)], state = (file) => own(file).map(holds).join('\n');
  return async () => {
    const file = read(mine), whole = file.write() === mine, numbered = new Map(own(file).map((it) => [it.dataset.notebook, it]));
    const changed = all.map((it) => ({ it, now: holds(it.el) })).filter(({ it, now }) => now !== it.was), kept = changed.filter(({ it: { el, number } }) => number && numbered.has(number) && hold(file, numbered.get(number), el));
    // However the page is written: what is read from it then is what the screen holds.
    const text = file.write(), right = whole && state(file) === state(read(text));
    const answer = right && kept.length ? await ask('save', JSON.stringify({ before: mine, text })) : {}, lost = changed.filter((it) => !right || !kept.includes(it));
    if (answer.source !== undefined) { mine = text; for (const { it, now } of kept) it.was = now; }
    // What cannot be kept is said once. A script that draws them itself may keep what they hold in a control that nobody sees.
    for (const { it, now } of lost) it.was = now;
    says.value = !right ? told({ says: t('some HTML in this page is incomplete; have an agent fix it', '这个页面有一处没有写完整，请让 agent 改') })
      : !answer.says && lost.length && kept.every(({ it }) => it.el.getClientRects().length) ? t('Not saved into the file: a script of the page has made this. To keep it, have your agent write it into the page', '没有存进文件：它是网页的脚本画出来的，要存就让 agent 写进页面里')
      : told(answer);
    return { ...answer, problem: answer.says };
  };
}

let view = null;

/** Turns writing on, and off again. [ask] asks the program for this page, [says] is what the bar says. */
export async function edit({ button, says, ask, controls, t: say }) {
  t = say;
  if (view) return finish(button, says);
  const { source, says: problem } = await ask('open');
  if (source === undefined) { says.value = problem; return; }
  const file = read(source);
  if (file.write() !== source) { says.value = t('Some HTML in this page is incomplete; have an agent fix it', '这个页面有一处没有写完整，请让 agent 改'); return; }

  says.value = '';
  const frame = document.createElement('iframe'), above = button.getRootNode().host.offsetHeight, top = scrollY, page = document.documentElement, bar = button.parentElement;
  // The frame scrolls in place of the page: two scroll bars side by side would leave less room for the lines than where they are read. And no button moves away under the mouse.
  bar.style.paddingRight = `calc(8px + ${innerWidth - page.clientWidth}px)`;
  page.style.scrollbarWidth = 'none';
  frame.style.cssText = `position:fixed;inset:${above}px 0 0;width:100%;height:calc(100% - ${above}px);border:0;background:Canvas;z-index:2147483646`;
  frame.srcdoc = '<!doctype html>' + FIRST + file.html;
  await new Promise((done) => { frame.onload = done; page.append(frame); });
  const win = frame.contentWindow;
  win.scrollTo({ top, behavior: 'instant' });

  let mine = source, saving = Promise.resolve(), left = 0;
  /** One after another; each tells everything written since the page was opened. */
  const save = () => {
    take();
    const text = file.write();
    if (text === (view.text ?? source) && !view.failed) return;
    view.text = text;
    left++;
    says.value = t('Saving…', '保存中…');
    saving = saving.then(async () => {
      const again = read(text), answer = again.write() === text && words(again.tree) === words(file.tree) ? await ask('save', JSON.stringify({ before: mine, text }))
        : { says: t('this cannot be written as HTML; undo the last change', '这样改写不成 HTML，请撤销上一步') };
      left--;
      view.failed = answer.source === undefined;
      if (view.failed) { says.value = told(answer); return; }
      mine = text;
      // Said for as long as the page is written in: what gave way was somebody's work.
      view.lost ||= answer.lost;
      if (!left) says.value = told(view);
    });
  };
  const take = writable(win, file, controls, save, () => { says.value = t('This is for your agent: leave it a comment here', '这里用批注让 agent 改'); });
  const leave = (event) => { save(); if (left) event.preventDefault(); };
  /** Contents, or a folder, while it is open. */
  const list = () => button.getRootNode().querySelector(':popover-open');
  /** Escape ends it, unless it is there to close the list. And the keys for how words look are never the browser's, wherever they are pressed: it may open a side bar with them. */
  const keys = (event) => {
    if (event.key === 'Escape' && !list()) finish(button, says);
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && /^[biu]$/i.test(event.key)) event.preventDefault();
  };
  view = { frame, save, saved: () => saving, close() { frame.remove(); page.style.scrollbarWidth = bar.style.paddingRight = ''; removeEventListener('beforeunload', leave); removeEventListener('blur', save); removeEventListener('keydown', keys, true); } };
  // The words of the last second are not kept yet.
  addEventListener('beforeunload', leave);
  for (const it of [win, window]) { it.addEventListener('blur', save); it.addEventListener('keydown', keys, true); }
  // The browser itself closes the list only for a click into the page around this one.
  win.addEventListener('focus', () => list()?.hidePopover());

  // The cursor goes to the words the person last clicked while reading; where the page has them more than once, to the nearest.
  win.focus();
  const { anchorNode: clicked, anchorOffset } = getSelection(), walker = win.document.createTreeWalker(win.document.body, NodeFilter.SHOW_TEXT), same = [];
  while (walker.nextNode()) if (walker.currentNode.data === clicked?.data && walker.currentNode.parentElement.closest(FIELD)) same.push(walker.currentNode);
  const away = (it) => Math.abs(it.parentElement.getBoundingClientRect().top + above - clicked.parentElement.getBoundingClientRect().top), [to] = same.sort((one, two) => away(one) - away(two));
  if (to) { to.parentElement.closest(FIELD).focus({ preventScroll: true }); win.getSelection().collapse(to, anchorOffset); }
  button.className = 'done';
  button.textContent = t('Done', '完成');
  says.value = t('Editing', '编辑中');
}

async function finish(button, says) {
  view.save();
  await view.saved();
  // What is not kept stays on the screen, where it can still be written in.
  if (view.failed) return;
  const { text, lost, frame, close } = view, top = frame.contentWindow.scrollY;
  close();
  scrollTo({ top, behavior: 'instant' });
  view = null;
  button.className = 'edit';
  button.textContent = t('Edit', '编辑');
  // What is read from here on is the file.
  if (text !== undefined) { history.replaceState(lost ? says.value : null, ''); location.reload(); } else says.value = '';
}
