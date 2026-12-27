// The bar at the top of every page: the folders the page lies in, each opening what is in it, and the page to write in and to give away.
// notebook.mjs puts this file, the same everywhere, into each folder with pages, and into each page the line that loads it.
((port, key, packed) => {
  // Loaded once more only to say where the program listens now.
  const known = Symbol.for('html-notebook');
  if (window[known]) return window[known](port, key);
  let program = '';
  (window[known] = (port, now) => { program = 'http://127.0.0.1:' + port + '/'; key = now; })(port, key);
  const t = (en, zh) => '{zh}' === 'true' ? zh : en;
  // A page is its name, a folder a list of its name and what is in it. Packed, so that a search for a word finds only pages.
  const all = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(packed), (it) => it.charCodeAt(0))));
  const [, root, rest] = location.href.match(/^(.*\/{name}\/)([^?#]*)/);
  const here = decodeURIComponent(rest).replace(/\.html$/, '');
  const steps = here.split('/');
  const safe = (text) => text.replace(/[&<>"]/g, (it) => `&#${it.charCodeAt(0)};`);
  const address = (page) => root + page.split('/').map(encodeURIComponent).join('/') + '.html';
  const list = ([, ...inside], at) => inside.map((it) => typeof it === 'string'
    ? `<a href="${safe(address(at + it))}"${at + it === here ? ' autofocus' : ''}>${safe(it)}</a>`
    : `<details${here.startsWith(at + it[0] + '/') ? ' open' : ''}><summary>${safe(it[0])}</summary>${list(it, at + it[0] + '/')}</details>`).join('');

  let folder = all;
  const path = steps.slice(0, -1).map((name, at) => {
    folder = folder?.find((it) => Array.isArray(it) && it[0] === name);
    return [name, folder ? list(folder, steps.slice(0, at + 1).join('/') + '/') : ''];
  });
  const host = document.createElement('div');
  host.attachShadow({ mode: 'open' }).innerHTML = `<style>
    :host { all: initial; position: fixed; inset: 0 0 auto; z-index: 2147483647; }
    nav, div { background: Canvas; color: CanvasText; font: 14px/1.5 system-ui, sans-serif; border: 0 solid #8886; border-bottom-width: 1px; }
    nav { display: flex; align-items: center; height: 36px; padding: 0 8px; white-space: nowrap; }
    span { flex: 1; overflow-x: auto; scrollbar-width: none; } output { padding: 0 7px; opacity: .7; }
    button { font: inherit; color: inherit; background: none; border: 0; }
    button, b, a, summary { padding: 3px 7px; border-radius: 4px; }
    button, summary { cursor: pointer; }
    button:hover, a:hover, summary:hover { background: #8883; }
    div { inset: 36px auto auto 0; margin: 0; width: min(28rem, 100vw); max-height: 75vh; box-sizing: border-box; padding: 6px 8px; white-space: normal; border-right-width: 1px; box-shadow: 0 6px 16px #0003; }
    a { display: block; color: inherit; text-decoration: none; overflow-wrap: anywhere; } [autofocus] { font-weight: 700; outline: 0; }
    details > * { margin-left: 1.1em; } details > summary { margin-left: 0; }
    @media print { :host { display: none; } }
  </style><nav><span>${[['☰ ' + t('Contents', '目录'), list(all, '')], ...path].map(([name, inside], at) =>
    `<button popovertarget="p${at}">${safe(name)}</button><div popover id="p${at}">${inside}</div>/`).join('')}<b>${safe(steps.at(-1))}</b></span><output></output><button title="${t('Write in this page', '在这一页上直接改字')}">${t('Edit', '编辑')}</button><button title="${t('This page as one HTML file', '这个页面，作为一个 HTML 文件')}">${t('Copy', '复制')}</button></nav>`;
  // A page that says nothing of how it looks is given a plain page.
  const looks = document.querySelector('style, link[rel=stylesheet]') ? '' : `<style>
    body { font: 16px/1.75 system-ui, sans-serif; max-width: 48rem; margin: 0 auto; padding: 1.5rem; overflow-wrap: anywhere; }
    h1, h2, h3, h4 { line-height: 1.35; margin: 1.6em 0 .6em; } img, video { max-width: 100%; }
    table { border-collapse: collapse; } th, td { border: 1px solid #8886; padding: .35em .7em; text-align: left; vertical-align: top; } th { background: #8882; }
    pre { overflow: auto; background: #8881; padding: .8em 1em; } blockquote { margin: 1em 0; padding-left: 1em; border-left: 3px solid #8886; }</style>`;
  document.head.insertAdjacentHTML('beforeend', looks);
  document.documentElement.append(host);
  // The page begins below the bar, and so does a place in it that a link jumps to.
  document.documentElement.style.paddingTop = document.documentElement.style.scrollPaddingTop = '37px';

  // The rest is the program's work: only it can write a file, or put one on the clipboard. The first conversation with an agent starts it.
  const [says, button, copy] = host.shadowRoot.querySelectorAll('output, output ~ button');
  const closed = t('HTML Notebook is not running. Start it: node ~/html-notebook/.program/notebook.mjs start', '后台程序没开，和 agent 说句话再试');
  // It may listen elsewhere since this page was opened: the bar's own file says where.
  const again = () => new Promise((done) => {
    const bar = document.createElement('script');
    bar.src = root + here.split('/').slice(0, -1).map((it) => encodeURIComponent(it) + '/').join('') + '.nav.js?' + Date.now();
    bar.onload = bar.onerror = () => { bar.remove(); done(); };
    document.head.append(bar);
  });
  const reach = (what) => what().catch(() => again().then(what));
  const ask = (what, body) => reach(() => fetch(`${program}page?${new URLSearchParams({ key, do: what, page: here })}`, { method: 'POST', body }).then((it) => it.json())).catch(() => ({ says: closed }));
  // A formula is LaTeX in the file, where an agent and the person can change it. The program draws it.
  const formulas = [], words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  if (!document.querySelector('{others}')) while (words.nextNode()) if (!words.currentNode.parentElement.closest('script,style,{verbatim}')) formulas.push(...[...words.currentNode.data.matchAll({formula})].map((it) => [words.currentNode, it]));
  // From the last one on, so that the places of those before it stay.
  const parts = formulas.reverse().map(([text, it]) => { const part = text.splitText(it.index); part.splitText(it[0].length); return part; });
  const draw = async () => {
    const { drawn, looks } = parts.length ? await ask('draw', JSON.stringify(parts.map((it) => it.data))) : {};
    if (!drawn) return;
    document.head.append(Object.assign(document.createElement('style'), { textContent: looks }));
    parts.splice(0).forEach((it, at) => { if (drawn[at]) it.replaceWith(document.createRange().createContextualFragment(drawn[at])); });
  };
  draw();
  copy.onclick = async () => { says.value = '…'; says.value = (await ask('copy', looks)).says; };
  // One press at a time: the page is made ready for writing only once.
  button.onclick = () => { button.disabled = true; reach(() => import(program + 'edit.js')).then((it) => it.edit({ button, says, ask, looks, t }), () => { says.value = closed; }).finally(() => { button.disabled = false; }); };
  // Orca's browser leads from a file no further than the folder of the first one its tab had. The program has Orca take the tab there, by way
  // of the entry in the root, and from then on it goes everywhere. The mark tells it which tab this is.
  const lead = async (to) => {
    says.value = '…';
    const place = location.hash, mark = '#page-' + Math.random().toString(36).slice(2);
    history.replaceState(history.state, '', mark);
    const answer = await ask('go', JSON.stringify({ to, mark }));
    history.replaceState(history.state, '', place || location.href.split('#')[0]);
    says.value = answer.says;
  };
  const held = location.protocol === 'file:' && navigator.userAgent.includes('Electron');
  if (held) document.addEventListener('click', (event) => {
    const to = event.composedPath()[0].closest?.('a[href]')?.href.split('#')[0];
    if (!to?.startsWith(root) || !to.endsWith('.html') || to === location.href.split('#')[0]) return;
    setTimeout(() => { if (!event.defaultPrevented) lead(decodeURIComponent(to.slice(root.length))); }, 300);
  });

  // Inside an app what is not a page would take the page's place, with no way back: it opens beside it.
  if (window !== top) document.addEventListener('click', (event) => {
    const link = event.composedPath()[0].closest?.('a[href]'), to = link?.href.split('#')[0];
    if (/^https?:/.test(to) && !(to.startsWith(root) && to.endsWith('.html'))) link.target = '_blank';
  }, true);

  // What is on the screen is the file: written anew it is loaded again, moved it is followed. Not while the person is doing something with it.
  const busy = () => button.textContent !== t('Edit', '编辑') || button.disabled || host.shadowRoot.querySelector(':popover-open') || !getSelection().isCollapsed
    || document.activeElement?.matches('input, textarea, select, iframe, [contenteditable]') || [...document.querySelectorAll('audio, video')].some((it) => !it.paused);
  let seen = {}, asking = false, until = 0;
  setInterval(async () => {
    if (document.hidden || asking || Date.now() < until) return;
    asking = true;
    try {
      const now = await fetch(`${program}page?${new URLSearchParams({ key, do: 'look', page: here })}`, { method: 'POST', body: JSON.stringify(seen) }).then((it) => it.json());
      if (!seen.at) { if (now.at) { seen = now; draw(); } }
      else if ((now.to || now.at && now.at !== seen.at) && !busy()) {
        until = Infinity;
        if (!now.to) return location.reload();
        location.href = address(now.to);
        if (held) setTimeout(() => lead(now.to + '.html'), 300);
      }
    } catch { until = Date.now() + 30_000; await again(); } finally { asking = false; }
  }, 1500);
  // It was loaded again with something left to say.
  if (history.state) { says.value = history.state; history.replaceState(null, ''); }
})({port}, '{key}', '{pages}');
