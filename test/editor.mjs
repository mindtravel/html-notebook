// The editor (src/edit.js) by itself in a real browser, on pages that are only in memory: the keys are pressed as a person presses them, and what would be written into the file is kept here. So hundreds of pages are tried in a minute.
import { readFileSync } from 'node:fs';
import * as playwright from 'playwright';

const own = new Map(['edit.js', 'html.mjs', 'names.mjs'].map((name) => ['/' + name, readFileSync(new URL('../src/' + name, import.meta.url), 'utf8')]));
/** A page with nothing but a bar. Its `start` opens a page in the editor, and `saved` is what the file of that says. */
const AROUND = `<!doctype html><meta charset="utf-8"><body><div id="bar" style="height:40px"></div><script type="module">
import { edit } from './edit.js';
const bar = document.createElement('nav'), button = document.createElement('button'), says = document.createElement('output');
bar.append(button, says);
document.querySelector('#bar').attachShadow({ mode: 'open' }).append(bar);
const controls = {
  kinds: 'select,textarea,input:not([type=search],[type=password],[type=file],[type=button],[type=submit],[type=reset],[type=image])',
  holds: (el) => /^(checkbox|radio)$/.test(el.type) ? el.checked : el.options ? [...el.options].map((it) => it.selected).join() : el.value,
};
const ask = async (what, body) => { if (what === 'save') window.saved = JSON.parse(body).text; return { source: window.saved }; };
window.says = () => says.value;
window.start = async (source) => { window.saved = source; await edit({ button, says, controls, ask, t: (en) => en }); return says.value; };
</script>`;

export const launch = () => playwright.chromium.launch({ executablePath: process.env.CHROME });

/** A tab in which one page after another is written in. */
export async function tab(browser) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } }), page = await context.newPage(), errors = [];
  page.on('pageerror', (error) => errors.push(error.message.slice(0, 300) + (error.stack?.match(/edit\.js:\d+:\d+/)?.[0] ?? '')));
  await page.route('**', (it) => {
    const { pathname, protocol } = new URL(it.request().url());
    if (!/^http/.test(protocol)) return it.continue();
    return own.has(pathname) ? it.fulfill({ contentType: 'text/javascript', body: own.get(pathname) }) : pathname === '/' ? it.fulfill({ contentType: 'text/html', body: AROUND }) : it.abort();
  });
  return {
    page, errors,
    /** Opens [html] as Edit does. What the bar `says` then, and the `frame` in which it is written in. */
    async open(html) {
      await page.goto('http://trial/');
      await page.waitForFunction(() => window.start);
      const says = await page.evaluate((it) => window.start(it), html);
      return { says, frame: page.frames().find((it) => it.parentFrame() === page.mainFrame()) };
    },
    /** What the file says when all is kept that was written up to now. */
    async save() {
      await page.evaluate(() => { dispatchEvent(new Event('blur')); });
      const { text, says } = await page.evaluate(() => ({ text: window.saved, says: window.says() }));
      if (/cannot be written/.test(says)) errors.push('not saved');
      return text;
    },
  };
}
/** The browser has told where the cursor went, and it was put in its place. */
export const settled = (frame) => frame.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))));

/** Runs in a page. Its words as they are seen: how each is written, on which line, and how high it all is. */
export function seen() {
  document.querySelectorAll('details').forEach((it) => { it.open = true; });
  document.querySelectorAll('[data-still]').forEach((it) => it.removeAttribute('data-still'));
  // A break at the end of a cell shows nothing.
  const idle = [...document.querySelectorAll('td>br:last-child,th>br:last-child')].filter((it) => !it.nextSibling && it.previousSibling?.localName !== 'br');
  idle.forEach((it) => { it.style.display = 'none'; });
  const looks = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const { data, parentElement: el } = walker.currentNode, words = data.replace(/\s/g, '');
    if (!words || el.closest('style,script,template,textarea,select,option,title,noscript') || !el.checkVisibility()) continue;
    const { fontSize, fontWeight, fontStyle, color, fontFamily } = getComputedStyle(el);
    let behind = '';
    for (let up = el; up && up !== document.body && /^inline/.test(getComputedStyle(up).display); up = up.parentElement) {
      const { textDecorationLine: line, backgroundColor: back } = getComputedStyle(up);
      behind += line.replace('none', '') + (/, 0\)$/.test(back) ? '' : back);
    }
    const how = [fontSize, fontWeight, fontStyle, color, fontFamily.slice(0, 12), behind].join(' ');
    if (looks.at(-1)?.[0] === how) looks.at(-1)[1] += words; else looks.push([how, words]);
  }
  const lines = document.body.innerText.replaceAll('\uFEFF', '');
  idle.forEach((it) => it.removeAttribute('style'));
  return { looks: looks.map((it) => it.join(': ')).join('\n'), lines: lines.split('\n').map((it) => it.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'), height: document.body.scrollHeight };
}
/** The same of [text], opened as a page by itself. */
export const anew = (page, text) => page.evaluate(async ([text, seen]) => {
  const it = document.createElement('iframe');
  it.style.cssText = 'width:100%;height:560px;border:0';
  it.srcdoc = (/^\s*<!doctype/i.test(text) ? '' : '<!doctype html>') + text;
  await new Promise((done) => { it.onload = done; document.body.append(it); });
  const out = it.contentWindow.eval(`(${seen})()`);
  it.remove();
  return out;
}, [text, seen.toString()]);
