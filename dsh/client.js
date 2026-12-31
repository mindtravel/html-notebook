// DSH shows a page without letting it reach the program, so its bar would do nothing there. A page of Packup is shown from the program instead; every other one is given back to DSH.
window.__ModuleLoader__.load({ id: 'mindtravel-packup', factory(require) {
  const { createElement, useEffect, useState } = require('react');

  /** The chat [address] was opened in, and the path of the file. */
  const parts = (address) => address.replace(/^.*?\/\/file\/session\/|[?#].*$/g, '').split('/').map(decodeURIComponent);
  /** Where the program shows the page, or null where it does not: the bar's file beside the page says where that listens. */
  async function find(ctx, [session, ...path], signal) {
    const read = (file) => ctx.remote.workspaceFiles.readBytes(session, file, { baseFile: path.join('/') }, signal);
    // DSH 0.4 wants the file as an object and 0.3 as its path, and each refuses the other.
    let bar = await read({ path: '.nav.js' });
    if (!bar.ok) bar = await read('.nav.js');
    const [, port, key] = (bar.ok && new TextDecoder().decode(bar.value.data).match(/\((\d+), '(\w+)', '[^']*'\);\s*$/)) || [];
    if (!port) return null;
    const page = `http://127.0.0.1:${port}/${[key, ...path].filter(Boolean).map(encodeURIComponent).join('/')}`;
    return (await fetch(page, { signal })).ok ? page : null;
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
            if (it) return setSrc(it);
            // To whatever would have shown it, had nobody asked here. Where that is open already, it is only brought to the front, and this one is left over.
            const { kind } = ctx.sidebarRightTabs.candidates(tab.contentId).find((other) => other.kind !== 'packup');
            ctx.sidebarRight.openResourceIn(place[0], tab.contentId, { kind, params: tab.navigation.params, replaceTab: tab.id });
            tab.actions.close();
          });
          return () => gone.abort();
        }, [tab.contentId]);
        return src ? createElement('iframe', { src, title: tab.title, sandbox: 'allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads', allow: 'autoplay; fullscreen', style: { flex: 'auto', width: '100%', height: '100%', border: 0, background: '#fff', colorScheme: 'light' } }) : null;
      }
      ctx.effect(() => ctx.sidebarRightTabs.register({
        id: 'packup', kind: 'packup', patterns: ['dsh-resource://file/session/**/*.html'],
        title: (address) => parts(address).pop().replace(/\.html$/i, ''),
      }), 'packup: pages');
      ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({ name: 'sidebar.right.pane.tab', key: 'packup' }, Page));
    },
  };
} });
