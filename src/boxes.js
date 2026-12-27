// A page on the screen is words the person writes in and what a program made of them. Which is which
// is found out, never marked: what the screen shows is compared with what the page says. The words go
// back into the source by the number of the element they are in; the rest never reaches it.
// The other half is `write` in edit.js.

/** No words of the page's own to type in: shown as it is, picked whole. */
const THINGS = 'img,svg,math,picture,audio,video,canvas,iframe,object,embed,input,select,textarea,hr';
/** Authored, but nothing to look at. */
const HIDDEN = 'script,style,template,noscript,link,meta,base,title';

/**
 * [source] as a document to draw, its elements numbered; `given` is what [boxEditor] needs to know about
 * it. What is drawn without `plain` goes through a filter: what that would drop is put in a wrapper of its own.
 * [plain] when it is drawn by the browser alone, with no filter.
 */
export function prepareBoxes(source, plain = false) {
  const doc = new DOMParser().parseFromString(source, 'text/html');
  const all = [...doc.querySelectorAll('*')];
  const scripted = doc.querySelector('script') !== null, page = plain || scripted;
  const number = new Map(all.map((element, index) => [element, index]));
  const comments = [];
  const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_COMMENT);
  while (walker.nextNode()) comments.push(walker.currentNode);
  all.forEach((element, index) => element.setAttribute('data-n', index));
  const wrap = (node, name, value, hidden) => {
    // Between rows and cells only rows and cells may stand: such a table is picked whole.
    const parent = node.parentElement;
    if (parent.matches('table,thead,tbody,tfoot,tr,colgroup')) {
      if (name === 'data-k') wrap(parent.closest('table'), 'data-k', number.get(parent.closest('table')), false);
      return;
    }
    if (parent.closest('x-keep')) return;
    const keep = doc.createElement('x-keep');
    keep.setAttribute(name, value);
    node.replaceWith(keep);
    if (hidden) keep.hidden = true;
    else keep.append(node);
  };
  const things = page ? THINGS : THINGS + ',button';
  if (!page) {
    for (const node of doc.body.querySelectorAll(things)) if (!node.parentElement.closest(things)) wrap(node, 'data-k', number.get(node), false);
    for (const node of doc.body.querySelectorAll(HIDDEN)) if (!node.parentElement.closest(things)) wrap(node, 'data-k', number.get(node), true);
    // A tag nobody knows is not drawn, so typing next to it would lose it.
    for (const node of doc.body.querySelectorAll('*')) if (node instanceof HTMLUnknownElement) wrap(node, 'data-k', number.get(node), false);
  }
  comments.forEach((node, index) => {
    node.data = 'c' + index;
    if (!page && doc.body.contains(node) && !node.parentElement.closest(things + ',' + HIDDEN)) wrap(node, 'data-c', index, true);
  });
  const html = '<!doctype html>\n' + doc.documentElement.outerHTML;
  return {page: scripted, html, given: {page, html, count: all.length, things, hidden: HIDDEN}};
}

/**
 * Makes the words of [win]'s document writable. What the page says is kept apart from the screen, as a
 * draft that starts as the source and that only the person's typing changes. A script may draw, sort and
 * count as it likes: where the screen says something else than the draft, a program wrote it, so nobody
 * types there and none of it reaches the page. Self-contained: for a page it is sent into the frame as text.
 * [tell] hears {boxes} to save, by number, {typing} and {note} for an annotation. With `all`, reading and writing
 * are apart: `write(on)` turns on all that can be written in at once, where a link is only words, and nothing else shows.
 */
