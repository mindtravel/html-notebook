// Writing in a page. The file is drawn once more above the page, each of its elements numbered before any script runs. What the person
// types there is taken over into a tree of the file's own pieces, which, put together again, are the file: so nothing else in it changes,
// and nothing a script drew gets into it. The bar (nav.js) loads this when Edit is pressed; notebook.mjs writes the file.
/** Its first words in the bar's language. */
let t = (en) => en;

/** What typing and pasting may add. Anything richer is an agent's to write. */
const WORDS = new Set('p br strong em u s code pre blockquote a ul ol li h1 h2 h3 h4 h5 h6 table thead tbody tr td th sub sup mark'.split(' '));
const SAME = { b: 'strong', i: 'em', div: 'p', strike: 's', del: 's' };
const UNSEEN = 'script,style,template,noscript,link,meta,title', LINES = 'p,h1,h2,h3,h4,h5,h6,pre', THINGS = 'img,svg,picture,audio,video,canvas,iframe';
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
  return { tree, raw: (node) => pieces[node.getAttribute('data-at')]?.raw, write: () => source.slice(0, from) + inner(tree) + source.slice(to),
    html: source.slice(0, from) + (body ? '' : '<body>') + marked.replace(RegExp(`<!--${MARK}\\d+-->`, 'g'), '').replaceAll(MARK, '&') };
}
const words = (tree) => decode(tree.textContent).replace(/\s+/g, '');

