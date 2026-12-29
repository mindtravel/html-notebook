// Writing in a page. The file is drawn once more above the page, each of its elements numbered before any script runs. What the person
// types there is taken over into a tree of the file's own pieces, which, put together again, are the file: so nothing else in it changes,
// and nothing a script drew gets into it. The bar (nav.js) loads this when Edit is pressed; notebook.mjs writes the file.
/** Its first words in the bar's language. */
let t = (en) => en;

/** What typing and pasting may add. Anything richer is an agent's to write. */
const WORDS = new Set('p br strong em u s code pre blockquote a ul ol li h1 h2 h3 h4 h5 h6 table thead tbody tr td th sub sup mark'.split(' '));
const SAME = { b: 'strong', i: 'em', div: 'p', strike: 's', del: 's' };
const UNSEEN = 'script,style,template,noscript,link,meta,title', HEADINGS = 'h1,h2,h3,h4,h5,h6', THINGS = 'img,svg,picture,audio,video,canvas,iframe';
/** A comment; what a script, style or the like holds, with its tags; or one tag. */
const TAGS = /<!--.*?-->|<(script|style|textarea|title|iframe|xmp|noembed|noframes)\b[^>]*>.*?<\/\1\s*>|<(\/?)(?=([a-zA-Z][^\s\/>]*))\3[^'">]*(?:(?:"[^"]*"|'[^']*')[^'">]*)*>/gis;
/** Stands for `&` in the tree, so that words stay as they were written, and begins a comment that stands for an end tag. */
const MARK = '\uE000';
const plain = document.createElement('textarea');
const decode = (raw) => { if (!raw.includes(MARK)) return raw; plain.innerHTML = '.' + raw.replaceAll(MARK, '&'); return plain.value.slice(1); };
const escape = (words) => words.replaceAll('&', MARK + 'amp;').replaceAll('<', MARK + 'lt;').replaceAll('>', MARK + 'gt;');
/**
 * While a page is written in, the mouse and the keys are the person's: this hears them before any script of the page can, which is why it
 * is a script of the page's own, the first. `data-editing` tells a page. It is gone while the page itself is used, to turn a slide or open a panel.
 */
const FIRST = `<script>document.documentElement.dataset.editing = '';
for (const type of 'pointerdown pointerup mousedown mouseup click dblclick auxclick contextmenu wheel touchstart touchend selectstart dragstart keydown keypress keyup'.split(' '))
  addEventListener(type, (event) => window['html-notebook']?.(event), { capture: true, passive: /wheel|touch/.test(type) });
document.currentScript.remove()</script>`;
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
  const inner = (node) => [...node.childNodes].map(put).join('');
  function put(node) {
    if (node.nodeType === 3) return node.data.replaceAll(MARK, '&');
    if (node.nodeType === 8) return isEnd(node) ? pieces[node.data.slice(1)].text : `<!--${node.data}-->`;
    const { at, made } = node.dataset ?? { at: node.getAttribute('data-at') };
    if (made) return made + (node.localName === 'br' ? '' : `${inner(node)}</${node.localName}>`);
    return at === undefined || at === null ? inner(node) : pieces[at].text + (pieces[at].raw ? '' : inner(node));
  }
  /** The tag of [node] in the file, unless the browser has made something else of it. */
  const tag = (node) => { const { text } = pieces[node.getAttribute('data-at')] ?? {}; return text?.match(/[^<\/\s>]+/)[0].toLowerCase() === node.localName.toLowerCase() ? text : undefined; };
  return { tree, tag, raw: (node) => pieces[node.getAttribute('data-at')]?.raw, write: () => source.slice(0, from) + inner(tree) + source.slice(to),
    html: source.slice(0, from) + (body ? '' : '<body>') + marked.replace(RegExp(`<!--${MARK}\\d+-->`, 'g'), '').replaceAll(MARK, '&') };
}
const words = (tree) => decode(tree.textContent).replace(/\s+/g, '');

// A key goes through four hands: `writable` hears what the person means, `lines` does what the browser would do wrong, `steps` remembers it,
// to be taken back, and `pairs` takes it over into the file. Words the browser writes by itself.

/** The page on the screen and its file side by side. What the person writes is taken over; where a script has put something, the file stays as it is. [passing] tells what is on the screen only. */
function pairs(doc, file, passing) {
  const twin = new Map(), live = new Map(), was = new Map(), foreign = new Set(), numbered = new Map(), place = (node) => [node.parentNode, node.previousSibling, node.nextSibling];
  for (const it of doc.querySelectorAll('[data-at]')) if (!numbered.has(it.dataset.at)) numbered.set(it.dataset.at, it);
  /** Nobody types where a script has put something; what it left alone further down stays writable. */
  const leave = (el) => {
    foreign.add(el);
    resting?.delete(el);
    el.contentEditable = 'false';
    for (const it of el.children) if (twin.has(it) && !foreign.has(it)) if (resting) resting.add(it); else it.contentEditable = 'true';
  };
  /** What is writable again once the page itself is no longer used. */
  let resting = null;
  const use = () => {
    if (resting) { for (const it of resting) it.contentEditable = 'true'; resting = null; doc.documentElement.dataset.editing = ''; return false; }
    resting = new Set([doc.body, ...doc.querySelectorAll('[contenteditable=true]')]);
    for (const it of resting) it.contentEditable = 'false';
    doc.getSelection().removeAllRanges();
    delete doc.documentElement.dataset.editing;
    return true;
  };
  function pair(el, node) {
    twin.set(el, node);
    live.set(node, el);
    if (file.raw(node)) return;
    const [here, there] = [[...el.childNodes], kids(node)];
    const same = here.length === there.length && here.every((it, at) => it.nodeType === there[at].nodeType && it.localName === there[at].localName
      && (it.nodeType === 1 ? it.getAttribute('data-at') === there[at].getAttribute('data-at') : it.nodeType === 8 || it.data === decode(there[at].data)));
    if (same) here.forEach((it, at) => { if (it.nodeType === 3) was.set(it, { raw: there[at].data, place: place(it) }); });
    there.forEach((it, at) => {
      if (it.nodeType !== 1) return;
      const drawn = it.hasAttribute('data-at') ? numbered.get(it.getAttribute('data-at')) : here[at]?.localName === it.localName ? here[at] : null;
      if (drawn) pair(drawn, it);
    });
    if (!same) leave(el);
  }

  /** The words of a text as they go into the file. Around what is typed the browser fixes spaces and drops line breaks that do not show; they are put back, but where something else has come beside them, or they would show. */
  function text(node) {
    const { raw, place: before } = was.get(node) ?? {}, old = raw === undefined ? '' : decode(raw), around = place(node), style = (el) => doc.defaultView.getComputedStyle(el);
    // Beside a link or a bold word a line break shows as a space, which the person may have taken out.
    const shows = (it) => it?.nodeType === 1 && it.localName !== 'br' && /^inline/.test(style(it).display), stays = (side) => before && before[0] === around[0] && before[side] === around[side] && !shows(around[side]);
    if (raw !== undefined && node.data === old) return raw;
    const now = (node.parentElement.closest('text') ? node.data.replaceAll('\u200b', '') : node.data).replace(/(\S)\u00a0(?=\S)/g, '$1 ');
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
    if (passing(node)) return [];
    if (node.nodeType === 3) return [made.createTextNode(text(node))];
    if (node.nodeType !== 1) return [made.createComment(node.data)];
    if (twin.has(node)) { sync(node); return [twin.get(node)]; }
    const own = file.tag(node), name = own ? node.localName : SAME[node.localName] ?? node.localName, inside = [...node.childNodes].flatMap(take);
    if (!own && !WORDS.has(name)) return inside;
    const el = made.createElement(name);
    // What is split in two is there twice, both as the file has it; only one may keep the name.
    el.dataset.made = own?.replace(/\sid\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+)/i, '')
      ?? `<${name}${[...node.attributes].filter((it) => !/^(id|style|contenteditable|data-(at|through|picked))$/.test(it.name)).map((it) => ` ${it.name}="${it.value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"`).join('')}>`;
    el.append(...inside);
    return [el];
  }
  function sync(el) {
    const node = twin.get(el);
    if (file.raw(node)) return;
    if (foreign.has(el)) { for (const it of kids(node)) if (live.has(it)) sync(live.get(it)); return; }
    const now = [...el.childNodes].flatMap(take);
    // What nobody sees was not meant when the words around it were deleted.
    const unseen = [...node.children].filter((it) => it.matches(UNSEEN) && !now.includes(it));
    node.replaceChildren(...now, ...unseen, ...[...node.childNodes].filter(isEnd));
  }
  pair(doc.body, file.tree);
  return { use, resting: () => Boolean(resting), take: () => sync(doc.body), other(records) { for (const { target } of records) { const el = target.nodeType === 1 ? target : target.parentElement; if (twin.has(el)) leave(el); } } };
}

