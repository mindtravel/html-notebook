// A page opened as a file, written in where it is read: the page stays the file, and the program beside the pages
// (notebook.mjs) keeps what is typed. The bar at its top (nav.js) loads this when Edit is pressed; boxes.js knows
// what a script wrote and what is the page's own.
import { boxEditor, prepareBoxes } from './boxes.js';

const t = (en, zh) => navigator.language.startsWith('zh') ? zh : en;

/** What typing and pasting may add. Anything richer is an AI's to write. */
const WORDS = new Set(('p br strong em u s code pre blockquote a ul ol li h1 h2 h3 h4 h5 h6 table thead tbody tr td th sub sup mark').split(' '));
const SAME = {b: 'strong', i: 'em', div: 'p', strike: 's', del: 's'};
const EMPTY = new Set('area base br col embed hr img input link meta source track wbr'.split(' '));
const LINK = /^(?:https?:\/\/|[^:/\\#][^:]*$)/i;
const INLINE = 'a,abbr,b,bdi,bdo,big,cite,code,del,dfn,em,font,i,img,ins,kbd,label,mark,q,s,samp,small,span,strike,strong,sub,sup,time,tt,u,var';
/** A comment; what a script, style or the like holds, with its tags; or one tag. */
const TAGS = /<!--.*?-->|<(script|style|textarea|title|iframe|xmp|noembed|noframes)\b[^>]*>.*?<\/\1\s*>|<(\/?)(?=([a-zA-Z][^\s\/>]*))\3[^'">]*(?:(?:"[^"]*"|'[^']*')[^'">]*)*>/gis;
const OTHER = t('What is on the screen is not what the file says; open the page again', '这个页面的内容和屏幕上的对不上，请重新打开'), HALF = t('Some HTML in this page is incomplete; have an AI fix it', '这个页面有一处没有写完整，请让 AI 改');
const known = (it, says = OTHER) => { if (it === undefined || it === null) throw Error(says); return it; };

/**
 * Where everything in [source] stands. The browser reads it with each tag marked by its number, so that nobody else has to know
 * how HTML is read: a start tag by an attribute, a comment by what it says, an end tag by a comment before it.
 */
function places(source) {
  const tokens = [];
  let marked = '', from = 0;
  for (const match of source.matchAll(TAGS)) {
    const [all, raw, slash, tag] = match, at = tokens.length, start = match.index;
    const head = raw ? all.match(/^<[^>]*>/)[0].length : all.length;
    tokens.push({start, head: start + head, end: start + all.length, name: (raw ?? tag)?.toLowerCase(), raw: Boolean(raw)});
    marked += source.slice(from, start);
    if (raw || tag && !slash) { const name = 1 + (raw ?? tag).length; marked += all.slice(0, name) + ' data-at="' + at + '"' + all.slice(name); }
    else marked += slash ? '<!--/' + at + '-->' + all : '<!--c' + at + '-->';
    from = start + all.length;
  }
  const doc = new DOMParser().parseFromString(marked + source.slice(from), 'text/html');
  const elements = [...doc.querySelectorAll('*')], comments = [];
  const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_COMMENT);
  while (walker.nextNode()) if (walker.currentNode.data[0] !== '/') comments.push(walker.currentNode);
  const token = node => tokens[node.nodeType === 8 ? node.data.slice(1) : node.dataset?.at ?? node.getAttribute('data-at')];
  const mark = node => node?.nodeType === 8 && node.data[0] === '/' ? token(node) : null;
  const has = el => el.hasAttribute('data-at');
  /** Where [node] ends: its end tag with it, or where whatever ended it begins. */
  const after = node => {
    if (node.nodeType === 8) return token(node).end;
    if (has(node) && token(node).raw) return token(node).end;
    let last = node;
    while (last.lastChild) last = last.lastChild;
    // The end tag of a table stands in the last of its rows' body, which nobody ended.
    return mark(last) && last.parentElement.closest(mark(last).name) === node ? mark(last).end : within(node)[1];
  };
  /** From where to where the inside of [el] is. */
  function within(el) {
    const own = has(el) ? token(el) : null;
    if (own?.raw) return [own.head, source.lastIndexOf('<', own.end - 1)];
    const nodes = [...el.childNodes].filter(node => node.nodeType !== 3), first = nodes[0], last = nodes.at(-1);
    const start = own ? own.end : first ? first.nodeType === 8 ? token(first).start : has(first) ? token(first).start : within(first)[0] : known(null, HALF);
    if (mark(last)) return [start, mark(last).start];
    const end = last ? after(last) : start;
    // Words at its end last until the next tag.
    return [start, el.lastChild?.nodeType === 3 ? tokens.find(it => it.start >= end)?.start ?? source.length : end];
  }
  function inside(el) {
    if (el !== doc.body || has(el)) return within(el);
    // Without a tag of its own the body is all that comes after the head.
    const head = [...doc.head.querySelectorAll('*'), ...doc.head.childNodes].filter(node => node.nodeType === 8 || node.nodeType === 1 && has(node)).map(after);
    const before = [...doc.childNodes].slice(0, [...doc.childNodes].indexOf(doc.documentElement)).filter(node => node.nodeType === 8).map(after);
    for (const it of [doc.documentElement, doc.head]) if (has(it)) head.push(token(it).end);
    const later = [];
    for (let node = doc.body; node && node !== doc; node = node.parentNode) for (let next = node.nextSibling; next; next = next.nextSibling) if (next.nodeType === 8) later.push(token(next).start);
    const from = Math.max(source.match(/^\s*<!doctype[^>]*>/i)?.[0].length ?? 0, ...head, ...before);
    return [from + source.slice(from).match(/^\s*/)[0].length, Math.min(source.length, ...later)];
  }
  return {body: doc.body, elements, comments, inside, has, tag: el => source.slice(token(el).start, token(el).head),
    whole: node => { if (node.nodeType === 1 && !has(node)) throw Error(HALF); return source.slice(token(node).start, after(node)); }};
}

/** What the editor tells, tag by tag as it wrote it: read as HTML, rows and cells without their table would lose their tags. */
function told(html) {
  const plain = document.createElement('textarea'), root = {name: '', attributes: {}, inside: []}, open = [root];
  const text = it => { plain.innerHTML = it; return plain.value; };
  for (const [all, slash, name, given] of html.matchAll(/<(\/?)([a-z][^\s>\/]*)((?:\s+[^\s=>]+(?:="[^"]*")?)*)\s*\/?>|[^<]+/gi)) {
    if (!name) { open.at(-1).inside.push(all); continue; }
    if (slash) { if (open.at(-1).name === name) open.pop(); continue; }
    const it = {name, attributes: Object.fromEntries([...given.matchAll(/([^\s=]+)(?:="([^"]*)")?/g)].map(([, key, value]) => [key, text(value ?? '')])), inside: []};
    open.at(-1).inside.push(it);
    if (!EMPTY.has(name)) open.push(it);
  }
  return root;
}

/**
 * [source] with each element numbered in [boxes] holding what is told for it: words as HTML, and what nobody touched by number,
 * which is copied as it was written. So nothing the screen adds, drops or restyles reaches the page.
 */
export function write(source, boxes) {
  const page = places(source);
  const inserted = Object.entries(boxes).map(([number, html]) => {
    const box = known(page.elements[number]), [from, to] = page.inside(box), used = new Set();
    const element = given => { const it = known(page.elements[given]); if (it === box || !box.contains(it)) throw Error(OTHER); return it; };
    const children = (it, up) => it.inside.map((one, at) => typeof one === 'string' ? one : put(one, it, at, up)).join('');
    /** Whether words come right before, with nothing that ends their line. */
    const follows = (it, at) => {
      const before = it.inside.slice(0, at).findLast(one => typeof one !== 'string' || one.trim());
      const name = before?.attributes && 'data-k' in before.attributes ? element(before.attributes['data-k']).localName : before?.name;
      return typeof before === 'string' || name !== undefined && document.createElement(name).matches(INLINE);
    };
    function put(it, parent, at, up) {
      const {attributes} = it, name = SAME[it.name] ?? it.name;
      if ('data-c' in attributes) return page.whole(known(page.comments[attributes['data-c']]));
      if ('data-k' in attributes) return page.whole(element(attributes['data-k']));
      const inner = children(it, [...up, it.name]), number = attributes['data-n'];
      // Words no longer bold: the browser puts a span with the same number in the tag's place.
      if (number !== undefined && !(it.name === 'span' && element(number).localName !== 'span')) {
        const was = element(number);
        if (was.localName !== it.name) throw Error(OTHER);
        if (!page.has(was)) return inner;
        // A paragraph split in two is twice the same element; only one may keep the name.
        const tag = used.has(number) ? page.tag(was).replace(/\sid\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+)/i, '') : page.tag(was);
        used.add(number);
        return EMPTY.has(it.name) ? tag : tag + inner + '</' + it.name + '>';
      }
      // In a drawing a tag for text would end the drawing.
      if (!WORDS.has(name) || box.closest('svg,math') || up.some(one => one === 'svg' || one === 'math')) return inner;
      // The browser breaks a line inside a paragraph with a box of its own.
      if (name === 'p' && ['p', 'li', 'td', 'th'].includes(parent.name)) return inner && (follows(parent, at) ? '<br>' : '') + inner + '<br>';
      if (name === 'br') return '<br>';
      if (name === 'a') return LINK.test(attributes.href ?? '') ? '<a href="' + attributes.href.replaceAll('&', '&amp;').replaceAll('"', '&quot;') + '">' + inner + '</a>' : inner;
      const spans = name === 'td' || name === 'th' ? ['colspan', 'rowspan'].filter(key => attributes[key] > 1 && attributes[key] <= 1000).map(key => ' ' + key + '="' + Number(attributes[key]) + '"').join('') : '';
      return '<' + name + spans + '>' + inner + '</' + name + '>';
    }
    // The browser moves what follows the closing tag into the body; it would pile up with every save.
    return {from, to, html: children(told(html), []).trimEnd() + source.slice(from, to).match(/\s*$/)[0]};
  });
  return inserted.sort((one, other) => other.from - one.from).reduce((text, {from, to, html}) => text.slice(0, from) + html + text.slice(to), source);
}

const words = body => body.textContent.replace(/\s+/g, '');

/** Gives what is in [doc], drawn from the file, the numbers it has in what the file says now; false when it is not drawn from that. */
function number(doc, given) {
  const now = new DOMParser().parseFromString(given.html, 'text/html');
  // The line that loads the bar has done its work, and is not the page's own.
  doc.querySelector('script[src=".nav.js"]')?.remove();
  const all = page => [page.body, ...page.body.querySelectorAll('*')];
  const [from, to] = [all(now), all(doc)];
  if (from.length !== to.length || from.some((it, at) => it.localName !== to[at].localName) || words(now.body) !== words(doc.body)) return false;
  from.forEach((it, at) => { to[at].dataset.n = it.dataset.n; });
  const notes = page => { const found = [], walker = page.createTreeWalker(page.body, NodeFilter.SHOW_COMMENT); while (walker.nextNode()) found.push(walker.currentNode); return found; };
  const there = notes(doc);
  notes(now).forEach((it, at) => { if (there[at]) there[at].data = it.data; });
  return true;
}

/** What scripts have changed cannot be told from the page's own any more: such a page runs again above itself, numbered before they do. */
async function runAgain(file, given, looks) {
  const doc = new DOMParser().parseFromString(file, 'text/html');
  if (!number(doc, given)) return null;
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;inset:37px 0 0;width:100%;height:calc(100% - 37px);border:0;background:Canvas;z-index:2147483646';
  frame.srcdoc = '<!doctype html>' + doc.documentElement.outerHTML + looks;
  await new Promise(done => { frame.onload = done; document.documentElement.append(frame); });
  frame.contentWindow.scrollTo(0, scrollY);
  return frame;
}

let view = null;

/**
 * Turns writing on and off. [ask] asks the program for this page, [says] is what the bar says, [looks] what the bar gave a page
 * without any of its own. The page is loaded again when it no longer is what the file says, [again] when that has been done, and
 * after writing.
 */
export async function edit({button, says, ask, looks, again}) {
  if (view?.on) return finish(button, says, ask);
  const file = await ask('open');
  if (file.says) { says.value = file.says; return; }
  if (view && view.seen !== file.source) return reload('edit');
  if (!view) {
    const {page, given} = prepareBoxes(file.source, true);
    const frame = page ? await runAgain(file.source, given, looks) : null;
    if (page ? !frame : !number(document, given)) {
      if (again) says.value = t('This page is not what the file says; reload in a few seconds', '这个页面和文件对不上，过几秒刷新再试'); else reload('edit');
      return;
    }
    view = {opened: file.source, mine: file.source, seen: file.source, frame, saving: Promise.resolve(), left: 0};
    const win = frame?.contentWindow ?? window;
    // Before the editor, which keeps the keys pressed in it from the page.
    win.addEventListener('click', event => { if (view.on && event.target.closest?.('a[href]')) event.preventDefault(); }, true);
    for (const each of new Set([win, window])) each.addEventListener('keydown', event => { if (view.on && event.key === 'Escape') finish(button, says, ask); }, true);
    view.boxes = boxEditor(win, {...given, page: true, editable: true, all: true, wait: 800}, ({boxes}) => boxes && save(boxes, says, ask));
    // The words of the last second are not kept yet.
    addEventListener('blur', () => { if (view.on) view.boxes.flush(); });
    addEventListener('beforeunload', event => { if (!view.on) return; view.boxes.flush(); if (view.left) event.preventDefault(); });
  }
  view.on = true;
  view.boxes.write(true);
  button.textContent = t('Done', '完成');
  says.value = t('Editing', '编辑中');
}

/** One after another; each tells everything written since the page was opened. */
function save(boxes, says, ask) {
  view.last = boxes;
  view.left++;
  says.value = t('Saving…', '保存中…');
  view.saving = view.saving.then(async () => {
    let answer, text;
    try {
      text = write(view.opened, boxes);
      answer = await ask('save', JSON.stringify({before: view.mine, text}));
    } catch (problem) { answer = {says: problem.message}; }
    view.left--;
    view.failed = answer.source === undefined;
    if (view.failed) { says.value = t('Not saved: ', '没有保存：') + answer.says + t('. What you wrote is still on the screen', '。你写的还在屏幕上'); return; }
    view.mine = text;
    view.seen = answer.source;
    // Said for as long as the page is written in: what gave way was somebody's work.
    view.lost ||= answer.lost;
    if (!view.left) says.value = view.lost ? t('Saved. The same words were changed elsewhere too; yours were kept', '已保存。别处同时改了同一处，留下的是你写的') : t('Saved', '已保存');
  });
}

async function finish(button, says, ask) {
  view.boxes.flush();
  await view.saving;
  // What is not kept is tried once more, and else stays on the screen, where it can still be written in.
  if (view.failed) { save(view.last, says, ask); await view.saving; }
  if (view.failed) return;
  view.on = false;
  view.boxes.write(false);
  // What is read from here on is the file.
  if (view.frame || view.last) return reload(view.lost ? says.value : null);
  button.textContent = t('Edit', '编辑');
  says.value = '';
}

function reload(state) {
  if (view?.frame) scrollTo(0, view.frame.contentWindow.scrollY);
  history.replaceState(state, '');
  location.reload();
}