export function boxEditor(win, given, tell) {
  const t = (en, zh) => win.navigator.language.startsWith('zh') ? zh : en;
  const doc = win.document;
  const LAID = '.text-table-scroll';
  const DRAWN = 'x-drawn';
  const ROWS = 'thead,tbody,tfoot,tr,colgroup,col';
  const LEAF = given.things + ',' + given.hidden + ',x-keep';

  // ---- the draft: each element's words, comments and elements, by name ----

  /** What is in [el]: t and words, c and the number of a comment, k and that of something wrapped, e and an element's name. */
  function parts(el, name) {
    const found = [];
    const say = text => {
      if (found.at(-1)?.[0] === 't') found[found.length - 1] += text;
      else if (text) found.push('t' + text);
    };
    const add = node => {
      if (node.nodeType === 3) say(node.data);
      // A listing's lines are only text.
      else if (node.localName === 'br' && node.dataset.n === undefined && el.closest('pre')) say('\n');
      else if (node.nodeType === 8) { if (/^c\d+$/.test(node.data)) found.push(node.data); }
      else if (node.nodeType !== 1 || !given.page && node.matches(DRAWN)) { /* The program's own. */ }
      // The program lays one thing around words, the frame a wide table scrolls in.
      else if (!given.page && node.matches(LAID)) node.childNodes.forEach(add);
      else if (node.localName === 'x-keep') found.push(node.dataset.k ? 'k' + node.dataset.k : 'c' + node.dataset.c);
      else found.push('e' + name(node));
    };
    el.childNodes.forEach(add);
    return found;
  }
  const equal = (one, other) => one.length === other.length && one.every((part, index) => part === other[index]);
  const bare = own => own.map(part => part[0] === 't' ? part.replace(/\s+/g, '') : part).filter(part => part !== 't');
  /** Spaces apart: nobody has written anything when only they differ. */
  const same = (one, other) => equal(bare(one), bare(other));

  /**
   * [now] with the spaces of the source, [then], wherever nobody typed: around a letter that is typed the browser
   * turns spaces into fixed ones and drops line breaks that do not show.
   */
  function settle(then, now) {
    const slots = own => own.reduce((all, part) => { if (part[0] === 't') all.words[all.words.length - 1] += part.slice(1); else { all.marks.push(part); all.words.push(''); } return all; }, {words: [''], marks: []});
    const tokens = text => text.match(/\s+|\S+/g) ?? [];
    const alike = (was, is) => was === is || /^\s/.test(was) && /^\s/.test(is) && (was.includes('\n') || was.replaceAll('\u00a0', ' ') === is.replaceAll('\u00a0', ' '));
    function blend(was, is) {
      const old = tokens(was), next = tokens(is);
      if (old.at(-1)?.includes('\n') && !/\s$/.test(is)) next.push(old.at(-1));
      if (old.length > 1 && old[0].includes('\n') && !/^\s/.test(is)) next.unshift(old[0]);
      let head = 0, tail = 0;
      while (head < Math.min(old.length, next.length) && alike(old[head], next[head])) head++;
      while (tail < Math.min(old.length, next.length) - head && alike(old.at(-1 - tail), next.at(-1 - tail))) tail++;
      return [...old.slice(0, head), ...next.slice(head, next.length - tail).map(loose), ...old.slice(old.length - tail)].join('');
    }
    const loose = (token, index, all) => token === '\u00a0' && all.length > 1 && index && index < all.length - 1 ? ' ' : token;
    const old = slots(then), next = slots(now);
    let head = 0, tail = 0;
    while (head < Math.min(old.marks.length, next.marks.length) && old.marks[head] === next.marks[head]) head++;
    while (tail < Math.min(old.marks.length, next.marks.length) - head && old.marks.at(-1 - tail) === next.marks.at(-1 - tail)) tail++;
    const even = old.marks.length === next.marks.length && head + tail === old.marks.length;
    const words = next.words.map((text, index) => {
      const after = next.words.length - 1 - index;
      if (even || index < head) return blend(old.words[index], text);
      if (after < tail) return blend(old.words.at(-1 - after), text);
      // Next to something new, such as words just made bold, one fixed space is a space.
      return text.replace(/(^|\S)\u00a0(?=\S|$)/g, (found, before) => (before || index) && (before === found ? after : true) ? before + ' ' : found);
    });
    return words.flatMap((text, index) => [...text ? ['t' + text] : [], ...index < next.marks.length ? [next.marks[index]] : []]);
  }
  const first = new Map(), draft = new Map(), above = new Map(), tags = new Map();
  for (const el of new DOMParser().parseFromString(given.html, 'text/html').querySelectorAll('[data-n]')) {
    const n = el.dataset.n, own = parts(el, child => child.dataset.n);
    first.set(n, own);
    draft.set(n, own);
    above.set(n, el.parentElement?.closest('[data-n]')?.dataset.n);
    tags.set(n, [el.localName, ' data-n="' + n + '"']);
  }
  const root = doc.body.dataset.n;

  // ---- which element on the screen is which in the draft ----

  const names = new WeakMap(), live = new Map();
  /**
   * The name of [el] in the draft. A second one of the same number is a script's copy; and one of another kind is
   * something else: taking bold away, the browser puts a span with all its attributes in its place.
   */
  function nameOf(el) {
    if (names.has(el)) return names.get(el);
    const n = el.dataset?.n;
    if (n === undefined || !draft.has(n) || tags.get(n)[0] !== el.localName || live.get(n)?.isConnected) return undefined;
    names.set(el, n);
    live.set(n, el);
    return n;
  }
  /** Those that say something else than the draft. */
  const strange = new WeakSet();
  function check(el) {
    const name = nameOf(el);
    if (name === undefined || el.matches(LEAF)) return;
    if (same(parts(el, nameOf), draft.get(name))) strange.delete(el);
    else strange.add(el);
  }
  const ours = el => nameOf(el) !== undefined && !strange.has(el);

  const open = new Set();
  /** Within a place that is typed in, what is not the page's own words is out of reach. */
  function hold(region) {
    for (const el of region.querySelectorAll('*')) {
      if (el.parentElement !== region && el.parentElement.closest('[contenteditable="false"]')) continue;
      if (el.matches(LEAF) || !el.matches(LAID) && !ours(el)) el.contentEditable = 'false';
      else if (el.getAttribute('contenteditable') === 'false') el.removeAttribute('contenteditable');
    }
  }
  const elementsOf = records => new Set(records.flatMap(({target, addedNodes}) => [target.nodeType === 1 ? target : target.parentElement,
    ...[...addedNodes].flatMap(node => node.nodeType === 1 ? [node, ...node.querySelectorAll('*')] : [])]).filter(Boolean));
  /** Something else than typing changed the screen. */
  function look(records) {
    if (!records.length) return;
    const changed = elementsOf(records);
    changed.forEach(check);
    for (const region of open) if ([...changed].some(el => region.contains(el))) hold(region);
  }
  let made = 0;
  /** The person's typing did. */
  function learn(records) {
    const changed = [...elementsOf(records)].filter(el => el.isConnected && !el.closest('x-keep'));
    const fresh = changed.filter(el => nameOf(el) === undefined && !el.matches(LAID + ',' + DRAWN) && records.some(({addedNodes}) => [...addedNodes].some(node => node.contains(el))));
    for (const el of fresh) {
      const name = 'u' + ++made;
      names.set(el, name);
      const holder = doc.createElement('i');
      for (const key of ['href', 'colspan', 'rowspan', ...tags.get(el.dataset.n)?.[0] === el.localName ? ['data-n'] : []]) if (el.hasAttribute(key)) holder.setAttribute(key, el.getAttribute(key));
      tags.set(name, [el.localName, holder.outerHTML.slice(2, -5)]);
    }
    for (const el of changed) {
      if (!ours(el) || el.matches(LEAF)) continue;
      const name = nameOf(el), then = draft.get(name) ?? [];
      let now = parts(el, nameOf).filter(part => part !== 'eundefined');
      // A comment the drawing had no place for stays.
      now.unshift(...then.filter(part => part[0] === 'c' && !now.includes(part)));
      if (!el.closest('pre')) now = settle(first.get(name) ?? [], now);
      draft.set(name, first.has(name) && equal(now, first.get(name)) ? first.get(name) : now);
    }
  }
  /**
   * What changed since a key was pressed, until its `input` is heard: the browser's doing, so the person's. Whoever hears
   * `input` before this page does (Orca, an extension) lets the observer report too early.
   */
  let pressed = null;
  const observer = new MutationObserver(records => { if (pressed) pressed.push(...records); else look(records); });
  doc.querySelectorAll('[data-n]').forEach(check);
  observer.observe(doc.body, {childList: true, characterData: true, subtree: true});

  // ---- saving ----

  const keep = (kind, number) => '<x-keep data-' + kind + '="' + number + '"></x-keep>';
  const touched = name => draft.get(name) !== first.get(name) || draft.get(name).some(part => part[0] === 'e' && touched(part.slice(1)));
  function written(part) {
    const rest = part.slice(1);
    if (part[0] === 't') return rest.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    if (part[0] !== 'e') return keep(part[0], rest);
    if (first.has(rest) && !touched(rest)) return keep('k', rest);
    const [tag, attributes] = tags.get(rest);
    return '<' + tag + attributes + '>' + (tag === 'br' ? '' : draft.get(rest).map(written).join('') + '</' + tag + '>');
  }
  const wide = new Set();
  /** The innermost elements that hold every change, with what they say now. One once saved is told again. */
  function changes() {
    const found = {};
    const walk = name => {
      if (first.has(name) && (draft.get(name) !== first.get(name) || wide.has(name))) found[name] = draft.get(name).map(written).join('');
      else for (const part of draft.get(name)) if (part[0] === 'e') walk(part.slice(1));
    };
    walk(root);
    const within = (n, box) => { for (let up = above.get(n); up !== undefined; up = above.get(up)) if (up === box) return true; return false; };
    // Something moved here from elsewhere can only be told together with where it was.
    const moved = Object.entries(found).find(([box, html]) => box !== root && [...html.matchAll(/ data-[kn]="(\d+)"/g)].some(([, n]) => !within(n, box)));
    if (!moved) return found;
    wide.add(above.get(moved[0]));
    return changes();
  }
  let timer = 0, last = '{}';
  function send() {
    clearTimeout(timer);
    const boxes = changes(), text = JSON.stringify(boxes);
    if (text === last) return;
    last = text;
    Object.keys(boxes).forEach(n => wide.add(n));
    tell({boxes});
  }

  // ---- typing ----

  for (const node of doc.querySelectorAll('x-keep')) node.contentEditable = 'false';
  const bar = doc.createElement('div');
  bar.hidden = true;
  bar.style.cssText = 'position:fixed;z-index:2147483000;display:flex;gap:2px;padding:3px;border-radius:8px;background:#222;box-shadow:0 2px 10px #0005';
  const style = doc.createElement('style');
  // A span the browser adds carries only looks, such as those of the paragraph its words came from; the page does not keep them.
  style.textContent = 'x-keep{display:contents}x-keep[hidden]{display:none}[data-box]:focus{outline:none}[data-box] span[style]:not([data-n]){all:unset!important}' +
    'x-keep[data-picked]>*,[data-picked]:not(x-keep){outline:2px solid #4b8bf5!important;outline-offset:2px}';
  doc.head.append(style);
  doc.documentElement.append(bar);

  /** Whether [el] and all in it says what the draft says. */
  const whole = el => ours(el) && !el.matches(given.hidden) && inner(el).every(child => child.matches(given.things + ',x-keep') || whole(child));
  const inner = el => [...el.children].flatMap(child => given.page ? [child] : child.matches(LAID) ? inner(child) : child.matches(DRAWN) ? [] : [child]);
  const worded = el => draft.get(nameOf(el)).some(part => part[0] === 't' && /\S/.test(part.slice(1)));
  /** The largest place around [node] that can be typed in, or null where a program wrote. */
  function regionOf(node) {
    const at = node.nodeType === 1 ? node : node.parentElement;
    if (!given.editable || !at || !doc.body.contains(at) || at.closest(LEAF)) return null;
    let found = null;
    for (let up = at; up !== doc.documentElement; up = up.parentElement) {
      if (!given.page && up.matches(LAID)) continue;
      if (!ours(up)) break;
      if (!up.matches(ROWS) && (worded(up) || whole(up))) found = up;
    }
    return found;
  }
  function start(region) {
    if (!region) return false;
    if (region.isContentEditable) return true;
    region.contentEditable = 'true';
    region.spellcheck = false;
    region.setAttribute('data-box', '');
    open.add(region);
    hold(region);
    doc.execCommand('defaultParagraphSeparator', false, 'p');
    doc.execCommand('styleWithCSS', false, false);
    return true;
  }
  const typed = node => [...open].some(region => region.contains(node));
  function command(name, value) {
    look(observer.takeRecords());
    doc.execCommand(name, false, value);
  }

  let picked = null;
  function pick(thing) {
    picked?.removeAttribute('data-picked');
    picked = thing;
    if (!thing) return;
    thing.setAttribute('data-picked', '');
    const range = doc.createRange();
    range.selectNode(thing);
    doc.getSelection().removeAllRanges();
    doc.getSelection().addRange(range);
  }
  const ACTS = 'button,input,select,textarea,a,audio,video,summary,label,[role="button"],[role="tab"]';
  /** A click here already does something: a second one is for typing. */
  const acts = at => at.closest(ACTS) && !(given.all && at.closest('a')) || given.page && !given.all && win.getComputedStyle(at).cursor === 'pointer';
  doc.addEventListener('click', event => {
    const at = event.target.nodeType === 1 ? event.target : event.target.parentElement;
    if (!at || bar.contains(at) || given.all && !given.editable) return;
    const thing = at.closest('x-keep') ?? at.closest(given.things);
    if (thing) { if (!acts(at)) { pick(thing); place(); } return; }
    pick(null);
    if (acts(at) || at.isContentEditable || !doc.getSelection().isCollapsed) return;
    const caret = doc.caretRangeFromPoint(event.clientX, event.clientY);
    const region = regionOf(at);
    if (!start(region)) return;
    region.focus({preventScroll: true});
    if (caret && region.contains(caret.startContainer)) {
      doc.getSelection().removeAllRanges();
      doc.getSelection().addRange(caret);
    }
  });
  doc.addEventListener('dblclick', event => {
    const at = event.target.nodeType === 1 ? event.target : event.target.parentElement;
    if (!at || bar.contains(at) || !acts(at) || given.all && !given.editable) return;
    const region = regionOf(at);
    if (!start(region)) return;
    const range = doc.createRange();
    range.selectNodeContents(at);
    region.focus({preventScroll: true});
    doc.getSelection().removeAllRanges();
    doc.getSelection().addRange(range);
  });
  // Drawing the page again would take the cursor away, so the host waits for a pause.
  let pause = 0;
  const typing = on => {
    clearTimeout(pause);
    if (on !== Boolean(pause)) tell({typing: on});
    pause = on ? setTimeout(() => typing(false), 8000) : 0;
  };
  win.addEventListener('keydown', event => {
    if (!typed(event.target)) return;
    // The page's own keys are for reading it.
    if (given.page) event.stopImmediatePropagation();
    if (!event.target.closest('button') || ![' ', 'Enter'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === ' ') command('insertText', ' ');
  }, true);
  let composing = false;
  doc.addEventListener('compositionstart', () => { composing = true; });
  doc.addEventListener('compositionend', () => { composing = false; });
  // As early as can be, so that what lies between these two is the browser's doing and nobody else's.
  win.addEventListener('beforeinput', event => {
    look(observer.takeRecords());
    if (!typed(event.target)) return;
    const mine = pressed = [];
    // No `input` comes when somebody stops the key.
    setTimeout(() => { if (pressed === mine) { pressed = null; look(mine); } });
    // A key pressed while a picture is picked would replace it.
    if (picked && !event.inputType.startsWith('delete') && !event.inputType.startsWith('history')) event.preventDefault();
    const at = doc.getSelection().anchorNode;
    if (event.inputType === 'insertParagraph' && (at?.nodeType === 1 ? at : at?.parentElement)?.closest('pre')) {
      event.preventDefault();
      command('insertLineBreak');
    }
  }, true);
  win.addEventListener('input', event => {
    const records = [...pressed ?? [], ...observer.takeRecords()];
    pressed = null;
    if (!typed(event.target)) { look(records); return; }
    learn(records);
    typing(true);
    clearTimeout(timer);
    const later = () => { timer = setTimeout(() => composing ? later() : send(), given.wait); };
    later();
  }, true);
  doc.addEventListener('focusout', event => { if (typed(event.target)) { send(); if (pause) typing(false); } });
  doc.addEventListener('paste', event => {
    if (!typed(event.target)) return;
    event.preventDefault();
    if (picked) return;
    const html = event.clipboardData.getData('text/html');
    if (!html) { command('insertText', event.clipboardData.getData('text/plain')); return; }
    const from = new DOMParser().parseFromString(html, 'text/html');
    from.querySelectorAll('script,style,template,title,x-keep,img,svg,iframe,object,button,input,select,textarea').forEach(node => node.remove());
    for (const node of from.body.querySelectorAll('*'))
      for (const {name} of [...node.attributes]) if (!['href', 'colspan', 'rowspan'].includes(name)) node.removeAttribute(name);
    from.body.querySelectorAll('span,font,section,article,main,o\\:p').forEach(node => node.replaceWith(...node.childNodes));
    command('insertHTML', from.body.innerHTML.trim());
  });
  win.addEventListener('pagehide', send);

  const button = (label, title, run) => {
    const added = doc.createElement('button');
    added.type = 'button';
    added.textContent = label;
    added.title = title;
    added.style.cssText = 'all:unset;cursor:pointer;color:#fff;font:600 13px system-ui;padding:4px 9px;border-radius:5px';
    added.onmousedown = event => event.preventDefault();
    added.onclick = run;
    bar.append(added);
    return added;
  };
  const format = name => () => {
    const selection = doc.getSelection();
    const range = selection.rangeCount && selection.getRangeAt(0).cloneRange();
    const region = range && regionOf(range.commonAncestorContainer);
    if (!start(region)) return;
    region.focus({preventScroll: true});
    selection.removeAllRanges();
    selection.addRange(range);
    command(name);
  };
  const words = [button('B', t('Bold', '加粗'), format('bold')), button('I', t('Italic', '斜体'), format('italic'))];
  function place() {
    const selection = doc.getSelection();
    const writable = !picked && selection.rangeCount && regionOf(selection.getRangeAt(0).commonAncestorContainer) !== null;
    const shown = selection.rangeCount && !selection.isCollapsed && (picked || selection.toString().trim()) && (writable || !given.all);
    bar.hidden = !shown;
    bar.style.display = shown ? 'flex' : 'none';
    if (!shown) return;
    for (const each of words) { each.hidden = !writable; each.style.display = writable ? '' : 'none'; }
    const shape = ((picked?.localName === 'x-keep' ? picked.firstElementChild : picked) ?? selection.getRangeAt(0)).getBoundingClientRect();
    bar.style.left = Math.max(4, Math.min(shape.left, win.innerWidth - bar.offsetWidth - 4)) + 'px';
    bar.style.top = (shape.top > bar.offsetHeight + 8 ? shape.top - bar.offsetHeight - 6 : Math.min(win.innerHeight - bar.offsetHeight - 4, shape.bottom + 6)) + 'px';
  }
  doc.addEventListener('selectionchange', () => {
    const selection = doc.getSelection();
    if (picked && !(selection.rangeCount && selection.getRangeAt(0).intersectsNode(picked))) pick(null);
    place();
  });
  doc.addEventListener('scroll', place, {passive: true, capture: true});
  /** The largest places in [el] that can be typed in. */
  const places = el => regionOf(el) === el ? [el] : [...el.children].flatMap(places);
  function write(on) {
    given.editable = on;
    if (!on) {
      for (const region of open) { region.removeAttribute('contenteditable'); region.removeAttribute('data-box'); }
      open.clear();
      pick(null);
      return place();
    }
    // The cursor goes where the person last clicked while reading.
    const {anchorNode: at, anchorOffset: offset} = doc.getSelection();
    places(doc.body).forEach(start);
    const region = [...open].find(it => it.contains(at)) ?? [...open][0];
    region?.focus({preventScroll: true});
    if (region?.contains(at)) doc.getSelection().collapse(at, offset);
  }
  return {flush: send, write};
}