/** What the person writes, step by step. A step is what it changed on the screen and where the cursor was; taken back, it tells the way forth again. [other] is told what scripts change, [changed] that the person is done for a moment. */
function steps(doc, other, changed) {
  const back = [], forth = [], chosen = doc.getSelection(), cursor = () => [chosen.anchorNode, chosen.anchorOffset, chosen.focusNode, chosen.focusOffset];
  let now = null, aside = null, composing = false, timer = 0;
  // What changes between a key and its `input` is the browser's doing, so the person's; all else is a script's.
  const observer = new MutationObserver((records) => { if (now) now.changes.push(...records); else other(records); });
  observer.observe(doc.body, { childList: true, characterData: true, characterDataOldValue: true, subtree: true });
  const later = () => { clearTimeout(timer); timer = setTimeout(() => composing ? later() : changed(), 800); };
  const begin = (kind) => {
    other(observer.takeRecords());
    const mine = now = { kind, changes: [], at: cursor() };
    // No `input` comes when somebody stops the key.
    setTimeout(() => { if (now === mine) { now = null; other(mine.changes); } });
  };
  const end = () => {
    const step = now ?? { changes: [], at: cursor() }, last = back.at(-1), opened = aside;
    now = null;
    step.changes.push(...observer.takeRecords());
    // The line that opened for the cursor is a step, with all that was done in it, once something stands in it.
    if (opened) {
      const inside = step.changes.every((it) => opened.line.contains(it.target));
      opened.changes.push(...step.changes);
      if (composing || inside && !opened.line.textContent) return;
      Object.assign(step, opened);
    }
    later();
    if (!step.changes.length) return;
    forth.length = 0;
    // Letters written one after another are one step.
    if (!opened && last && step.kind === last.kind && /^(insert(Composition)?Text|deleteContentBackward)$/.test(step.kind)
      && (last.composing || Date.now() - last.time < 1000 && step.at.every((it, at) => it === last.end[at]))) {
      last.changes.push(...step.changes);
      Object.assign(step, { changes: last.changes, at: last.at });
      back.pop();
    }
    aside = null;
    back.push(Object.assign(step, { time: Date.now(), end: cursor(), composing }));
  };
  const revert = (changes) => {
    for (const { type, target, addedNodes, removedNodes, nextSibling, oldValue } of changes.reverse()) {
      if (type === 'characterData') { target.data = oldValue; continue; }
      for (const it of addedNodes) it.remove();
      for (const it of removedNodes) target.insertBefore(it, nextSibling?.parentNode === target ? nextSibling : null);
    }
    return observer.takeRecords();
  };
  const close = () => { other(observer.takeRecords()); if (aside) revert(aside.changes); aside = null; };
  const go = (from, to) => {
    const step = from.pop(), at = aside?.at ?? cursor();
    if (!step) return;
    close();
    to.push({ changes: revert(step.changes), at });
    const [node] = step.at;
    if (node) { chosen.setBaseAndExtent(...step.at); (node.nodeType === 1 ? node : node.parentElement).scrollIntoView({ block: 'nearest', behavior: 'instant' }); }
    later();
  };
  return {
    begin, close, undo: () => go(back, forth), redo: () => go(forth, back),
    end() { if (!now?.own) end(); },
    /** Does something of ours as one step, and tells what it answers: `false` means that nothing was done. */
    act(how) {
      // After the mouse the browser may take the cursor for something picked, and put in nothing.
      if (chosen.isCollapsed && chosen.type === 'Range') chosen.collapse(chosen.anchorNode, chosen.anchorOffset);
      begin();
      now.own = true;
      const made = how();
      if (made !== false) end(); else { observer.takeRecords(); now = null; }
      return made;
    },
    /** The line [how] opens for the cursor is no step, and on the screen only, until something is written in it. */
    open(how) {
      if (!aside?.line.contains(chosen.anchorNode)) close();
      other(observer.takeRecords());
      const was = aside, at = was?.at ?? cursor(), line = how(), changes = observer.takeRecords();
      if (!line) return false;
      aside = { line, changes, at };
      if (was) revert(was.changes);
      return true;
    },
    opened: () => aside,
    composes(yes) { composing = yes; if (yes) return; if (aside) end(); if (back.length) back.at(-1).composing = false; },
    stop: () => clearTimeout(timer),
  };
}

