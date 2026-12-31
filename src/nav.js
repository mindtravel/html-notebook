// The bar at the top of every page: the folders the page lies in, each opening what is in it, and the page to write in and to give away.
// The program (pages.mjs) puts this file, the same everywhere, into each folder with pages, and into each page the line that loads it.
((port, key, packed) => {
  // Loaded once more only to say where the program listens now, and which pages there are.
  const known = Symbol.for('packup');
  if (window[known]) return window[known](port, key, packed);
  window[known] = (at, now, pages) => { port = at; key = now; if (pages !== packed) { packed = pages; fill(); } };
  // What the program knows: where it is reached; what the folder is called, how that is found in an address, and its language; what a formula looks like, in what there is none, and what else may draw them; what a person fills in only for the moment; which files are run.
  const programAt = {programAt}, leading = {leading}, { called, zh, formula, verbatim, others, passing, scripts } = {given};
  const t = (en, cn) => zh ? cn : en;
  const whole = location.href.split(/[?#]/)[0].split('/'), names = whole.map(decodeURIComponent), depth = leading(names, called), root = whole.slice(0, depth).join('/') + '/';
  const here = names.slice(depth).join('/').replace(/\.html$/, ''), steps = here.split('/');
  const safe = (text) => text.replace(/[&<>"]/g, (it) => `&#${it.charCodeAt(0)};`);
  const url = (path) => root + path.split('/').map(encodeURIComponent).join('/'), address = (page) => url(page) + '.html';
  const list = ([, ...inside], at) => inside.map((it) => typeof it === 'string'
    ? `<a href="${safe(address(at + it))}"${at + it === here ? ' autofocus' : ''}>${safe(it)}</a>`
    : `<details${here.startsWith(at + it[0] + '/') ? ' open' : ''}><summary>${safe(it[0])}</summary>${list(it, at + it[0] + '/')}</details>`).join('');

  // A page is its name, a folder a list of its name and what is in it. Packed, so that a search for a word finds only pages.
  let contents;
  const fill = () => {
    let folder = contents = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(packed), (it) => it.charCodeAt(0))));
    ['', ...steps.slice(0, -1)].forEach((name, at) => {
      if (at) folder = folder?.find((it) => Array.isArray(it) && it[0] === name);
      const into = host.shadowRoot.getElementById('p' + at);
      into.lastChild.innerHTML = folder ? list(folder, steps.slice(0, at).map((it) => it + '/').join('')) : '';
      if (into.matches(':popover-open')) into.querySelector('[autofocus]')?.focus();
    });
    if (box.value.trim()) seek();
  };
  const looksFor = t('Search titles and text', '搜标题和内容');
  const opens = (name, at, icon = '') => `<button${icon} popovertarget="p${at}"><bdi>${safe(name)}</bdi></button><div popover id="p${at}">${at ? '' : `<label class="seek"><input type="search" autofocus placeholder="${looksFor}" aria-label="${looksFor}"></label>`}<section></section></div>`;
  // Each icon is drawn in the colour of the words beside it.
  const icons = Object.entries({
    '.menu::before': 'd="M2.5 4.25h11M2.5 8h11M2.5 11.75h6.5"',
    '.edit::before': 'd="M2.75 13.25l.7-3 7.1-7.1a1.6 1.6 0 0 1 2.3 2.3l-7.1 7.1zM9.3 4.4l2.3 2.3"',
    '.done::before': 'd="M3 8.6l3.2 3.2L13 4.8"',
    '.copy::before': 'd="M7 5.25h5a1.25 1.25 0 0 1 1.25 1.25V12A1.25 1.25 0 0 1 12 13.25H7A1.25 1.25 0 0 1 5.75 12V6.5A1.25 1.25 0 0 1 7 5.25zM3.6 10.5a1.25 1.25 0 0 1-.85-1.2V4A1.25 1.25 0 0 1 4 2.75h4.7a1.25 1.25 0 0 1 1.2.85"',
    '.seek::before': 'd="M7 2.75a4.25 4.25 0 1 1 0 8.5a4.25 4.25 0 0 1 0-8.5zM10.1 10.1l3.15 3.15"',
    'summary::before': 'd="M6.25 4.5L9.75 8l-3.5 3.5"',
    'summary::after': 'd="M2.25 11.75v-7.5a1 1 0 0 1 1-1h2.9l1.6 1.75h5a1 1 0 0 1 1 1v5.75a1 1 0 0 1-1 1h-9.5a1 1 0 0 1-1-1z" fill="#0004"',
    'a::after': 'd="M9.25 2.25H5A1.25 1.25 0 0 0 3.75 3.5v9A1.25 1.25 0 0 0 5 13.75h6a1.25 1.25 0 0 0 1.25-1.25V5.25zM9.25 2.25v3h3"',
  }).map(([what, path]) => `${what} { -webkit-mask-image: url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="#000" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path ${path}/></svg>`)}"); }`).join('');
  // Not a `div`, which the page may have looks for. Its own are no `style` in it, for a page may allow only those that are files.
  const host = document.createElement('packup-bar'), sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    :host { all: initial; color-scheme: light; position: fixed; inset: 0 0 auto; z-index: 2147483647; }
    nav { --soft: #1616169e; --faint: #16161617; display: flex; align-items: center; gap: 2px; box-sizing: border-box; min-height: 40px; padding: 0 8px; border-bottom: 1px solid var(--faint); background: #fff; color: #161616; font: 14px/20px system-ui, sans-serif; white-space: nowrap; }
    button { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 8px; border: 0; border-radius: 7px; background: none; color: inherit; font: inherit; cursor: pointer; }
    button:hover, button:has(+ :popover-open), a:hover, summary:hover { background: var(--faint); }
    :focus-visible { outline: 2px solid var(--soft); outline-offset: -2px; }
    [class]::before, summary::before, summary::after, a::after { content: ''; flex: none; width: 16px; height: 16px; background: currentColor; -webkit-mask: center / 16px no-repeat; }
    /* What does not fit beside the name of the page is left out, from the outermost folder on, and three dots say so: written from the right, a line is cut off on the left. */
    nav > span, span button { overflow: hidden; text-overflow: ellipsis; direction: rtl; color: var(--soft); } nav > span { flex: 0 1e6 auto; } nav > span:has(button) { min-width: 40px; }
    bdi > span { display: inline-flex; align-items: center; max-width: 100%; height: 28px; vertical-align: top; color: #16161652; } span button { display: block; min-width: 0; padding: 0 7px; } span button:hover { color: #161616; }
    b { flex: 1 1 auto; min-width: 0; padding: 0 7px; overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
    output { max-width: 60%; padding: 4px 6px; color: var(--soft); font-size: 12px; line-height: 15px; text-align: right; white-space: normal; overflow-wrap: anywhere; }
    .done, .done:hover { background: #161616; color: #fff; }
    div { inset: 44px auto auto clamp(8px, var(--at), 100% - 328px); margin: 0; box-sizing: border-box; width: min(320px, 100% - 16px); max-height: min(75vh, 100% - 56px); padding: 6px; overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--faint) transparent;
      border: 1px solid var(--faint); border-radius: 12px; background: #fff; color: #161616; box-shadow: 0 12px 36px #0003, 0 2px 6px #0001; white-space: normal; scroll-padding-top: 46px; } div:has(section:empty) { display: none; }
    .seek { position: sticky; top: 6px; z-index: 1; display: flex; align-items: center; gap: 8px; margin-bottom: 6px; padding: 6px 8px; border-radius: 7px; background: #f2f2f2; color: var(--soft); box-shadow: 0 0 0 6px #fff; }
    .seek input { flex: 1; min-width: 0; padding: 0; border: 0; background: none; color: #161616; font: inherit; outline: 0; } ::-webkit-search-cancel-button { filter: grayscale(1) opacity(.5); }
    a:has(small) { padding-left: 8px; } a > span { min-width: 0; } small, p { display: block; margin: 0; color: var(--soft); font-size: 12px; line-height: 17px; } p { padding: 6px 8px; } mark { border-radius: 3px; background: #e0982e4d; color: inherit; }
    a, summary { display: flex; gap: 6px; padding: 5px 8px; border-radius: 7px; color: inherit; text-decoration: none; overflow-wrap: anywhere; cursor: pointer; } a { padding-left: 28px; }
    summary::-webkit-details-marker { display: none; } summary::before, a::after, summary::after { margin-top: 2px; order: -1; }
    summary::before { width: 14px; order: -2; opacity: .5; } details[open] > summary::before { rotate: 90deg; } summary::after { background: #e0982e; } a::after { opacity: .45; }
    details > :not(summary) { margin-left: 20px; } details[open] { background: linear-gradient(var(--faint) 0 0) 14px 32px / 1px calc(100% - 36px) no-repeat; }
    a[autofocus] { background: #e0982e2b; font-weight: 600; outline: 0; }
    @media (max-width: 520px) { .edit, .copy { gap: 0; font-size: 0; } }
    @media (prefers-reduced-motion: no-preference) { :popover-open { animation: open .14s ease-out; } @keyframes open { from { opacity: 0; translate: 0 -6px; } } }
    @media print { :host { display: none; } }
    ${icons}`);
  host.attachShadow({ mode: 'open' }).innerHTML = `<nav>${opens(t('Contents', '目录'), 0, ' class="menu"')}<span><bdi dir="ltr">${steps.slice(0, -1).map((name, at) => `<span>${opens(name, at + 1)}/</span>`).join('')}</bdi></span><b>${safe(steps.at(-1))}</b
  ><output></output><button class="edit" title="${t('Write in this page', '在这一页上直接改字')}">${t('Edit', '编辑')}</button><button class="copy" title="${t('This page as one HTML file', '这个页面，作为一个 HTML 文件')}">${t('Copy', '复制')}</button></nav>`;
  host.shadowRoot.adoptedStyleSheets = [sheet];
  // A page is looked for by its name, and by what it says: the names are here, the rest the program has read before the next word is written.
  const box = host.shadowRoot.querySelector('input'), panel = box.closest('div');
  const places = ([, ...inside], at = '') => inside.flatMap((it) => typeof it === 'string' ? at + it : places(it, at + it[0] + '/'));
  let turn = 0, finding;
  const seek = () => {
    const mine = ++turn, words = box.value.toLowerCase().split(/\s+/).filter(Boolean), into = panel.lastChild;
    if (!words.length) return fill();
    const has = (text) => words.every((it) => text.toLowerCase().includes(it)), name = (page) => page.slice(page.lastIndexOf('/') + 1);
    const parts = RegExp(`(${words.map((it) => it.replace(/[^\p{L}\p{N}]/gu, '\\$&')).join('|')})`, 'i'), lit = (text) => text.split(parts).map((it, at) => at % 2 ? `<mark>${safe(it)}</mark>` : safe(it)).join('');
    // The page opens at what was found in it: the browser itself goes to the words and marks them.
    const item = ([page, before = '', hit = '', after = '']) => `<a href="${safe(address(page))}${hit && '#:~:text=' + encodeURIComponent(hit).replaceAll('-', '%2D')}"><span>${lit(name(page))}<small>${lit(page.slice(0, -name(page).length - 1))}</small>${hit && `<small>${lit(before + hit + after)}</small>`}</span></a>`;
    // The shorter the name, the more of it is what was written; last those of which only a folder is called so.
    const far = (page) => has(name(page)) ? name(page).length : Infinity, named = places(contents).filter(has).sort((a, b) => far(a) - far(b));
    into.innerHTML = named.map((it) => item([it])).join('') + '<p>…</p>';
    panel.scrollTop = 0;
    finding = new Promise((done) => setTimeout(done, 150)).then(async () => {
      const { found = [], says: why } = mine === turn ? await ask('search', box.value) : {};
      if (mine !== turn) return;
      into.lastChild.remove();
      into.insertAdjacentHTML('beforeend', found.filter(([page]) => !named.includes(page)).map(item).join('') + (why ? `<p>${safe(why)}</p>` : into.firstChild || found.length ? '' : `<p>${t('Nothing found', '没有找到')}</p>`));
    });
  };
  for (const type of ['input', 'compositionend']) box.addEventListener(type, (event) => { if (!event.isComposing) seek(); });
  // A page that turns its slides by keys is not to hear them.
  for (const type of ['keydown', 'keypress', 'keyup', 'input']) panel.addEventListener(type, (event) => event.stopPropagation());
  panel.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    const all = [box, ...panel.querySelectorAll('summary, a')].filter((it) => it.checkVisibility()), at = all.indexOf(host.shadowRoot.activeElement), to = all[at + ({ ArrowDown: 1, ArrowUp: -1 }[event.key] ?? NaN)];
    const open = () => { const first = panel.querySelector('a'); first?.click(); return first; };
    if (to || event.key === 'Enter' && !at && box.value.trim()) event.preventDefault(); else return;
    if (to) to.focus(); else open() ?? finding.then(open);
  });
  panel.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link || event.ctrlKey || event.metaKey) return;
    panel.hidePopover();
    if (link.pathname !== location.pathname) return;
    // To words of the page it shows the browser does not go by itself. While that is written in, it is in a frame of its own.
    event.preventDefault();
    (document.documentElement.lastElementChild.contentWindow ?? window).find(decodeURIComponent(link.hash.split('=')[1] ?? ''), false, false, true);
  });
  fill();
  // What a button opens lies below it, and holds what was written since this page was opened, too.
  host.shadowRoot.addEventListener('beforetoggle', ({ target, newState }) => {
    target.style.setProperty('--at', target.previousElementSibling.getBoundingClientRect().left + 'px');
    if (newState !== 'open') return;
    box.value = '';
    fill();
    requestAnimationFrame(() => { const here = panel.querySelector('a[autofocus]'); if (here) panel.scrollTop = here.offsetTop - panel.clientHeight / 2; });
    // A page that was put there or moved by hand is seen to only now.
    again();
    ask('tidy').then(again);
  }, true);
  document.documentElement.append(host);
  // The page begins below the bar, and so does a place in it that a link jumps to.
  document.documentElement.style.paddingTop = document.documentElement.style.scrollPaddingTop = host.offsetHeight + 'px';

  // The rest is the program's work: only it can write a file, or put one on the clipboard. The first conversation with an agent starts it.
  const [says, button, copy] = host.shadowRoot.querySelectorAll('output, output ~ button');
  let closed = t('Packup is not running. Say something to your agent, then try again', '后台程序没开，和 agent 说句话再试');
  // Or the page lets nothing in it connect to anything, and that holds for the bar, too.
  addEventListener('securitypolicyviolation', ({ blockedURI }) => {
    if (blockedURI.startsWith(programAt(port).slice(0, -1))) closed = t('This page forbids all connections (Content-Security-Policy): searching the text, editing and copying do not work here', '这一页自己禁止了联网（Content-Security-Policy），搜正文、编辑和复制在这里用不了');
  });
  // It may listen elsewhere since this page was opened: the bar's own file says where.
  const again = () => new Promise((done) => {
    const bar = document.createElement('script');
    bar.src = url([...steps.slice(0, -1), '.nav.js'].join('/')) + '?' + Date.now();
    bar.onload = bar.onerror = () => { bar.remove(); done(); };
    document.head.append(bar);
  });
  const reach = (what) => what().catch(() => again().then(what));
  const question = (what) => programAt(port, 'page', { key, do: what, page: here });
  // Without `fetch`: a page that shows itself without its server has put one of its own there.
  const post = (what, body) => new Promise((done, fail) => {
    const it = Object.assign(new XMLHttpRequest(), { responseType: 'json', onload: () => it.response ? done(it.response) : fail(), onerror: fail });
    it.open('POST', question(what));
    it.send(body);
  });
  const ask = (what, body) => reach(() => post(what, body)).catch(() => ({ says: closed }));
  // A formula is LaTeX in the file, where an agent and the person can change it. The program draws it.
  const formulas = [], words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  if (!document.querySelector(others)) while (words.nextNode()) if (!words.currentNode.parentElement.closest('script,style,' + verbatim)) formulas.push(...[...words.currentNode.data.matchAll(RegExp(...formula))].map((it) => [words.currentNode, it]));
  // From the last one on, so that the places of those before it stay.
  const parts = formulas.reverse().map(([text, it]) => { const part = text.splitText(it.index); part.splitText(it[0].length); return part; });
  const undrawn = t('The formulas are not drawn yet. ', '公式还没排版：');
  const draw = async () => {
    if (!parts.length) return;
    const { drawn, looks, says: why = closed } = await ask('draw', JSON.stringify(parts.map((it) => it.data)));
    if (!drawn) { says.value = undrawn + why; return; }
    if (says.value.startsWith(undrawn)) says.value = '';
    document.head.append(Object.assign(document.createElement('style'), { textContent: looks }));
    parts.splice(0).forEach((it, at) => { if (drawn[at]) it.replaceWith(document.createRange().createContextualFragment(drawn[at])); });
  };
  draw();
  // What the person picks, ticks and fills in goes into the file, as the words do; not what is only looked for, nor what nobody is to read. Each has a number there, by which it is found again wherever a script puts it.
  const controls = {
    all: [], kinds: `select,textarea,input:not(${passing})`,
    holds: (el) => /^(checkbox|radio)$/.test(el.type) ? el.checked : el.options ? [...el.options].map((it) => it.selected).join() : el.value,
  };
  /** [els] with their numbers. Where a script has made copies of one, none of them is it. */
  const numbered = (els) => {
    const many = new Map();
    for (const { dataset: { packup: number } } of document.querySelectorAll(controls.kinds)) many.set(number, many.has(number));
    return els.map((el) => ({ el, number: many.get(el.dataset.packup) === false ? el.dataset.packup : undefined }));
  };
  // Going back, the browser would fill in what was there when the page was left. What is on the screen is the file.
  for (const el of document.querySelectorAll(controls.kinds)) el.autocomplete = 'off';
  // Whether there was no program when this page was loaded; how often the person has changed something, and as of which time it is in the file; how the file was when this page was loaded; how many scripts run, and what the last one said.
  let keeper, late = false, keeping = Promise.resolve(), soon = 0, did = 0, done = 0, seen = {}, working = 0, result;
  const changed = () => controls.all.some(({ el, was }) => controls.holds(el) !== was), waits = () => did !== done && changed();
  /** Gets what writes them into the file as it is now. When that has got its numbers only now, or maybe while there was no program to ask, the page is loaded again to have them, too. */
  const ready = async () => {
    const { source, again, says: why } = await ask('open');
    if (source === undefined) { late = true; throw why; }
    if (again || late && controls.all.some((it) => !it.number)) { done = did; location.reload(); return new Promise(() => {}); }
    return (await import(programAt(port, 'edit.js'))).keep({ source, says, ask, controls, t });
  };
  // Whoever asks before there is an answer, as when the person clicks at once, gets the same one: a second one would go by how the file was before the first has written.
  const prepare = async () => controls.all.length && (keeper ??= ready().catch((why) => { keeper = undefined; throw why; }));
  // As the page's own scripts have made it. The person may have been faster.
  const made = () => {
    const before = controls.all.map((it) => it.el);
    controls.all.push(...numbered([...document.querySelectorAll(controls.kinds)].filter((el) => !before.includes(el))).map((it) => ({ ...it, was: controls.holds(it.el) })));
    prepare().catch(() => {});
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', made); else made();
  /** Has it written, one time after another. What was not is tried again. */
  const keep = () => keeping = keeping.then(async () => {
    clearTimeout(soon);
    const not = (why) => ({ problem: says.value = t('Not saved: ', '没有保存：') + why });
    const now = did, { problem, was, at } = !changed() ? {} : await prepare().then((write) => write()).catch(not);
    done = problem ? -1 : now;
    // This page has it already. What somebody else wrote it has not.
    if (at && (seen.at ? seen.at === was : was < performance.timeOrigin)) seen = { at };
  });
  // Only after something the person did, but then all that it changed: a script may turn one into another.
  for (const type of ['input', 'change', 'click', 'drop', 'pointerup', 'compositionend']) addEventListener(type, (event) => {
    if (!event.isTrusted || event.isComposing) return;
    const [el] = event.composedPath();
    if (/^(i|ch|co)/.test(type)) {
      did++;
      // A script has put it there since.
      if (el.matches?.(controls.kinds) && !controls.all.some((it) => it.el === el)) controls.all.push(...numbered([el]));
    }
    clearTimeout(soon);
    soon = setTimeout(keep, type === 'input' ? 500 : 0);
  }, true);
  addEventListener('beforeunload', (event) => { if (waits()) { keep(); event.preventDefault(); } });
  copy.onclick = async () => { says.value = '…'; await keep(); says.value = (await ask('copy')).says; };
  // One press at a time: the page is made ready for writing only once.
  button.onclick = () => { button.disabled = true; keep().then(() => reach(() => import(programAt(port, 'edit.js')))).then((it) => it.edit({ button, says, ask, controls, t }), () => { says.value = closed; }).finally(() => { button.disabled = false; }); };
  // What a link leads to may have been moved since this page was opened. The program knows where it is now: the browser waits for that, and then does with the link what it always does.
  // It would wait for ever for a program that hangs: one that has not answered since a second is not asked, nor one that was not there just now.
  let asked = 0, until = 0;
  for (const kind of ['click', 'auxclick', 'contextmenu']) addEventListener(kind, (event) => {
    const link = event.composedPath()[0].closest?.('a[href]'), to = `${link?.href ?? ''}`.replace(/^[a-z]:[\\/]/i, 'file:///$&'), { search, hash } = link ?? {};
    if (Date.now() < until || asked && Date.now() > asked + 1_000 || to.split('#')[0] === location.href.split('#')[0] || !['file:', location.origin + '/'].some((it) => to.startsWith(it))) return;
    try {
      const request = new XMLHttpRequest();
      request.open('POST', question('follow'), false);
      request.send(to.startsWith(root) ? '../'.repeat(steps.length - 1) + to.slice(root.length) : link.getAttribute('href'));
      const answer = JSON.parse(request.responseText);
      if (answer.to) link.href = new URL(answer.to, root) + search + hash;
      if (answer.to === null && kind !== 'contextmenu') { event.preventDefault(); says.value = answer.says; }
    } catch { /* The program does not run: then as it was written. */ }
  }, true);
  // Orca's browser leads from a file no further than the folder of the first one its tab had. The program has Orca take the tab there, by way
  // of the entry in the root, and from then on it goes everywhere. The mark tells it which tab this is.
  const lead = async (to, hash) => {
    says.value = '…';
    const place = location.hash, mark = '#page-' + Math.random().toString(36).slice(2);
    history.replaceState(history.state, '', mark);
    const answer = await ask('go', JSON.stringify({ to, hash, mark }));
    history.replaceState(history.state, '', place || location.href.split('#')[0]);
    says.value = answer.says;
  };
  const held = location.protocol === 'file:' && navigator.userAgent.includes('Electron');
  if (held) document.addEventListener('click', (event) => {
    const link = event.composedPath()[0].closest?.('a[href]'), to = link?.href.split('#')[0];
    if (!to?.startsWith(root) || !to.endsWith('.html') || to === location.href.split('#')[0]) return;
    setTimeout(() => { if (!event.defaultPrevented) lead(decodeURIComponent(to.slice(root.length)), link.hash); }, 300);
  });

  // A path that stands in the words leads to what it names, as long as that is there: the program knows, and where the path ends. The file stays as it is.
  const paths = [], mentions = new Set(), texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) if (!texts.currentNode.parentElement.closest('a,button,script,style,textarea,option,svg,[onclick]')) paths.push(...[...texts.currentNode.data.matchAll(/(?<![\w.:~\/\\])([a-z]:[\\\/]|~\/|\/[^\s\\\/]+\/)(?=[^\s\\\/])/gi)].map((it) => [texts.currentNode, it.index, texts.currentNode.data.slice(it.index, it.index + 400)]));
  const find = async () => {
    const { found } = paths.length ? await ask('find', JSON.stringify(paths.map(([, , words]) => words))) : {};
    // From the last one on, so that the places of those before it stay.
    if (found) for (const [text, at, words] of paths.splice(0).reverse()) {
      const [length, address] = found.pop() ?? [];
      // Not where the page itself has written something else meanwhile, nor where the words would fall apart into columns.
      if (!length || !text.isConnected || !text.data.startsWith(words.slice(0, length), at) || /flex|grid/.test(getComputedStyle(text.parentElement).display)) continue;
      const path = text.splitText(at), link = document.createElement('a');
      path.splitText(length);
      path.replaceWith(link);
      link.append(path);
      link.href = address;
      mentions.add(link);
      link.style.cssText = 'all: unset; cursor: pointer; text-decoration: underline; text-decoration-color: #e0982e; text-underline-offset: .2em;';
    }
  };
  find();
  // A link to a file or a folder of this computer. A browser would show it in the page's place, or not at all: the program opens it as a double
  // click on it would, and runs a script that lies among the pages, unless only its path stands in the words. While the mouse is on the link the bar says what it does.
  const linked = (event) => {
    const link = event.composedPath()[0].closest?.('a[href]:not([download])'), to = `${link?.href ?? ''}`.split('#')[0].replace(/^[a-z]:[\\/]/i, 'file:///$&'), inside = to.startsWith(root);
    return { to: inside ? !/\.html?(\?|$)/i.test(to) && to.slice(root.length) : to.startsWith('file:') && to, runs: inside && !mentions.has(link) && RegExp(`\\.(${scripts})$`, 'i').test(to) };
  };
  let said = '';
  for (const kind of ['mouseover', 'mouseout']) document.addEventListener(kind, (event) => {
    const { to, runs } = linked(event);
    if (!to) return;
    const what = (runs ? t('Run ', '运行 ') : '') + decodeURIComponent(to.replace(/^file:\/\/(\/(?=[a-z]:))?/i, '').replace(/%(?![0-9a-f]{2})/gi, '%25'));
    if (kind === 'mouseover') { said = says.value; says.value = what; } else if (says.value === what) says.value = said;
  });
  document.addEventListener('click', async (event) => {
    const { to, runs } = linked(event);
    if (!to || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    // A page that clicks by itself would do so each time it is loaded.
    if (navigator.userActivation?.isActive === false) return;
    says.value = '…';
    // A script reads what was picked from the file, and takes its time.
    await keep();
    const slow = setTimeout(() => { says.value = t('Running…', '正在运行…'); }, 700);
    working++;
    const answer = await ask(runs ? 'run' : 'show', to);
    working--;
    clearTimeout(slow);
    says.value = result = answer.says;
    if (answer.says === closed) location.href = to.startsWith('file:') ? to : root + to;
    // What it has just written counts as finished only after half a second.
    else setTimeout(look, 500);
  });

  // Inside an app what is not a page would take the page's place, with no way back: it opens beside it.
  if (window !== top) document.addEventListener('click', (event) => {
    const link = event.composedPath()[0].closest?.('a[href]'), to = link?.href.split('#')[0];
    if (/^https?:/.test(to) && !(to.startsWith(root) && to.endsWith('.html'))) link.target = '_blank';
  }, true);

  // What is on the screen is the file: written anew it is loaded again, moved it is followed. Not while the person is doing something with it; what is in the file already waits for nobody.
  const writes = (el) => el?.matches('input, textarea, select, iframe, [contenteditable]') && !(controls.all.some((it) => it.el === el) && (/^(checkbox|radio)$/.test(el.type) || !document.hasFocus()));
  const busy = () => button.className !== 'edit' || button.disabled || working || waits() || host.shadowRoot.querySelector(':popover-open') || !getSelection().isCollapsed
    || writes(document.activeElement) || [...document.querySelectorAll('audio, video')].some((it) => !it.paused);
  const look = async () => {
    if (document.hidden || asked || Date.now() < until) return;
    asked = Date.now();
    try {
      const was = seen, now = await post('look', JSON.stringify(seen));
      if (waits()) keep();
      // Written from here meanwhile, it was looked at too early.
      else if (was !== seen) return;
      // Written between being loaded and being looked at for the first time, it is another one already.
      else if (!seen.at) { if (now.at) { seen = now.at > performance.timeOrigin && now.at < Date.now() ? { ...now, at: 'loaded' } : now; draw(); find(); prepare().catch(() => {}); } }
      else if ((now.to || now.at && now.at !== seen.at) && !busy()) {
        until = Infinity;
        if (!now.to) { if (says.value === result) history.replaceState(result, ''); return location.reload(); }
        location.href = address(now.to);
        if (held) setTimeout(() => lead(now.to + '.html'), 300);
      }
    } catch { until = Date.now() + 5_000; await again(); } finally { asked = 0; }
  };
  setInterval(look, 1500);
  // It was loaded again with something left to say.
  if (typeof history.state === 'string') { says.value = history.state; history.replaceState(null, ''); }
})({port}, '{key}', '{pages}');
