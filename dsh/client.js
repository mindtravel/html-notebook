// DSH shows a page without letting it reach the program, so its bar would do nothing there. A page of the notebook is shown from the program instead; every other file stays with DSH.
window.__ModuleLoader__.load({ id: 'html-notebook', factory(require) {
  const { createElement, useEffect, useState } = require('react');

  /** The chat [address] was opened in, and the path of the file. */
  const parts = (address) => address.replace(/^.*?\/\/file\/session\/|[?#].*$/g, '').split('/').map(decodeURIComponent);
  /** Where the program shows the page, or null where none is running: the bar's file beside the page says where it listens. */
  async function find(ctx, [session, ...path], signal) {
    const read = (file) => ctx.remote.workspaceFiles.readBytes(session, file, { baseFile: path.join('/') }, signal);
    // DSH 0.4 wants the file as an object and 0.3 as its path, and each refuses the other.
    let bar = await read({ path: '.nav.js' });
    if (!bar.ok) bar = await read('.nav.js');
    const [, port, key] = (bar.ok && new TextDecoder().decode(bar.value.data).match(/\((\d+), '(\w+)', '[^']*'\);\s*$/)) || [];
    if (!port) return null;
    const program = `http://127.0.0.1:${port}/`;
    await fetch(`${program}page?key=${key}&do=who`, { method: 'POST', signal });
    return `${program}${key}/html-notebook/${path.slice(path.lastIndexOf('html-notebook') + 1).map(encodeURIComponent).join('/')}`;
  }

  return {
    inject: ['slots', 'sidebarRight', 'sidebarRightTabs', 'remote', 'remote.workspaceFiles'],
    apply(ctx) {
      function Page({ useTabInfo }) {
        const { tab } = useTabInfo(), [src, setSrc] = useState();
        useEffect(() => {
          const gone = new AbortController(), place = parts(tab.contentId);
          find(ctx, place, gone.signal).catch(() => null).then((it) => {
            if (gone.signal.aborted) return;
            if (it) setSrc(it); else ctx.sidebarRight.openResourceIn(place[0], tab.contentId, { kind: 'text', replaceTab: tab.id });
          });
          return () => gone.abort();
        }, [tab.contentId]);
        return src ? createElement('iframe', { src, title: tab.title, sandbox: 'allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads', allow: 'autoplay; fullscreen', style: { flex: 'auto', width: '100%', height: '100%', border: 0, background: '#fff', colorScheme: 'light' } }) : null;
      }
      ctx.effect(() => ctx.sidebarRightTabs.register({
        id: 'html-notebook', kind: 'html-notebook', patterns: ['dsh-resource://file/session/**/html-notebook/**/*.html'],
        title: (address) => parts(address).pop().replace(/\.html$/i, ''),
      }), 'html-notebook: pages');
      ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({ name: 'sidebar.right.pane.tab', key: 'html-notebook' }, Page));
    },
  };
} });