/**
 * The lines of a page, and its boxes: a table, a cell, a label in a drawing, a card, whatever has a ground or an edge of its own. Two rules hold. Keys that write leave the boxes alone: there are never
 * more of them, and no words get from one into another. Keys that move leave the words alone: where there is no line to go to, one opens for as long as the cursor is in it.
 * The browser knows neither: it makes a card, or a heading with the line under it, a second time, and pulls words out of their box.
 */
function lines(win) {
  const doc = win.document, chosen = doc.getSelection(), style = (el) => win.getComputedStyle(el), run = (name) => { doc.execCommand(name); };

  // What there is.
  const element = (node) => node.nodeType === 1 ? node : node.parentElement, bare = (part) => !part.textContent.trim() && !part.querySelector(THINGS);
  const framed = (el, edge) => {
    const { backgroundColor, backgroundImage, boxShadow, [edge]: width } = style(el);
    return width !== '0px' || backgroundImage !== 'none' || boxShadow !== 'none' || !/, 0\)$|^transparent$/.test(backgroundColor);
  };
  /** The paper the whole page is on, or the slide that is shown, looks like a box, and is none. */
  const paper = new Set(), look = () => {
    const words = (el) => el.checkVisibility() && el.innerText?.replace(/\s/g, '').length || 0, most = words(doc.body) * .95;
    paper.clear();
    for (let el = doc.body; el; el = [...el.children].find((it) => words(it) >= most)) paper.add(el);
  };
  look();
  const inline = (el) => /^(inline|contents)/.test(style(el).display);
  const boxed = (el) => !inline(el) && (el.matches('table,td,th,pre,blockquote,figure,details,text') || !paper.has(el) && !el.matches(HEADINGS + ',li') && framed(el, 'borderLeftWidth'));
  const boxOf = (node) => { for (let el = element(node); el !== doc.body; el = el.parentElement) if (boxed(el)) return el; };
  /** The line [node] is in: the first block around it. */
  const lineOf = (node) => { let el = element(node); while (inline(el) && el.parentElement.isContentEditable) el = el.parentElement; return el; };
  /** Whether [node] holds lines, so that what ends in it ends between two of them. */
  const between = (node) => node.nodeType === 1 && [...node.children].some((it) => !inline(it) && !it.matches(UNSEEN));
  /** An ordinary line, after which comes another. */
  const plain = (el) => el.matches('p') && !framed(el, 'borderWidth');
  /** Whether an item of a list holds more than this ordinary line. The browser would take it apart, with the boxes in it. */
  const inner = (line) => {
    const item = line.closest('li,dt,dd'), after = doc.createRange();
    if (!item || !plain(line)) return false;
    after.setStartAfter(line);
    after.setEndAfter(item.lastChild);
    return item !== line.parentElement || !bare(after.cloneContents());
  };
  const empty = () => { const line = doc.createElement('p'); line.append(doc.createElement('br')); return line; };

  // Where the cursor goes.
  const go = (node, at) => { chosen.collapse(node, at); element(node).scrollIntoView({ block: 'nearest', behavior: 'instant' }); };
  /** Whether there are words yet, to the right or to the left, before anything else comes. */
  const among = (right) => { const { anchorNode: { nodeType, data }, anchorOffset: at } = chosen; return nodeType === 3 && Boolean((right ? data.slice(at) : data.slice(0, at)).trim()); };
  /** What the cursor stands right beside, in no line. The browser has it so beside a table. */
  const beside = () => {
    const { anchorNode: el, anchorOffset: at } = chosen;
    return el?.nodeType === 1 && chosen.isCollapsed ? [el.childNodes[at - 1], el.childNodes[at]].find((it) => it?.nodeType === 1 && !inline(it) && style(it).display !== 'none') : undefined;
  };
  /** The next place in a line, to the right or to the left. */
  const ahead = (right) => {
    const place = () => [chosen.anchorNode, chosen.anchorOffset], same = (one, two) => one[0] === two[0] && one[1] === two[1], from = place();
    let to = from, was;
    do { was = to; chosen.modify('move', right ? 'right' : 'left', 'character'); to = place(); } while (beside() && !same(was, to));
    const there = !beside() && !same(from, to);
    chosen.collapse(...from);
    return there ? to : null;
  };
  /** An empty line behind [box] or before it. Boxes side by side have no room between them. */
  const open = (box, behind) => {
    if (inline(box.parentElement) || box.parentElement.matches('table,thead,tbody,tfoot,tr,ul,ol,dl,p,a')) return null;
    const line = empty();
    box[behind ? 'after' : 'before'](line);
    const at = line.getBoundingClientRect(), edge = box.getBoundingClientRect();
    if (at.height && at.left < edge.right && at.right > edge.left && (behind ? at.top >= edge.bottom - 1 : at.bottom <= edge.top + 1)) { go(line, 0); return line; }
    line.remove();
    return null;
  };
  /** Out of the box, or the list, that the cursor is in or [near]; `false` when there is a line to go to, or nothing to leave. [side] tells of a box whether to go behind it, before it, or to stay. */
  const leave = (side, near) => {
    let out = Boolean(near);
    for (let box = near ?? element(chosen.anchorNode); box.parentElement?.isContentEditable; box = box.parentElement) {
      const behind = side(box);
      if (behind === undefined) return false;
      out ||= box.matches('ul,ol,dl') || boxed(box);
      if (!out) continue;
      let next = box;
      do next = next[behind ? 'nextElementSibling' : 'previousElementSibling']; while (next?.matches(UNSEEN));
      if (!near && next && (plain(next) || !behind && next.matches(HEADINGS))) return false;
      const line = open(box, behind);
      if (line) return line;
    }
    return false;
  };

  return {
    look, among,
    /** Enter: what follows the cursor goes into a line of its own, under a heading into an ordinary one; in a box the line only breaks. */
    enter() {
      if (!chosen.isCollapsed) this.erase();
      const line = lineOf(chosen.anchorNode), free = line.parentElement.isContentEditable, ours = line.matches(HEADINGS) || inner(line);
      if (free && !ours && (plain(line) || line.matches('li'))) return run('insertParagraph');
      if (!free || !ours) return run('insertLineBreak');
      const range = doc.createRange(), next = empty();
      range.selectNodeContents(line);
      range.setEnd(chosen.anchorNode, chosen.anchorOffset);
      // Before its first word a heading stays one, and moves down.
      if (bare(range.cloneContents())) return line.before(next);
      range.collapse(false);
      range.setEnd(line, line.childNodes.length);
      const rest = range.extractContents();
      if (!bare(rest)) next.replaceChildren(rest);
      line.after(next);
      go(next, 0);
    },
    /** A key that deletes, to the right or to the left, where a line ends. Of two lines an empty one goes; two of one box become one, which the browser does; two of two boxes stay, and so does one that has none beside it, unless a list lets it go. */
    join(right) {
      if (among(right)) return false;
      const to = ahead(right), here = lineOf(chosen.anchorNode), there = to && lineOf(to[0]);
      if (there ? there === here : here.closest('li')) return false;
      if (!there) return;
      let gone = [here, there].find(bare);
      if (gone && !gone.matches('li,td,th,dt,dd,summary,figcaption')) {
        for (let around; (around = gone.parentElement).childElementCount === 1 && bare(around) && !paper.has(around) && !around.matches('li,td,th'); ) gone = around;
        gone.remove();
        if (!here.isConnected) go(...to);
      } else if (boxOf(here) === boxOf(there)) return false;
    },
    /** The one picture that is picked, if it is one. */
    picked() {
      if (!chosen.rangeCount) return null;
      const { startContainer: from, startOffset: at, endContainer: to, endOffset: end } = chosen.getRangeAt(0), it = from.childNodes[at];
      return from === to && end === at + 1 && it?.matches?.(THINGS) ? it : null;
    },
    /** Whether what is picked begins in one box and ends in another, or ends between two lines: the browser would pull in the words beside it. Of a drawing it would leave a shape. */
    across() {
      const { startContainer: from, endContainer: to } = chosen.getRangeAt(0), table = element(from).closest('table'), picture = this.picked();
      if (picture) return picture.matches('svg');
      return between(from) || between(to) || boxOf(from) !== boxOf(to) && !(table && table === element(to).closest('table'));
    },
    /** Takes out what is picked. What is left of two boxes stays in each of them. */
    erase() {
      if (!this.across()) return run('delete');
      const range = chosen.getRangeAt(0), { startContainer: from, startOffset: at, endContainer: to, endOffset: end } = range, ends = [from, to].filter((it) => !between(it)), boxes = [boxOf(from), boxOf(to)], gone = [];
      // All that is picked as a whole goes; a table keeps its cells, a drawing its shapes, and the page what is not seen.
      const pick = (node) => {
        for (const [i, it] of [...node.childNodes].entries()) {
          if (!range.intersectsNode(it) || it.matches?.(UNSEEN)) continue;
          if (range.isPointInRange(node, i) && range.isPointInRange(node, i + 1) && !it.matches?.('thead,tbody,tfoot,tr,td,th,caption,summary') && !it.ownerSVGElement) gone.push(it); else pick(it);
        }
      };
      pick(range.commonAncestorContainer);
      for (const it of gone) { it.before(...it.querySelectorAll?.(UNSEEN) ?? []); it.remove(); }
      if (from.nodeType === 3) from.deleteData(at, from.length);
      if (to.nodeType === 3) to.deleteData(0, end);
      if (boxes[0] !== boxes[1]) for (const box of boxes) if (box && bare(box) && !box.matches('td,th,text')) box.remove();
      const left = ends.filter((it) => it.isConnected);
      for (const line of left.map(lineOf)) if (bare(line) && !line.querySelector('br')) line.append(line.closest('text') ? '\u200b' : doc.createElement('br'));
      if (left.length) chosen.collapse(left[0], left[0] === from ? at : 0);
      else { const line = empty(); range.insertNode(line); chosen.collapse(line, 0); }
    },
    /** What was copied: its words line by line, as they would be typed, or as [html] where the browser puts in well what there is of it. */
    paste(text, html) {
      if (!chosen.isCollapsed) this.erase();
      let line = lineOf(chosen.anchorNode);
      if (line.closest('text')) { doc.execCommand('insertText', false, text.replace(/\s+/g, ' ')); return; }
      const blocks = html?.querySelectorAll('p,blockquote,' + HEADINGS) ?? [], many = blocks.length > 1 || html?.querySelector('br,pre,ul,ol,table');
      if (many && line.matches(HEADINGS)) {
        this.enter();
        line = lineOf(chosen.anchorNode);
        if (line.matches(HEADINGS)) go(line = line.previousElementSibling, 0);
      }
      if (html && (many ? plain(line) && !inner(line) || line.matches('li,td,th') : !line.matches('pre'))) {
        if (!many) blocks[0]?.replaceWith(...blocks[0].childNodes);
        doc.execCommand('insertHTML', false, html.innerHTML);
      } else for (const [at, words] of text.split(/\r?\n/).entries()) { if (at) this.enter(); if (words) doc.execCommand('insertText', false, words); }
    },
    /** The [label] of a drawing that the cursor is in has no words left: it needs something to stand at. */
    hold(label) { label.replaceChildren('\u200b'); chosen.collapse(label.firstChild, 1); },
    /** An arrow, to the right or to the left. */
    move(right) {
      const to = ahead(right), line = leave((box) => to && box.contains(to[0]) ? undefined : right);
      if (!line && to) go(...to);
      return line;
    },
    /** A click at the height [y]: beside a box the browser can only put the cursor into it. */
    click(y) {
      const near = beside(), behind = chosen.anchorNode.childNodes[chosen.anchorOffset - 1] === near;
      return leave((box) => { const { top, bottom } = box.getBoundingClientRect(); return y > bottom ? true : y < top ? false : box === near ? behind : undefined; }, near);
    },
    /** The cursor has come to stand beside something otherwise. */
    settle() {
      const near = beside();
      return Boolean(near) && leave((box) => box === near ? chosen.anchorNode.childNodes[chosen.anchorOffset - 1] === near : undefined, near);
    },
  };
}