/** Makes [win], in which [file] is drawn, writable; [changed] is called when the person has typed. Returns what takes it all over into the file, and what lets the page itself be used or, again, be written in. */
function writable(win, file, changed) {
  const doc = win.document, twin = new Map(), live = new Map(), was = new Map(), foreign = new Set();
  const numbered = new Map();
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
    if (same) here.forEach((it, at) => { if (it.nodeType === 3) was.set(it, there[at].data); });
    there.forEach((it, at) => {
      if (it.nodeType !== 1) return;
      const drawn = it.hasAttribute('data-at') ? numbered.get(it.getAttribute('data-at')) : here[at]?.localName === it.localName ? here[at] : null;
      if (drawn) pair(drawn, it);
    });
    if (!same) leave(el);
  }

  /** The words of a text as they go into the file: around what is typed the browser fixes spaces and drops line breaks that do not show. */
  function text(node) {
    const raw = was.get(node), old = raw === undefined ? '' : decode(raw);
    if (raw !== undefined && node.data === old) return raw;
    const now = node.data.replace(/(\S)\u00a0(?=\S)/g, '$1 ');
    const first = /^\s/.test(now) ? '' : old.match(/^(\s*\n\s*)?/)[0], last = /\s$/.test(now) ? '' : old.slice(first.length).match(/(\s*\n\s*)?$/)[0];
    const then = old.slice(first.length, old.length - last.length), most = Math.min(then.length, now.length), alike = (one, two) => one === two || !(one + two).trim();
    let head = 0, tail = 0;
    while (tail < most && alike(then.at(-1 - tail), now.at(-1 - tail))) tail++;
    while (head < most - tail && alike(then[head], now[head])) head++;
    return escape(first + then.slice(0, head) + now.slice(head, now.length - tail) + then.slice(then.length - tail) + last);
  }
  function take(node) {
    const { ownerDocument: made } = file.tree;
    if (node.nodeType === 3) return [made.createTextNode(text(node))];
    if (node.nodeType !== 1) return [made.createComment(node.data)];
    if (twin.has(node)) { sync(node); return [twin.get(node)]; }
    const copied = node.hasAttribute('data-at'), name = copied ? node.localName : SAME[node.localName] ?? node.localName, inside = [...node.childNodes].flatMap(take);
    if (!WORDS.has(name)) return inside;
    const el = made.createElement(name);
    // A paragraph split in two is the same one twice; only one may keep the name.
    el.dataset.made = `<${name}${[...node.attributes].filter((it) => !/^(id|data-(at|through|picked)|contenteditable)$/.test(it.name) && (copied || it.name !== 'style')).map((it) => ` ${it.name}="${it.value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"`).join('')}>`;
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

  doc.head.insertAdjacentHTML('beforeend', '<style>[contenteditable]{outline:0!important}span[style]:not([data-at]){all:unset!important}[data-picked]{outline:2px solid #4b8bf5!important;outline-offset:2px}'
    + '[data-editing] body,[data-editing] body *{-webkit-user-select:text!important;user-select:text!important;cursor:auto!important;caret-color:var(--caret,auto)!important}[data-editing] [data-through]{pointer-events:none!important}</style>');
  doc.body.contentEditable = 'true';
  doc.body.spellcheck = false;
  pair(doc.body, file.tree);
  doc.execCommand('defaultParagraphSeparator', false, 'p');
  doc.execCommand('styleWithCSS', false, false);

  // What changes between a key and its `input` is the browser's doing, so the person's; all else is a script's.
  let pressed = null, composing = false, timer = 0;
  const other = (records) => { for (const { target } of records) { const el = target.nodeType === 1 ? target : target.parentElement; if (twin.has(el)) leave(el); } };
  const observer = new MutationObserver((records) => { if (pressed) pressed.push(...records); else other(records); });
  observer.observe(doc.body, { childList: true, characterData: true, subtree: true });
  const later = () => { clearTimeout(timer); timer = setTimeout(() => composing ? later() : changed(), 800); };
  const on = (type, heard) => win.addEventListener(type, (event) => { if (event.target.isContentEditable) heard(event); }, true);
  on('beforeinput', (event) => {
    other(observer.takeRecords());
    const mine = pressed = [];
    // No `input` comes when somebody stops the key.
    setTimeout(() => { if (pressed === mine) { pressed = null; other(mine); } });
    // A key pressed while a picture is picked would replace it.
    if (picked && !/^(delete|history)/.test(event.inputType)) return event.preventDefault();
    const { anchorNode: at } = doc.getSelection(), el = at?.nodeType === 1 ? at : at?.parentElement;
    if (/^insert(Paragraph|LineBreak)/.test(event.inputType) && el?.closest('text')) return event.preventDefault();
    if (event.inputType === 'insertParagraph' && (el?.closest('pre') || event.target.matches(LINES))) { event.preventDefault(); doc.execCommand('insertLineBreak'); }
  });
  on('input', () => { observer.takeRecords(); pressed = null; later(); });
  on('compositionstart', () => { composing = true; });
  on('compositionend', () => { composing = false; });
  win['html-notebook'] = (event) => {
    const { type, target } = event, el = target.nodeType === 1 ? target : target.parentElement ?? doc.body;
    // A link leads nowhere: this page would be gone. While the page is used it may lead to a place in it.
    const to = type === 'click' ? el.closest('a[href]')?.getAttribute('href') : undefined;
    if (to !== undefined) event.preventDefault();
    if (resting) { if (to?.startsWith('#')) win.location.hash = to; return; }
    if (type.startsWith('key')) { if (event.key !== 'Escape' && target.isContentEditable) event.stopImmediatePropagation(); return; }
    // What the browser itself does stays: the cursor, picking words, its menu, scrolling.
    event.stopImmediatePropagation();
    if (bar.contains(el)) { if (type === 'mousedown') event.preventDefault(); else if (type === 'click') doc.execCommand(el.value); return; }
    // The words in a drawing are words; anything else of it is the drawing.
    const thing = type === 'click' && !el.closest('text,foreignObject') && (el.ownerSVGElement?.parentElement ?? el).isContentEditable && el.closest(THINGS);
    if (thing) { doc.getSelection().removeAllRanges(); const range = doc.createRange(); range.selectNode(thing); doc.getSelection().addRange(range); }
  };
  // Something empty laid over words or pictures, to be clicked, is reached through.
  win.addEventListener('mouseover', ({ target: el, clientX, clientY }) => {
    if (!resting && !el.textContent.trim() && !el.closest(THINGS) && doc.elementsFromPoint(clientX, clientY).some((it) => !it.contains(el) && (it.textContent.trim() || it.matches(THINGS)))) el.dataset.through = '';
  }, true);
  on('paste', (event) => {
    event.preventDefault();
    const html = event.clipboardData.getData('text/html');
    if (!html) return doc.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
    const { body } = new DOMParser().parseFromString(html, 'text/html');
    body.querySelectorAll(UNSEEN + ',img,svg,iframe,object,button,input,select,textarea').forEach((it) => it.remove());
    for (const it of body.querySelectorAll('*')) for (const { name, value } of [...it.attributes]) if (!/^(colspan|rowspan)$/.test(name) && !(name === 'href' && /^https?:/i.test(value))) it.removeAttribute(name);
    body.querySelectorAll('span,font,section,article,main').forEach((it) => it.replaceWith(...it.childNodes));
    doc.execCommand('insertHTML', false, body.innerHTML.trim());
  });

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
    const chosen = doc.getSelection(), range = chosen.rangeCount ? chosen.getRangeAt(0) : null, one = range?.startContainer.childNodes[range.startOffset];
    picked?.removeAttribute('data-picked');
    picked = range && range.startContainer === range.endContainer && range.endOffset === range.startOffset + 1 && one?.nodeType === 1 && one.matches(THINGS) ? one : null;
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
  doc.addEventListener('selectionchange', show);
  doc.addEventListener('scroll', show, { passive: true, capture: true });
  return { take: () => { clearTimeout(timer); sync(doc.body); }, use };
}

let view = null;

/** Turns writing on, and off again. [ask] asks the program for this page, [says] is what the bar says, [looks] what the bar gave a page without any of its own. */
export async function edit({ button, says, ask, looks, t: say }) {
  t = say;
  if (view) return finish(button, says);
  const { source, says: problem } = await ask('open');
  if (source === undefined) { says.value = problem; return; }
  const file = read(source);
  if (file.write() !== source) { says.value = t('Some HTML in this page is incomplete; have an agent fix it', '这个页面有一处没有写完整，请让 agent 改'); return; }

  says.value = '';
  const frame = document.createElement('iframe'), above = button.getRootNode().host.offsetHeight;
  frame.style.cssText = `position:fixed;inset:${above}px 0 0;width:100%;height:calc(100% - ${above}px);border:0;background:Canvas;z-index:2147483646`;
  frame.srcdoc = '<!doctype html>' + FIRST + looks + file.html;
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