/** Makes [win], in which [file] is drawn, writable; [changed] is called when the person has typed. Returns what takes it all over into the file, and what lets the page itself be used or, again, be written in. */
function writable(win, file, changed) {
  const doc = win.document, chosen = doc.getSelection();
  doc.head.insertAdjacentHTML('beforeend', '<style>[contenteditable]{outline:0!important}:is(span[style],font):not([data-at]){all:unset!important}[data-picked]{outline:2px solid #4b8bf5!important;outline-offset:2px}'
    + '[data-editing] body,[data-editing] body *{-webkit-user-select:text!important;user-select:text!important;cursor:auto!important;caret-color:var(--caret,auto)!important}[data-editing] [data-through]{pointer-events:none!important}</style>');
  doc.body.contentEditable = 'true';
  doc.body.spellcheck = false;
  doc.execCommand('defaultParagraphSeparator', false, 'p');
  doc.execCommand('styleWithCSS', false, false);
  let mouse = false;
  const page = pairs(doc, file, (node) => step.opened()?.line === node), step = steps(doc, page.other, changed), line = lines(win);
  /** The cursor has moved: the line that opened for it goes, and where it stands in none one opens. */
  const settle = () => {
    if (!step.opened()?.line.contains(chosen.anchorNode)) step.close();
    if (!mouse) step.open(line.settle);
  };

  let label = null;
  // What is in a drawing does not tell itself whether it is written in.
  const open = (el) => (el.ownerSVGElement?.parentElement ?? el).isContentEditable, on = (type, heard) => win.addEventListener(type, (event) => { if (open(event.target)) heard(event); }, true);
  on('beforeinput', (event) => {
    const { inputType: kind } = event;
    if (kind.startsWith('history')) { event.preventDefault(); step[kind === 'historyUndo' ? 'undo' : 'redo'](); return; }
    settle();
    step.begin(kind);
    // A key pressed while a picture is picked would replace it.
    if (line.picked() && !kind.startsWith('delete')) return event.preventDefault();
    const { anchorNode: at } = chosen;
    label = (at?.nodeType === 1 ? at : at?.parentElement)?.closest('text');
    if (label && /^(insert(Paragraph|LineBreak)|format)/.test(kind)) return event.preventDefault();
    if (kind === 'insertParagraph') { event.preventDefault(); step.act(() => line.enter()); }
    else if (chosen.isCollapsed) {
      const opened = step.opened(), deletes = /^delete\w+(Back|For)ward$/.test(kind);
      if (opened && deletes) { step.close(); chosen.setBaseAndExtent(...opened.at); }
      else if (!deletes || step.act(() => line.join(kind.endsWith('Forward'))) === false) return step.begin(kind);
      event.preventDefault();
    }
    else if (/^(delete|insertText$|insertLineBreak$)/.test(kind) && line.across()) { step.act(() => line.erase()); if (kind.startsWith('delete')) event.preventDefault(); else step.begin(kind); }
  });
  on('input', () => {
    // A line break in a drawing, or something bold, would end it where the file is read.
    for (const it of doc.querySelectorAll('svg :is(br,b,i,u):not([data-at],foreignObject *)')) it.replaceWith(...it.childNodes);
    if (label?.isConnected && !label.textContent) line.hold(label);
    step.end();
  });
  on('compositionend', () => step.composes(false));
  const key = (event) => {
    const { key: name, shiftKey, altKey } = event, held = event.ctrlKey || event.metaKey;
    if (event.isComposing || altKey) return;
    if (held && /^[zy]$/i.test(name)) { event.preventDefault(); step[shiftKey || /y/i.test(name) ? 'redo' : 'undo'](); }
    if (!held && !shiftKey && /^Arrow(Left|Right)$/.test(name) && chosen.rangeCount && chosen.isCollapsed && !line.among(name === 'ArrowRight')) { event.preventDefault(); step.open(() => line.move(name === 'ArrowRight')); }
  };
  win['html-notebook'] = (event) => {
    const { type, target } = event, el = target.nodeType === 1 ? target : target.parentElement ?? doc.body;
    // A link leads nowhere: this page would be gone. While the page is used it may lead to a place in it.
    const to = type === 'click' ? el.closest('a[href]')?.getAttribute('href') : undefined;
    if (to !== undefined) event.preventDefault();
    if (page.resting()) { if (to?.startsWith('#')) win.location.hash = to; return; }
    if (/^(mousedown|click|key)/.test(type)) mouse = type === 'mousedown';
    if (type.startsWith('key')) { if (event.key !== 'Escape' && target.isContentEditable) { event.stopImmediatePropagation(); if (type === 'keydown') key(event); } return; }
    // What the browser itself does stays: the cursor, picking words, its menu, scrolling.
    event.stopImmediatePropagation();
    // Dragged, words and pictures would go out of their box.
    if (type === 'dragstart') return event.preventDefault();
    // Pressed beside the body on what is picked, the mouse would leave the keys to nobody.
    if (type === 'mouseup' && doc.activeElement === doc.body) doc.body.focus({ preventScroll: true });
    if (bar.contains(el)) { if (type === 'mousedown') event.preventDefault(); else if (type === 'click') step.act(() => { doc.execCommand(el.value); }); return; }
    if (type !== 'click') return;
    // The words in a drawing are words; anything else of it is the drawing.
    const thing = !el.closest('text,foreignObject') && open(el) && el.closest(THINGS);
    if (thing) { chosen.removeAllRanges(); const range = doc.createRange(); range.selectNode(thing); chosen.addRange(range); }
    else if ((el.isContentEditable || el === doc.documentElement) && chosen.rangeCount && chosen.isCollapsed) step.open(() => line.click(event.clientY));
  };
  // Something empty laid over words or pictures, to be clicked, is reached through.
  win.addEventListener('mouseover', ({ target: el, clientX, clientY }) => {
    if (!page.resting() && !el.textContent.trim() && !el.closest(THINGS) && doc.elementsFromPoint(clientX, clientY).some((it) => !it.contains(el) && (it.textContent.trim() || it.matches(THINGS)))) el.dataset.through = '';
  }, true);
  on('paste', (event) => {
    event.preventDefault();
    const html = event.clipboardData.getData('text/html'), { body } = new DOMParser().parseFromString(html.replace(/<!--.*?-->|<!\[.*?>/gs, ''), 'text/html'), blocks = 'p,div,ul,ol,li,table,tr,td,th,pre,blockquote,h1,h2,h3,h4,h5,h6';
    body.querySelectorAll(UNSEEN + ',img,svg,iframe,object,button,input,select,textarea,.Apple-interchange-newline').forEach((it) => it.remove());
    for (const it of [...body.querySelectorAll('*')].reverse()) {
      for (const { name, value } of [...it.attributes]) if (!/^(colspan|rowspan)$/.test(name) && !(name === 'href' && /^https?:/i.test(value))) it.removeAttribute(name);
      if (it.localName !== 'div' && WORDS.has(SAME[it.localName] ?? it.localName)) continue;
      // What is a line by itself is one here; of anything else only what is in it is wanted.
      const line = it.matches('div,dt,dd,section,article,header,footer,main,address,figcaption,summary') && !it.querySelector(blocks) ? doc.createElement('p') : null;
      line?.append(...it.childNodes);
      it.replaceWith(...line ? [line] : it.childNodes);
    }
    step.act(() => line.paste(event.clipboardData.getData('text/plain').replace(/[\r\n]+$/, ''), html ? body : null));
  });
  // The one key that types without a `beforeinput` to be stopped: what is picked over two boxes is taken out before it.
  on('compositionstart', () => { if (!chosen.isCollapsed && line.across()) step.act(() => line.erase()); step.composes(true); });

  // What is picked shows it: a picture by a frame around it, words by two buttons above them.
  const bar = doc.createElement('div');
  bar.style.cssText = 'all:initial;position:fixed;z-index:2147483647;display:none;padding:3px;border-radius:8px;background:#222;box-shadow:0 2px 10px #0005';
  for (const [label, command, title] of [['B', 'bold', t('Bold', '加粗')], ['I', 'italic', t('Italic', '斜体')]]) {
    const button = doc.createElement('button');
    Object.assign(button, { textContent: label, title, value: command });
    button.style.cssText = 'all:unset;cursor:pointer;color:#fff;font:600 13px system-ui;padding:4px 9px';
    bar.append(button);
  }
  doc.documentElement.append(bar);
  let picked = null;
  const show = () => {
    const range = chosen.rangeCount ? chosen.getRangeAt(0) : null;
    picked?.removeAttribute('data-picked');
    picked = line.picked();
    picked?.setAttribute('data-picked', '');
    // The browser gives the cursor the colour set for the words, which is not always the one they are seen in: none at all where a picture or a gradient fills them.
    const at = chosen.anchorNode?.nodeType === 3 ? chosen.anchorNode.parentElement : chosen.anchorNode;
    if (at?.nodeType === 1) { const { fill, webkitTextFillColor } = win.getComputedStyle(at), seen = at.closest('text') ? fill : webkitTextFillColor; doc.documentElement.style.setProperty('--caret', /^rgb\(|^#/.test(seen) ? seen : '#4b8bf5'); }
    const words = !picked && chosen.toString().trim() && (range.commonAncestorContainer.isContentEditable ?? range.commonAncestorContainer.parentElement.isContentEditable);
    bar.style.display = words ? 'flex' : 'none';
    if (!words) return;
    const { left, top, bottom } = range.getBoundingClientRect();
    bar.style.left = Math.max(4, Math.min(left, win.innerWidth - bar.offsetWidth - 4)) + 'px';
    bar.style.top = (top > bar.offsetHeight + 8 ? top - bar.offsetHeight - 6 : bottom + 6) + 'px';
  };
  doc.addEventListener('selectionchange', () => { settle(); show(); });
  doc.addEventListener('scroll', show, { passive: true, capture: true });
  return { take: () => { step.stop(); page.take(); }, use() { const used = page.use(); line.look(); return used; } };
}

let view = null;

/** Turns writing on, and off again. [ask] asks the program for this page, [says] is what the bar says. */
export async function edit({ button, says, ask, t: say }) {
  t = say;
  if (view) return finish(button, says);
  const { source, says: problem } = await ask('open');
  if (source === undefined) { says.value = problem; return; }
  const file = read(source);
  if (file.write() !== source) { says.value = t('Some HTML in this page is incomplete; have an agent fix it', '这个页面有一处没有写完整，请让 agent 改'); return; }

  says.value = '';
  const frame = document.createElement('iframe'), above = button.getRootNode().host.offsetHeight;
  frame.style.cssText = `position:fixed;inset:${above}px 0 0;width:100%;height:calc(100% - ${above}px);border:0;background:Canvas;z-index:2147483646`;
  frame.srcdoc = '<!doctype html>' + FIRST + file.html;
  await new Promise((done) => { frame.onload = done; document.documentElement.append(frame); });
  const win = frame.contentWindow, clicked = getSelection().rangeCount ? getSelection().getRangeAt(0).getBoundingClientRect() : null;
  win.scrollTo(0, scrollY);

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
      if (view.failed) { says.value = t('Not saved: ', '没有保存：') + answer.says + t('. What you wrote is still on the screen', '。你写的还在屏幕上'); return; }
      mine = text;
      // Said for as long as the page is written in: what gave way was somebody's work.
      view.lost ||= answer.lost;
      if (!left) says.value = view.lost ? t('Saved. The same words were changed elsewhere too; yours were kept', '已保存。别处同时改了同一处，留下的是你写的') : t('Saved', '已保存');
    });
  };
  const { take, use } = writable(win, file, save);
  const leave = (event) => { save(); if (left) event.preventDefault(); }, escaped = (event) => { if (event.key === 'Escape') finish(button, says); };
  // Only a page that does something itself needs a way to have it do so; one that is seen, for there is not everywhere a key to hold.
  const using = document.createElement('button');
  using.className = 'use';
  using.textContent = t('Use page', '操作网页');
  using.title = t('Have clicks and keys work the page itself, to turn a slide for instance', '让点击和按键去操作网页本身，比如翻到下一页');
  using.onclick = () => { const used = use(); using.textContent = used ? t('Write on', '继续改字') : t('Use page', '操作网页'); says.value = used ? t('Using the page', '正在操作网页') : t('Editing', '编辑中'); win.focus(); };
  if (/<script|\son[a-z]+\s*=/i.test(source)) button.before(using);
  view = { frame, save, saved: () => saving, close() { frame.remove(); using.remove(); removeEventListener('beforeunload', leave); removeEventListener('blur', save); removeEventListener('keydown', escaped, true); } };
  // The words of the last second are not kept yet.
  addEventListener('beforeunload', leave);
  for (const it of [win, window]) { it.addEventListener('blur', save); it.addEventListener('keydown', escaped, true); }

  // The cursor goes where the person last clicked while reading.
  win.focus();
  const at = clicked && win.document.caretRangeFromPoint?.(clicked.left, clicked.top + clicked.height / 2 - above);
  if (at) { at.startContainer.parentElement.closest('[contenteditable="true"]')?.focus({ preventScroll: true }); win.getSelection().collapse(at.startContainer, at.startOffset); }
  button.className = 'done';
  button.textContent = t('Done', '完成');
  says.value = t('Editing', '编辑中');
}

async function finish(button, says) {
  view.save();
  await view.saved();
  // What is not kept stays on the screen, where it can still be written in.
  if (view.failed) return;
  const { text, lost, frame, close } = view;
  if (text !== undefined) scrollTo(0, frame.contentWindow.scrollY);
  close();
  view = null;
  button.className = 'edit';
  button.textContent = t('Edit', '编辑');
  // What is read from here on is the file.
  if (text !== undefined) { history.replaceState(lost ? says.value : null, ''); location.reload(); } else says.value = '';
}
