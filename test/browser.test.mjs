// The bar, writing in a page, copying it and following its file, in a real browser with the program running beside the pages.
import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, {after, before} from 'node:test';
import {pathToFileURL} from 'node:url';
import * as playwright from 'playwright';

process.env.HTML_NOTEBOOK_LANG = 'en';
const from = new URL('../src/', import.meta.url);
let browser;
before(async () => { browser = await playwright[process.env.BROWSER ?? 'chromium'].launch({executablePath: process.env.CHROME, ignoreDefaultArgs: ['--hide-scrollbars']}); });
after(() => browser.close());

/** Waits until it is so. */
const until = async so => { for (let i = 0; !await so(); i++) { assert.ok(i < 300, String(so)); await new Promise(done => setTimeout(done, 50)); } };

/** A folder of pages with the program beside them running, as it does in the background. */
async function running(pages, env = {}) {
  const place = await fs.mkdtemp(path.join(os.tmpdir(), '页面 ')), root = path.join(place, 'html-notebook'), program = path.join(root, '.program');
  const free = http.createServer();
  await new Promise(done => free.listen(0, '127.0.0.1', done));
  const {port} = free.address();
  await new Promise(done => free.close(done));
  await fs.mkdir(program, {recursive: true});
  for (const name of ['notebook.mjs', 'nav.js', 'open.html', 'edit.js', 'katex']) await fs.cp(new URL(name, from), path.join(program, name), {recursive: true});
  await fs.writeFile(path.join(program, 'server.json'), JSON.stringify({port, key: 'k1'}));
  const file = name => path.join(root, name + '.html');
  const put = async (name, text) => { await fs.mkdir(path.dirname(file(name)), {recursive: true}); await fs.writeFile(file(name), '\uFEFF' + text + '\n<script src=".nav.js"></script>\n'); };
  for (const [name, text] of Object.entries(pages)) await put(name, text);
  let server;
  const serve = async () => {
    server = spawn(process.execPath, [path.join(program, 'notebook.mjs'), 'serve'], {stdio: 'inherit', env: {...process.env, ...env}});
    const listens = async () => fetch(`http://127.0.0.1:${JSON.parse(await fs.readFile(path.join(program, 'server.json'), 'utf8')).port}/edit.js`).then(async it => (await it.text()).includes('export'), () => false);
    for (let i = 0; i < 200 && !await listens(); i++) await new Promise(done => setTimeout(done, 25));
  };
  await serve();
  // Only now, or the check would start one itself.
  const check = () => execFileSync(process.execPath, [path.join(program, 'notebook.mjs')]);
  check();
  return {
    check, root, port, serve, file, put, address: name => pathToFileURL(file(name)).href, says: async name => (await fs.readFile(file(name), 'utf8')).replace('\uFEFF', '').replace('\n<script src=".nav.js"></script>\n', '').replace(/ data-notebook="\d+"/g, ''),
    stop: () => new Promise(done => { if (server.exitCode ?? server.signalCode) done(); else { server.once('exit', done); server.kill(); } }), async close() { await this.stop(); await fs.rm(place, {recursive: true, force: true}); },
  };
}

test('a page opened as a file shows the folders and leads to every page', async () => {
  const place = await fs.mkdtemp(path.join(os.tmpdir(), '页面 '));
  const root = path.join(place, 'html-notebook');
  try {
    const texts = {
      '工作/论文/开题': '<p>第一张</p>' + '<p>很长</p>'.repeat(200),
      '工作/论文/综述 100%#1': '<!doctype html><html><head><style>body{display:flex;margin:0}div,p{color:red;font-size:40px}</style></head><body><p>第二张</p></body></html>',
      '工作/会议/周会': '<p>第三张</p>',
      '日记': '<p>第四张</p>',
    };
    const folders = ['', ['工作', ['会议', '周会'], ['论文', '开题', '综述 100%#1']], '日记'];
    const code = (await fs.readFile(new URL('nav.js', from), 'utf8')).replace('{name}', '\\html-notebook').replace('{others}', 'none').replace('{passing}', '[type=search]').replace('{verbatim}', 'pre').replace('{zh}', 'false').replace('{formula}', '/none/g').replaceAll('{port}', '9').replace('{pages}', Buffer.from(JSON.stringify(folders)).toString('base64'));
    for (const [name, text] of Object.entries(texts)) {
      const file = path.join(root, name + '.html');
      await fs.mkdir(path.dirname(file), {recursive: true});
      await fs.writeFile(file, '\uFEFF' + text + '\n<script src=".nav.js"></script>\n');
      await fs.writeFile(path.join(path.dirname(file), '.nav.js'), '\uFEFF' + code);
    }
    const page = await browser.newPage({viewport: {width: 800, height: 600}});
    const failures = [];
    page.on('pageerror', failure => failures.push(failure.message));
    await page.goto(pathToFileURL(path.join(root, '工作/论文/开题.html')).href);
    const step = name => page.getByRole('button', {name, exact: true});
    const link = name => page.getByRole('link', {name, exact: true});
    const folder = name => page.getByText(name, {exact: true}).filter({visible: true}).and(page.locator('summary'));
    const top = () => step('Contents').evaluate(it => it.getBoundingClientRect().top);
    const before = await top();
    assert.ok(await page.getByText('第一张').evaluate(it => it.getBoundingClientRect().top) >= 40, 'the bar covers nothing');
    await page.evaluate(() => scrollTo(0, 3000));
    assert.equal(await top(), before, 'the bar does not scroll');

    await step('论文').click();
    assert.deepEqual(await page.getByRole('link').allTextContents(), ['开题', '综述 100%#1'], 'what is in this folder');
    await step('工作').click();
    assert.equal(await link('综述 100%#1').isVisible(), true, 'the folder this page is in is open');
    assert.equal(await link('周会').count(), 0);
    await folder('会议').click();
    await link('周会').click();
    await page.getByText('第三张').waitFor();

    await step('Contents').click();
    assert.equal(await link('日记').isVisible(), true);
    await page.keyboard.press('Escape');
    assert.equal(await link('日记').count(), 0);
    await step('Contents').click();
    await folder('论文').click();
    await link('综述 100%#1').click();
    await page.getByText('第二张').waitFor();
    assert.equal(await page.locator('b').textContent(), '综述 100%#1');
    assert.equal(await step('论文').evaluate(it => getComputedStyle(it).fontSize), '14px', 'a page with styles of its own leaves the bar alone');
    await step('Contents').click();
    await link('日记').click();
    await page.getByText('第四张').waitFor();

    // by way of the entry, which leads to pages and nowhere else.
    await fs.copyFile(new URL('open.html', from), path.join(root, '.open.html'));
    const entry = pathToFileURL(path.join(root, '.open.html')).href;
    const by = async to => { await page.goto('about:blank'); await page.goto(entry + '#' + to); };
    await by('工作/论文/综述 100%#1.html'.split('/').map(encodeURIComponent).join('/'));
    await page.getByText('第二张').waitFor();
    assert.equal(page.url(), pathToFileURL(path.join(root, '工作/论文/综述 100%#1.html')).href);
    for (const to of ['https://example.com/x.html', '//example.com/x.html', 'javascript:alert(1)//.html', '']) { await by(to); await page.waitForTimeout(100); assert.match(page.url(), /\.open\.html/, to); }
    assert.deepEqual(failures, []);
  } finally { await fs.rm(place, {recursive: true, force: true}); }
});

/** it is white on every page, whatever that looks like, and a small window shows what matters most. */
test('the bar looks the same on every page and fits every window', async () => {
  const pages = await running({'深色': '<style>:root{color-scheme:dark}body{background:#111;color:#eee}div,nav{padding:9px;background:red;color:red}</style><p>一</p>', '工作/客户/华东/上海/一份名字很长的会议纪要': '<p>一</p>'});
  try {
    const page = await browser.newPage({viewport: {width: 900, height: 600}, colorScheme: 'dark'});
    await page.goto(pages.address('深色'));
    assert.deepEqual(await page.locator('nav').evaluate(it => [getComputedStyle(it).backgroundColor, getComputedStyle(it).color, it.getRootNode().host.offsetHeight]), ['rgb(255, 255, 255)', 'rgb(22, 22, 22)', 40]);

    await page.goto(pages.address('工作/客户/华东/上海/一份名字很长的会议纪要'));
    const button = name => page.getByRole('button', {name, exact: true}), left = it => it.evaluate(at => at.getBoundingClientRect().left);
    await button('华东').click();
    assert.equal(await left(page.locator('#p3')), await left(button('华东')), 'what a button opens lies below it');
    await page.keyboard.press('Escape');
    // The folders nearest to the page stay, with three dots for the others, and its name is whole as long as it can be.
    const seen = async () => page.evaluate(() => { const bar = document.querySelector('html-notebook').shadowRoot, line = bar.querySelector('span').getBoundingClientRect(); return [...bar.querySelectorAll('span span')].filter(it => it.getBoundingClientRect().left >= line.left - 1).map(it => it.querySelector('button').textContent).concat(bar.querySelector('b').scrollWidth > bar.querySelector('b').clientWidth ? 'cut' : 'whole'); });
    assert.deepEqual(await seen(), ['工作', '客户', '华东', '上海', 'whole']);
    await page.setViewportSize({width: 460, height: 600});
    const some = await seen();
    assert.ok(some.length > 1 && some.length < 5 && some.at(-2) === '上海' && some.at(-1) === 'whole', some.join());
    await page.setViewportSize({width: 300, height: 600});
    assert.deepEqual(await seen(), ['上海', 'cut']);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 300);
  } finally { await pages.close(); }
});

/** Orca's browser stops a page at its own folder; then the program has Orca take that very tab there. */
// The Orca made up here is a script that Windows does not run.
test('on a page that forbids all connections the bar looks as ever, and says why it can do no more than lead on', async () => {
  const pages = await running({'一': `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'"><p>字</p>`, '一样': '<p>字</p>'});
  try {
    const page = await browser.newPage(), forbids = /^This page forbids all connections/;
    const looks = async name => { await page.goto(pages.address(name)); return page.getByRole('button', {name: 'Edit', exact: true}).evaluate(it => [it.getRootNode().host, it].map(el => { const {position, display, borderRadius, fontSize} = getComputedStyle(el); return [el.offsetHeight, position, display, borderRadius, fontSize]; })); };
    assert.deepEqual(await looks('一'), await looks('一样'));
    await page.goto(pages.address('一'));
    await page.getByRole('button', {name: 'Edit', exact: true}).click();
    await until(async () => forbids.test(await page.locator('html-notebook output').textContent()));
    await page.getByRole('button', {name: 'Contents', exact: true}).click();
    await page.keyboard.type('一');
    await until(async () => forbids.test(await page.locator('#p0 section p').textContent()));
    assert.deepEqual(await page.locator('#p0 section a').allTextContents(), ['一', '一样']);
    await page.getByRole('link', {name: '一样', exact: true}).click();
    await page.waitForURL(url => url.href.split('#')[0] === pages.address('一样'));
  } finally { await pages.close(); }
});

test('a page Orca holds back is led on by the program', {skip: process.platform === 'win32' || Boolean(process.env.BROWSER)}, async () => {
  const bin = await fs.mkdtemp(path.join(os.tmpdir(), 'orca-'));
  // It lists the tabs there are, and keeps what it was asked.
  await fs.writeFile(path.join(bin, 'orca'), `#!${process.execPath}
const fs = require('node:fs'), said = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(path.join(bin, 'said'))}, JSON.stringify(said) + '\\n');
console.log(said[0] === 'tab' ? fs.readFileSync(${JSON.stringify(path.join(bin, 'tabs'))}, 'utf8') : '{"result":{}}');`, {mode: 0o755});
  const pages = await running({'工作/甲/一': '<p>一</p><p><a href="../乙/二 1%23.html">去二</a> <a href="#x">这里</a></p>', '工作/乙/二 1#': '<p>二</p>'.repeat(80) + '<p>最后</p>'}, {PATH: bin + path.delimiter + process.env.PATH, LOCALAPPDATA: bin});
  try {
    const page = await browser.newPage({userAgent: 'Chrome/156 Electron/45'});
    await page.goto(pages.address('工作/甲/一'));
    // Orca's refusal: nothing happens.
    const client = await page.context().newCDPSession(page);
    await client.send('Fetch.enable', {patterns: [{urlPattern: 'file://*', resourceType: 'Document'}]});
    client.on('Fetch.requestPaused', ({requestId}) => client.send('Fetch.failRequest', {requestId, errorReason: 'Aborted'}));
    const tabs = () => fs.writeFile(path.join(bin, 'tabs'), JSON.stringify({result: {tabs: [{browserPageId: 'other', url: pages.address('工作/甲/一')}, {browserPageId: 'this', url: page.url()}]}}));
    await page.exposeFunction('listed', tabs);
    await page.evaluate(() => { const was = history.replaceState.bind(history); history.replaceState = (...given) => { was(...given); listed(); }; });
    const said = async () => (await fs.readFile(path.join(bin, 'said'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).map(it => JSON.parse(it));
    const led = async at => { for (let i = 0; i < 100 && (await said()).length < at; i++) await page.waitForTimeout(50); return (await said())[at - 1]; };
    const to = `${pathToFileURL(path.join(pages.root, '.open.html')).href}#${['工作', '乙', '二 1#.html'].map(encodeURIComponent).join('/')}`;
    await page.getByText('这里').click();
    await page.waitForTimeout(500);
    assert.equal((await said()).length, 0, 'a place in the page itself');
    await page.getByText('去二').click();
    assert.deepEqual(await led(2), ['goto', '--page', 'this', '--url', to, '--json']);
    await page.getByRole('button', {name: 'Contents'}).click();
    await page.keyboard.type('最后');
    await page.locator('#p0 section small').last().click();
    const at = (await led(4))[4];
    assert.equal(at, to + '#%3A~:text=' + encodeURIComponent('最后'));
    const other = await browser.newPage();
    await other.goto(at);
    await until(() => other.evaluate(() => document.querySelector('p:last-of-type')?.getBoundingClientRect().bottom <= innerHeight));
    assert.equal(other.url().split('#')[0], pages.address('工作/乙/二 1#'));
    await fs.rename(pages.file('工作/乙/二 1#'), pages.file('工作/三'));
    await page.getByText('去二').click();
    assert.equal((await led(6))[4], to.replace(/#.*/, '#' + ['工作', '三.html'].map(encodeURIComponent).join('/')), 'where it is now');
  } finally { await pages.close(); await fs.rm(bin, {recursive: true, force: true}); }
});

/** what is on the screen is the file, also when it is written elsewhere or moved. */
test('an open page follows its file', async () => {
  const pages = await running({'工作/甲/一': '<h1>一</h1><textarea></textarea>' + '<p>很长</p>'.repeat(80), '工作/二': '<p>二</p>'});
  try {
    const page = await browser.newPage({viewport: {width: 800, height: 600}});
    // Written again before the page has looked at its file for the first time.
    await page.goto(pages.address('工作/二'));
    await pages.put('工作/二', '<p>二，又写了一次</p>');
    await page.getByText('又写了一次').waitFor({timeout: 6000});
    await page.goto(pages.address('工作/甲/一'));
    const settled = () => page.waitForTimeout(2200);
    await settled();
    await page.evaluate(() => { window.same = true; scrollTo(0, 700); });
    await settled();
    assert.equal(await page.evaluate(() => window.same), true, 'nothing written, nothing loaded');
    // Whoever wrote it left out the bar's line: it is loaded once that is there again.
    await fs.writeFile(pages.file('工作/甲/一'), '<h1>新的</h1><textarea></textarea>' + '<p>很长</p>'.repeat(80));
    await settled();
    assert.equal(await page.evaluate(() => window.same), true);
    pages.check();
    await page.getByText('新的').waitFor({timeout: 5000});
    assert.equal(await page.evaluate(() => scrollY), 700, 'where it was read');
    await settled();
    // Not under the person's hands.
    await page.evaluate(() => scrollTo(0, 0));
    await page.locator('textarea').fill('写到一半');
    await pages.put('工作/甲/一', '<h1>又新的</h1>');
    await page.waitForTimeout(3500);
    assert.equal(await page.locator('textarea').inputValue(), '写到一半');
    await page.locator('textarea').blur();
    await page.getByText('又新的').waitFor({timeout: 5000});
    await settled();
    await fs.mkdir(path.dirname(pages.file('读书/别名')), {recursive: true});
    await fs.rename(pages.file('工作/甲/一'), pages.file('读书/别名'));
    pages.check();
    await page.waitForURL(pages.address('读书/别名'), {timeout: 6000});
    await settled();
    // Also when it is thrown away, and nobody checks. Deleted it stays on the screen.
    await fs.mkdir(path.dirname(pages.file('Trash/别名')), {recursive: true});
    await fs.rename(pages.file('读书/别名'), pages.file('Trash/别名'));
    await page.waitForURL(pages.address('Trash/别名'), {timeout: 8000});
    await settled();
    await fs.rm(pages.file('Trash/别名'));
    await settled();
    assert.equal(page.url(), pages.address('Trash/别名'));
    assert.equal(await page.getByText('又新的').isVisible(), true);
  } finally { await pages.close(); }
});

/** The bar asks the program where a link leads now, and the browser does with it what it always does. */
test('a link leads to what was moved since the page was opened', async () => {
  const long = '<p>很长</p>'.repeat(80), pages = await running({'工作/一': '<h1>一</h1><p><a href="二.html?a=1#x">二</a> <a href="三.html">三</a> <a href="四.html">四</a></p>', '工作/二': `<h1>二</h1>${long}<h2 id="x">下面</h2>${long}`, '工作/三': '<h1>三</h1>', '工作/四': '<h1>四</h1>'});
  const move = async (name, to) => { await fs.mkdir(path.dirname(pages.file(to)), {recursive: true}); await fs.rename(pages.file(name), pages.file(to)); };
  const served = name => `http://127.0.0.1:${pages.port}/k1/html-notebook/${name.split('/').map(encodeURIComponent).join('/')}.html`;
  try {
    for (const address of [pages.address, served]) {
      const page = await browser.newPage(), link = name => page.getByRole('link', {name, exact: true});
      await page.goto(address('工作/一'));
      await move('工作/二', '别处/二 #2');
      await link('二').click();
      await page.waitForURL(address('别处/二 #2') + '?a=1#x');
      assert.ok(await page.evaluate(() => scrollY) > 500, 'and there to the same place');
      // Both of them, while the page is on the screen, and into a new tab.
      await page.goto(address('工作/一'));
      await move('工作/三', '别处/三');
      await move('工作/一', '一');
      let [beside] = await Promise.all([page.context().waitForEvent('page'), link('三').click({modifiers: ['ControlOrMeta']})]);
      await beside.waitForURL(address('别处/三'));
      await beside.close();
      await move('别处/三', 'Trash/三');
      [beside] = await Promise.all([page.context().waitForEvent('page'), link('三').click({button: 'middle'})]);
      await beside.waitForURL(address('Trash/三'));
      // What was thrown away has its bar. The folder it lies in is not in Contents.
      await beside.getByRole('button', {name: 'Contents', exact: true}).waitFor();
      await beside.getByRole('button', {name: 'Trash', exact: true}).click();
      assert.equal(await beside.locator('#p1').isVisible(), false, 'no empty box');
      await beside.close();
      // What is nowhere is said to be so, and the page stays.
      await page.goto(address('一'));
      await fs.rm(pages.file('工作/四'));
      await link('四').click();
      await page.locator('output', {hasText: '工作/四.html is not there'}).waitFor();
      assert.equal(page.url(), address('一'));
      assert.equal(await pages.says('一'), '<h1>一</h1><p><a href="别处/二%20%232.html?a=1#x">二</a> <a href="Trash/三.html">三</a> <a href="工作/四.html">四</a></p>');
      await page.close();
      await move('一', '工作/一'); await move('别处/二 #2', '工作/二'); await move('Trash/三', '工作/三'); await pages.put('工作/四', '<h1>四</h1>');
      pages.check();
    }
    // Without the program a link leads where it says, and so it does with one that never answers.
    const page = await browser.newPage(), third = page.getByRole('link', {name: '三', exact: true});
    await page.goto(pages.address('工作/一'));
    await pages.stop();
    await third.click();
    await page.waitForURL(pages.address('工作/三'));
    const deaf = http.createServer(() => {});
    await new Promise(done => deaf.listen(pages.port, '127.0.0.1', done));
    try {
      await page.goto(pages.address('工作/一'));
      await page.waitForTimeout(3000);
      await third.click();
      await page.waitForURL(pages.address('工作/三'), {timeout: 3000});
    } finally { deaf.close(); deaf.closeAllConnections(); }
  } finally { await pages.close(); }
});

test('inside an app the program shows the page, and it is all there', async () => {
  // As in DSH: another place than the program's, and only a part of the window.
  let pages;
  const app = http.createServer((request, reply) => reply.setHeader('Content-Type', 'text/html').end(`<iframe width=700 height=500 sandbox="allow-scripts allow-same-origin allow-popups" src="http://127.0.0.1:${pages.port}/k1/html-notebook/${encodeURIComponent('工作')}/${encodeURIComponent('一')}.html"></iframe>`));
  await new Promise(done => app.listen(0, '127.0.0.1', done));
  pages = await running({'工作/一': `<h1>一</h1><p>甲</p><p>$x^2$</p><img src="图.svg"><a href="二.html">二</a> <a href="http://127.0.0.1:${app.address().port}/">外面</a>`, '工作/二': '<h1>二</h1>'});
  await fs.writeFile(path.join(pages.root, '工作/图.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>');
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${app.address().port}/`);
    const frame = page.frameLocator('iframe');
    await frame.locator('.katex').first().waitFor();
    assert.equal(await frame.locator('img').evaluate((it) => it.decode().then(() => it.naturalWidth)), 9);
    await frame.getByRole('button', {name: 'Edit', exact: true}).click();
    await frame.frameLocator('iframe').getByText('甲').click();
    await page.keyboard.press('End');
    await page.keyboard.type('乙');
    await frame.getByRole('button', {name: 'Done', exact: true}).click();
    await frame.getByText('甲乙').waitFor();
    await frame.getByRole('button', {name: 'Edit', exact: true}).waitFor();
    assert.match(await pages.says('工作/一'), /<p>甲乙<\/p><p>\$x\^2\$<\/p>/);
    const beside = page.waitForEvent('popup');
    await frame.getByRole('link', {name: '外面'}).click();
    await beside;
    await frame.getByRole('link', {name: '二'}).click();
    await frame.getByRole('heading', {name: '二'}).waitFor();
    await frame.getByRole('button', {name: /Contents/}).click();
    await frame.getByRole('link', {name: '一', exact: true}).click();
    await frame.getByText('甲乙').waitFor();
  } finally { app.close(); app.closeAllConnections(); await pages.close(); }
});

/** What a page names on this computer, by a link or only in its words, is opened by the program: a browser cannot, and an app will not. */
test('a file or a folder is opened where it lies', {skip: process.platform !== 'linux'}, async () => {
  const bin = await fs.mkdtemp(path.join(os.tmpdir(), '桌面 ')), kept = path.join(bin, 'opened');
  // A desktop that only keeps what it was asked to open.
  await fs.writeFile(path.join(bin, 'xdg-open'), `#!/bin/sh\nprintf '%s\\n' "$1" >> '${kept}'\n`, {mode: 0o755});
  const films = path.join(bin, '片子 一'), film = path.join(films, '成片 100%.mp4'), script = path.join(films, 'run.sh');
  await fs.mkdir(films);
  for (const it of [film, script]) await fs.writeFile(it, '');
  const text = `<p><a href="素材/图.svg">图</a> <a href="素材/">素材</a> <a href="${pathToFileURL(film).href}">成片</a> <a href="file://${film}">没编码</a> <a href="file://${script}">脚本</a>
<a href="file://${films}/没有.mp4">没有</a> <a href="file://elsewhere/x.mp4">别的电脑</a> <a href="二.html">二</a></p>
<p id="words">成片放在${film}，49 MB。脚本 ${script}:12，旧的 ${films}/旧的.mp4，都在 ${films}/ 里。</p><p id="more"><code>${films}</code> <code>${films}…</code> https://a.b${film}</p><p id="row" style="display: flex">成片在 ${film} 里</p>`;
  const pages = await running({'工作/一': text, '工作/二': '<h1>二</h1>'}, {PATH: bin + path.delimiter + process.env.PATH});
  await fs.mkdir(path.join(pages.root, '工作/素材'));
  await fs.writeFile(path.join(pages.root, '工作/素材/图.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>');
  const opened = async () => (await fs.readFile(kept, 'utf8').catch(() => '')).split('\n').filter(Boolean);
  try {
    // As a file, and as an app shows it.
    for (const address of [pages.address('工作/一'), `http://127.0.0.1:${pages.port}/k1/html-notebook/${encodeURIComponent('工作')}/${encodeURIComponent('一')}.html`]) {
      const page = await browser.newPage(), bar = page.locator('output'), link = name => page.getByRole('link', {name, exact: true});
      const opens = async (it, what, says) => { await fs.rm(kept, {force: true}); await it.click(); await page.locator('output', {hasText: says}).waitFor(); for (let i = 0; what && i < 40 && !(await opened()).length; i++) await page.waitForTimeout(25); assert.deepEqual(await opened(), what ? [what] : []); };
      await page.goto(address);
      await page.locator('#words a').nth(2).waitFor();
      await opens(link('图'), path.join(pages.root, '工作/素材/图.svg'), 'Opened 图.svg');
      await opens(link('素材'), path.join(pages.root, '工作/素材') + '/', 'Opened 素材');
      await opens(link('成片'), film, 'Opened 成片 100%.mp4');
      await opens(link('没编码'), film, 'Opened 成片 100%.mp4');
      await opens(link('脚本'), films, 'run.sh is selected in its folder');
      await opens(link('没有'), '', '没有.mp4 is not there');
      await opens(link('别的电脑'), '', 'elsewhere/x.mp4 is not there');
      // Before it is opened the bar says where it lies.
      await page.mouse.move(0, 200);
      const before = await bar.textContent();
      await link('成片').hover();
      assert.equal(await bar.textContent(), film);
      await link('图').hover();
      assert.equal(await bar.textContent(), '工作/素材/图.svg');
      await link('二').hover();
      assert.equal(await bar.textContent(), before);
      // In the words, too, and only what is there.
      assert.deepEqual(await page.locator('#words a').allTextContents(), [film, script, films + '/']);
      assert.deepEqual(await page.locator('#more a').allTextContents(), [films]);
      assert.equal(await page.locator('#row a').count(), 0, 'the words stay in one piece');
      await opens(page.locator('#words a').first(), film, 'Opened 成片 100%.mp4');
      await opens(page.locator('#words a').nth(2), films, 'Opened 片子 一');
      assert.equal(await page.locator('#words').textContent(), `成片放在${film}，49 MB。脚本 ${script}:12，旧的 ${films}/旧的.mp4，都在 ${films}/ 里。`);
      assert.equal(await pages.says('工作/一'), text, 'the file stays as it is');
      await page.close();
    }
    // Without the program the browser shows what it can.
    const page = await browser.newPage();
    await pages.stop();
    await page.goto(pages.address('工作/一'));
    await page.getByRole('link', {name: '图', exact: true}).click();
    await page.waitForURL(/%E5%9B%BE\.svg$/);
  } finally { await pages.close(); await fs.rm(bin, {recursive: true, force: true}); }
});

/** a page looks as it says, or as the browser shows it: the bar gives it nothing. One that names a template has its looks, while it is written in too. */
test('a page has its own looks, or those of the template it names', async () => {
  const pages = await running({'工作/普通': '<h1>一</h1>', '工作/引用': '<link rel="stylesheet" href=".笔记.css"><h1>二</h1>', '模板/笔记': '<style>h1{color:rgb(1, 2, 3);font-size:41px}body{max-width:500px}</style><h1>样子</h1>'});
  try {
    const page = await browser.newPage(), looks = it => it.locator('h1').evaluate(el => [getComputedStyle(el).color, getComputedStyle(el).fontSize, getComputedStyle(document.body).maxWidth, document.querySelectorAll('style').length]);
    await page.goto(pages.address('工作/普通'));
    assert.deepEqual(await looks(page), ['rgb(0, 0, 0)', '32px', 'none', 0]);
    await page.goto(pages.address('工作/引用'));
    assert.deepEqual(await looks(page), ['rgb(1, 2, 3)', '41px', '500px', 0]);
    await page.getByRole('button', {name: 'Edit', exact: true}).click();
    await page.locator('output', {hasText: 'Editing'}).waitFor();
    assert.deepEqual((await looks(page.frameLocator('iframe'))).slice(0, 3), ['rgb(1, 2, 3)', '41px', '500px']);
    await page.frameLocator('iframe').locator('h1').click();
    await page.keyboard.press('End');
    await page.keyboard.type('三');
    const loaded = page.waitForEvent('load');
    await page.keyboard.press('Escape');
    await loaded;
    assert.equal(await pages.says('工作/引用'), '<link rel="stylesheet" href=".笔记.css"><h1>二三</h1>');
    // The template itself is seen as what it is.
    await page.goto(pages.address('模板/笔记'));
    assert.deepEqual(await looks(page), ['rgb(1, 2, 3)', '41px', '500px', 1]);
  } finally { await pages.close(); }
});

/** the bar has the program put the page on the clipboard as a file. */
test('a page opened as a file is copied from its bar', async () => {
  const pages = await running({'工作/统计': '<style>p{color:red}</style><p>一</p>', '工作/摘要': '<p>二</p>'});
  try {
    const page = await browser.newPage();
    const copy = async name => { await page.goto(pages.address(name)); await page.getByRole('button', {name: 'Copy', exact: true}).click(); };
    const says = page.locator('output', {hasText: 'Saved as'});
    await copy('工作/统计');
    await says.waitFor();
    assert.equal(await fs.readFile((await says.textContent()).replace('Saved as ', ''), 'utf8'), '\uFEFF<style>p{color:red}</style><p>一</p>\n');
    await copy('工作/摘要');
    await says.waitFor();
    assert.match(await fs.readFile((await says.textContent()).replace('Saved as ', ''), 'utf8'), /^\uFEFF<p>二<\/p>\n$/);
    await pages.stop();
    await copy('工作/统计');
    await page.locator('output', {hasText: 'is not running'}).waitFor();
    // It listens elsewhere now: an open page finds it again.
    const other = http.createServer((request, reply) => reply.end('{}'));
    await new Promise(done => other.listen(pages.port, '127.0.0.1', done));
    try {
      await pages.serve();
      await page.getByRole('button', {name: 'Copy', exact: true}).click();
      await says.waitFor();
    } finally { other.close(); }
  } finally { await pages.close(); }
});

/** a page opened as a file is written in where it is read; the page stays the file, and nothing but the words typed changes in it. */
test('a formula in LaTeX is drawn to be read, written in as it is, and goes along drawn in a copy', async () => {
  const text = String.raw`<h1>公式</h1><p id="a">质能 \(E=mc^2\)，概率 $p_\theta(x)$，每个 $n$。</p>
$$\begin{cases} a &amp; x &lt; 0 \\ b & \text{否则} \end{cases}$$
<p id="b">花了 $100 和 $200，$this->get($x)，写成 $$...$$ 即可，错的 \(\frac{1\)。</p><pre>\(x^2\)</pre>`;
  const notebook = await running({'公式': text, '自己画': '<script src="https://localhost:1/mathjax.js"></script><p>\\(x\\)</p>', '没有': '<p>一共 $5</p>'}), context = await browser.newContext({viewport: {width: 700, height: 420}});
  try {
    const page = await context.newPage(), count = () => page.locator('.katex').count();
    await page.goto(notebook.address('公式'));
    await page.waitForSelector('.katex');
    assert.equal(await count(), 4);
    assert.equal(await page.locator('.katex-display').count(), 1);
    assert.equal(await page.locator('#b').textContent(), String.raw`花了 $100 和 $200，$this->get($x)，写成 $$...$$ 即可，错的 \(\frac{1\)。`);
    assert.equal(await page.locator('pre').textContent(), String.raw`\(x^2\)`);
    assert.ok(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('16px KaTeX_Main') && [...document.fonts].some(it => it.family.includes('KaTeX') && it.status === 'loaded'))));
    if (process.env.SHOTS) await page.screenshot({path: path.join(process.env.SHOTS, 'read.png')});

    await page.getByRole('button', {name: 'Edit'}).click();
    const inside = page.frameLocator('html > iframe');
    await inside.locator('#a').waitFor();
    assert.match(await inside.locator('#a').textContent(), /\\\(E=mc\^2\\\)/);
    if (process.env.SHOTS) await page.screenshot({path: path.join(process.env.SHOTS, 'edit.png')});
    await page.waitForFunction(() => [...document.documentElement.children].at(-1).localName === 'iframe' && document.querySelector('html > html-notebook').shadowRoot.textContent.includes('Done'));
    await inside.locator('#a').evaluate(it => { const at = it.firstChild, place = at.data.indexOf('^2') + 2; getSelection().collapse(at, place); });
    await page.keyboard.type('+1');
    const loaded = page.waitForEvent('load');
    await page.keyboard.press('Escape');
    await loaded;
    assert.equal(await notebook.says('公式'), text.replace('mc^2', 'mc^2+1'));
    await page.waitForSelector('.katex');
    assert.match(await page.locator('#a annotation').first().textContent(), /mc\^2\+1/);

    await page.goto(notebook.address('自己画'));
    await page.waitForTimeout(300);
    assert.equal(await count(), 0);

    // Without the program the bar says why there are none, and leads on; as soon as it runs they are there.
    await notebook.stop();
    await page.goto(notebook.address('没有'));
    await page.waitForTimeout(300);
    assert.equal(await page.locator('output').textContent(), '');
    await page.getByRole('button', {name: 'Contents'}).click();
    await page.getByRole('link', {name: '公式'}).click();
    await page.locator('output', {hasText: 'The formulas are not drawn yet. HTML Notebook is not running.'}).waitFor();
    assert.equal(await count(), 0);
    if (process.env.SHOTS) await page.screenshot({path: path.join(process.env.SHOTS, 'off.png')});
    await page.getByRole('button', {name: 'Contents'}).click();
    await page.getByRole('link', {name: '没有'}).waitFor();
    await notebook.serve();
    await page.waitForSelector('.katex', {timeout: 10_000});
    assert.equal(await count(), 4);
    assert.equal(await page.locator('output').textContent(), '');

    const {key, port} = JSON.parse(await fs.readFile(path.join(notebook.root, '.program/server.json'), 'utf8'));
    if (process.platform !== 'win32') {
      const copy = async name => { const {says} = await fetch(`http://127.0.0.1:${port}/page?${new URLSearchParams({key, do: 'copy', page: name})}`, {method: 'POST', body: ''}).then(it => it.json()); return says.replace('Saved as ', ''); };
      const plain = await copy('没有');
      assert.doesNotMatch(await fs.readFile(plain, 'utf8'), /KaTeX/);
      const alone = await copy('公式');
      await notebook.stop();
      await page.goto(pathToFileURL(alone).href);
      assert.equal(await count(), 4);
      assert.ok(await page.evaluate(() => document.fonts.ready.then(() => [...document.fonts].some(it => it.family.includes('KaTeX') && it.status === 'loaded'))));
      if (process.env.SHOTS) await page.screenshot({path: path.join(process.env.SHOTS, 'copy.png')});
      await fs.rm(plain);
      await fs.rm(alone);
    }
  } finally { await context.close(); await notebook.close(); }
});

test('a page opened as a file is written in on the same page', async () => {
  const weekly = '<h1>周报</h1>\n<p>第一段</p>\n<ul><li>甲<li>乙</ul>\n<table><tr><td>格子</td></tr></table>\n<!-- 记号 -->\n<p><a href="别的.html">链接</a>和字</p>\n<details open><summary>标题</summary><p>里面</p></details>\n' + '<p>很长</p>\n'.repeat(60).trimEnd();
  const pages = await running({
    '工作/周报': weekly,
    '工作/粗细': '<p>前<b class="x">粗的</b>后</p><h2>题</h2><p>段</p>',
    '工作/统计': '<!doctype html><html><head><style>td{padding:2px}</style></head><body><p>写的字</p><p id="n"></p><table id="t"><tr><td>乙</td></tr><tr><td>甲</td></tr></table>' +
      '<script>n.textContent = "共 2 条"; const rows = [...t.rows]; t.tBodies[0].append(...rows.reverse())</script></body></html>',
  });
  try {
    const page = await browser.newPage({viewport: {width: 800, height: 600}});
    const failures = [];
    page.on('pageerror', failure => failures.push(failure.message));
    // Orca, and an extension in a browser, hear every key before the page does.
    await page.addInitScript(() => { for (const type of ['keydown', 'beforeinput', 'input']) window.addEventListener(type, () => {}, true); });
    const press = name => page.getByRole('button', {name, exact: true}).click();
    const says = text => page.locator('output', {hasText: text}).waitFor();
    const inside = page.frameLocator('iframe');
    // Out of writing: what was written is loaded again.
    const read = async () => { const loaded = page.waitForEvent('load'); await page.keyboard.press('Escape'); await loaded; await page.waitForFunction(() => !document.querySelector('html > iframe')); };

    await page.goto(pages.address('工作/周报'));
    const layout = () => page.evaluate(() => [document.documentElement.scrollHeight, scrollY, ...[...document.body.querySelectorAll('p,li,td')].slice(0, 9).map(it => it.getBoundingClientRect().top)]);
    const before = await layout();
    // In and out again with nothing typed: nothing is kept, and the bar says nothing.
    await press('Edit'); await says('Editing'); await press('Done');
    await page.getByRole('button', {name: 'Edit', exact: true}).waitFor();
    assert.equal(await page.locator('output').textContent(), '');
    await page.getByText('第一段').click();
    await page.keyboard.type('读的时候');
    assert.equal(await page.getByText('第一段').textContent(), '第一段', 'reading writes nothing');
    assert.equal(await pages.says('工作/周报'), weekly);
    await press('Edit');
    await says('Editing');
    assert.deepEqual(await layout(), before, 'nothing moves');
    // The cursor is where the last click was, and a link is only words.
    await page.keyboard.press('End');
    await page.keyboard.type('XYZ<');
    await inside.getByText('链接').click();
    await page.keyboard.press('End');
    await page.keyboard.type('加的');
    await inside.getByText('格子').click();
    await page.keyboard.press('End');
    await page.keyboard.type('一');
    await says('Saved');
    assert.match(page.url(), /%E5%91%A8%E6%8A%A5\.html$/, 'still the same file');
    let now = weekly.replace('第一段', '第一段XYZ&lt;').replace('和字', '和字加的').replace('格子', '格子一');
    assert.equal(await pages.says('工作/周报'), now);

    // An AI writes elsewhere in it meanwhile: both stay.
    now = now.replace('<summary>标题', '<summary>AI 的标题');
    await pages.put('工作/周报', now);
    // Whatever the last second brought is kept before reading goes on.
    await inside.getByText('甲').click();
    await page.keyboard.press('End');
    await page.keyboard.type('Y');
    await read();
    now = now.replace('<li>甲', '<li>甲Y');
    assert.equal(await pages.says('工作/周报'), now);
    // What is read then is the file, not what was typed in.
    assert.equal(await page.locator('li').first().textContent(), '甲Y');
    assert.equal(await page.evaluate(() => document.querySelectorAll('[contenteditable=true]').length), 0);
    await page.getByText('乙').click();
    await page.keyboard.type('不算');
    assert.equal(await page.getByText('乙').textContent(), '乙\n'.trim());
    await page.getByText('AI 的标题').click();
    assert.equal(await page.locator('body details').evaluate(it => it.open), false, 'reading, a click folds');

    // Written elsewhere meanwhile: what is written in is the file as it is now.
    await pages.put('工作/周报', '<p>别处改的</p>');
    await press('Edit');
    await says('Editing');
    await inside.getByText('别处改的').click();
    await page.keyboard.press('End');
    // The same words changed by both: the person's stay, and it is said.
    await pages.put('工作/周报', '<p>别处又改的</p>');
    await page.keyboard.type('W');
    await says('yours was kept');
    assert.equal(await pages.says('工作/周报'), '<p>别处改的W</p>');
    // The page is gone: nothing is written, and what was typed is not left.
    await fs.rename(pages.file('工作/周报'), pages.file('工作/搬走'));
    await page.keyboard.type('Z');
    await says('Not saved: This page is gone');
    await page.keyboard.press('Escape');
    await says('Not saved');
    assert.equal(await page.getByRole('button', {name: 'Done', exact: true}).count(), 1, 'what is not kept is not left');
    await fs.rename(pages.file('工作/搬走'), pages.file('工作/周报'));
    // With nothing more typed, leaving tries the same words again.
    await read();
    // Someone's work gave way: that is still said.
    await says('yours was kept');
    assert.equal(await pages.says('工作/周报'), '<p>别处改的WZ</p>');

    // Bold and italic change the words that are picked and nothing else, by two buttons above them or by the keys; pressed once more, they are as they were.
    await page.goto(pages.address('工作/粗细'));
    await press('Edit'); await says('Editing');
    const body = inside.locator('body'), bold = inside.getByTitle('Bold'), italic = inside.getByTitle('Italic'), weighed = await pages.says('工作/粗细');
    const written = text => until(async () => await pages.says('工作/粗细') === text);
    assert.equal(await bold.isVisible(), false);
    // The browser does nothing of its own with these keys, be they in no line yet or on the bar.
    const left = await page.evaluateHandle(() => { const left = []; for (const it of [document.querySelector('iframe').contentWindow, window]) it.addEventListener('keydown', ({key, defaultPrevented}) => { if (key !== 'Control') left.push(key + defaultPrevented); }); return left; });
    for (const key of 'biu') await page.keyboard.press('Control+' + key);
    await page.getByRole('button', {name: 'Contents', exact: true}).focus();
    for (const key of 'biu') await page.keyboard.press('Control+' + key);
    assert.deepEqual(await left.jsonValue(), [...'biubiu'].map(key => key + true));
    await inside.getByText('段').dblclick();
    assert.ok(await bold.evaluate(it => it.getBoundingClientRect().bottom <= it.ownerDocument.getSelection().getRangeAt(0).getBoundingClientRect().top), 'above the words');
    await bold.click(); await italic.click();
    await written(weighed.replace('段', '<b><i>段</i></b>'));
    assert.equal(await body.evaluate(it => String(it.ownerDocument.getSelection())), '段', 'still picked');
    await bold.click();
    await written(weighed.replace('段', '<i>段</i>'));
    await italic.click();
    await written(weighed);
    await page.keyboard.press('ArrowRight');
    await bold.waitFor({state: 'hidden'});
    // Bold words with a look of their own keep that, and those of a heading are bold by themselves.
    for (const [text, plain] of [['粗的', '<b class="x"><span style="font-weight:normal">粗的</span></b>'], ['题', '<h2><span style="font-weight:normal">题</span></h2>']]) {
      await inside.getByText(text).click();
      await page.keyboard.press('Home');
      if (text === '粗的') await page.keyboard.press('ArrowRight');
      for (const one of text) await page.keyboard.press('Shift+ArrowRight');
      await page.keyboard.press('Control+b');
      await written(weighed.replace(text === '题' ? '<h2>题</h2>' : '<b class="x">粗的</b>', plain));
      await page.keyboard.press('Control+b');
      await written(weighed);
    }
    // With nothing picked it is what is written next.
    await inside.getByText('段').click();
    await page.keyboard.press('End');
    await page.keyboard.press('Control+b');
    await page.keyboard.type('x');
    await written(weighed.replace('段', '段<b>x</b>'));
    await page.keyboard.press('Backspace');
    await written(weighed);
    // Whatever more there is to words is an agent's to change: the page stays as it is, and the bar says so.
    await page.keyboard.press('Control+u');
    await says('leave it a comment');
    // Words that a heading takes in look like the heading at once: the page keeps no other looks.
    await inside.getByText('题').click();
    await page.keyboard.press('End');
    await page.keyboard.press('Delete');
    assert.equal(await body.evaluate(it => new Set([...it.querySelectorAll('h2, h2 *')].filter(one => one.textContent.replaceAll('\uFEFF', '')).map(one => getComputedStyle(one).font)).size), 1);
    await read();
    assert.equal(await pages.says('工作/粗细'), '<p>前<b class="x">粗的</b>后</p><h2>题段</h2>');

    // A page with a script: only what it says itself can be written in, wherever the script has put it.
    const counted = await pages.says('工作/统计');
    await page.goto(pages.address('工作/统计'));
    await press('Edit');
    await says('Editing');
    assert.deepEqual(await inside.locator('td').allTextContents(), ['甲', '乙']);
    await inside.getByText('共 2 条').click();
    await page.keyboard.type('不行');
    assert.equal(await inside.locator('#n').textContent(), '共 2 条');
    await inside.getByText('写的字').click();
    await page.keyboard.press('End');
    await page.keyboard.type('好');
    await says('Saved');
    assert.equal(await pages.says('工作/统计'), counted.replace('写的字', '写的字好'));
    await page.keyboard.press('Escape');
    await page.locator('iframe').waitFor({state: 'detached'});
    assert.deepEqual(failures, []);
  } finally { await pages.close(); }
});

test('what is picked, ticked and filled in while reading is in the file, and nothing else in it changes', async () => {
  // A script gives the rows other words and another order as soon as the page is opened.
  const row = (what, days) => `<tr data-days=${days}><td><INPUT type='checkbox'></td><td>${what}</td><td></td><td><input size=9 /></td></tr>`;
  const list = `<h1>待办</h1>\n<table id="t"><tbody>\n${row('交房租', 9)}\n${row('买菜', 1)}\n${row('写周报', 4)}\n</tbody></table>
<button id="all">Tick all</button> <input type="search" id="look"> <input type="password" id="word">
<script>for (const it of t.rows) it.cells[2].textContent = it.dataset.days + ' days'; t.tBodies[0].append(...[...t.rows].sort((a, b) => a.dataset.days - b.dataset.days));
document.getElementById('all').onclick = () => t.querySelectorAll('[type=checkbox]').forEach(it => { it.checked = true; });</script>`;
  const form = '<p>状态 <label><input type=radio name=s checked="checked">关注</label> <label><input type="radio" name=\'s\'>不看</label></p>\n<select id=pick><option>一<option value="b" selected>二<option>三</select>\n<textarea id=note>\n旧 &amp; 的</textarea>\n<input id="size" type="range" max="9" value="3"> <input id="day" type=date>';
  const drawn = '<ul id="u"></ul><p id="n"><textarea hidden id="data">[]</textarea></p>\n<script>u.innerHTML = \'<li><input type="checkbox"> a</li>\'; if (location.search) u.onchange = () => { data.value = \'["<a>"]\'; };</script>';
  const pages = await running({'清单': list, '表单': form, '画的': drawn});
  try {
    const context = await browser.newContext(), page = await context.newPage(), failures = [], says = text => page.locator('output', {hasText: text}).waitFor();
    page.on('pageerror', failure => failures.push(failure.message));
    const becomes = async (name, text) => { for (let i = 0; i < 100 && await pages.says(name) !== text; i++) await page.waitForTimeout(30); assert.equal(await pages.says(name), text); };
    const line = what => page.getByRole('row', {name: what}), box = what => line(what).getByRole('checkbox'), note = what => line(what).getByRole('textbox');
    await page.goto(pages.address('清单'));
    assert.match(await page.locator('table').innerText(), /买菜[^]*写周报[^]*交房租/);
    await box('买菜').click();
    let now = list.replace(row('买菜', 1), it => it.replace("'checkbox'", "'checkbox' checked"));
    await becomes('清单', now);
    await says('Saved');
    await note('写周报').click();
    await page.keyboard.type('"<&');
    now = now.replace(row('写周报', 4), it => it.replace('size=9 />', 'size=9 value="&quot;&lt;&amp;" />'));
    await becomes('清单', now);
    // What is only looked for, and what nobody is to read.
    for (const id of ['look', 'word']) { await page.locator('#' + id).click(); await page.keyboard.type('x'); }
    // What a script does with the click of a person counts, too.
    await page.getByRole('button', {name: 'Tick all'}).click();
    now = now.replaceAll("'checkbox'>", "'checkbox' checked>");
    await becomes('清单', now);

    // An agent writes in it at the same time: both stay, and the page is loaded again only when the person is done.
    await page.evaluate(() => { window.same = true; });
    await note('交房租').click();
    await page.keyboard.type('转');
    now = now.replace('待办', '本周待办');
    await pages.put('清单', now);
    await page.keyboard.type('账');
    now = now.replace(/(交房租.*size=9)/, '$1 value="转账"');
    await becomes('清单', now);
    await page.waitForTimeout(1700);
    assert.equal(await page.evaluate(() => window.same), true);
    await page.evaluate(() => document.activeElement.blur());
    await page.getByRole('heading', {name: '本周待办'}).waitFor();
    assert.equal(await note('交房租').inputValue(), '转账');
    // Another window follows, and this one is not loaded again by what it has written itself.
    const other = await context.newPage();
    await other.goto(pages.address('清单'));
    await other.waitForTimeout(1700);
    await page.bringToFront();
    await page.waitForTimeout(1700);
    await page.evaluate(() => { window.same = true; });
    await box('买菜').click();
    now = now.replace(/(买菜)/, '$1').replace(`<tr data-days=1><td><INPUT type='checkbox' checked>`, `<tr data-days=1><td><INPUT type='checkbox'>`);
    await becomes('清单', now);
    await other.bringToFront();
    await other.waitForFunction(() => document.querySelectorAll(':checked').length === 2);
    await other.close();
    await page.bringToFront();
    await page.waitForTimeout(1700);
    assert.equal(await page.evaluate(() => window.same), true);

    // Without the program it says so, and keeps it when the program is there again.
    await pages.stop();
    await box('买菜').click();
    await says('Not saved: HTML Notebook is not running');
    assert.equal(await pages.says('清单'), now);
    await pages.serve();
    now = now.replace(`<tr data-days=1><td><INPUT type='checkbox'>`, `<tr data-days=1><td><INPUT type='checkbox' checked>`);
    await page.waitForTimeout(5000);
    await becomes('清单', now);
    // Going back, it is as the file is by then.
    await page.goto(pages.address('表单'));
    await pages.put('清单', list);
    await page.goBack();
    await page.waitForTimeout(300);
    assert.equal(await page.locator(':checked').count(), 0);

    // All kinds, each written in its own way.
    await page.goto(pages.address('表单'));
    await page.getByText('不看').click();
    await page.locator('#pick').focus();
    await page.keyboard.press('ArrowUp');
    await page.locator('#note').click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type('\n</textarea>&lt;');
    await page.locator('#size').focus();
    await page.keyboard.press('ArrowRight');
    await page.locator('#day').focus();
    await page.keyboard.type('12302026');
    const filled = form.replace(' checked="checked"', '').replace("name='s'", "name='s' checked").replace('<option>一', '<option selected>一').replace('"b" selected', '"b"').replace('旧 &amp; 的', '旧 &amp; 的\n&lt;/textarea>&amp;lt;').replace('value="3"', 'value="4"').replace('type=date', 'type=date value="2026-12-30"');
    await becomes('表单', filled);
    await page.reload();
    assert.deepEqual(await page.evaluate(() => [pick.value, note.value, size.value, day.value, document.querySelector(':checked').parentElement.textContent]), ['一', '旧 & 的\n</textarea>&lt;', '4', '2026-12-30', '不看']);
    // While the page is written in, as well.
    await page.getByRole('button', {name: 'Edit', exact: true}).click();
    await says('Editing');
    await page.frameLocator('iframe').getByText('关注').click();
    await page.frameLocator('iframe').locator('[type=radio]').first().click();
    await becomes('表单', filled.replace("name='s' checked", "name='s'").replace('name=s', 'name=s checked'));
    await page.keyboard.press('Escape');
    await page.locator('iframe').waitFor({state: 'detached'});

    // What a script has drawn is not in the file, and that is said; unless the script itself keeps it where nobody sees it.
    await page.goto(pages.address('画的'));
    await page.getByRole('checkbox').click();
    await says('Not saved into the file: a script of the page has made this');
    assert.equal(await pages.says('画的'), drawn);
    await page.goto(pages.address('画的') + '?kept');
    await page.getByRole('checkbox').click();
    await says('Saved');
    await becomes('画的', drawn.replace('>[]<', '>["&lt;a>"]<'));
    assert.deepEqual(failures, []);
    await context.close();
  } finally { await pages.close(); }
});

test('a page whose controls have no numbers yet is loaded once more to get them', async () => {
  const pages = await running({'一': '<p>一</p>'}), drawn = '<ul id="u"></ul><script>u.innerHTML = \'<li><input type="checkbox"> drawn</li>\';</script>';
  try {
    const context = await browser.newContext(), says = async (page, text) => page.locator('output', {hasText: text}).waitFor();
    let loaded = 0;
    const opened = async name => { const page = await context.newPage(); loaded = 0; page.on('load', () => loaded++); await page.goto(pages.address(name)); return page; };
    for (const [name, text, first] of [['二', '<p><input type="checkbox"> kept</p>', 2], ['三', drawn, 1], ['四', '<p><input type="checkbox"> kept</p>' + drawn, 2]]) {
      await pages.put(name, text);
      const page = await opened(name);
      await page.waitForTimeout(700);
      assert.equal(loaded, first, name);
      await page.getByRole('checkbox').last().click();
      await says(page, name === '二' ? 'Saved' : 'Not saved into the file: a script of the page has made this');
      if (name !== '三') { await page.getByRole('checkbox').first().click(); await says(page, 'Saved'); }
      // As it is in the file already, it is loaded only by the person.
      await page.reload();
      await page.waitForTimeout(400);
      assert.equal(loaded, first + 1, name);
      await page.close();
    }
    // Opened while there is no program to ask, and by the time there is one, another window has got them.
    await pages.stop();
    await pages.put('五', '<p><input type="checkbox"> late</p>' + drawn);
    const page = await opened('五');
    await page.getByRole('checkbox').first().click();
    await says(page, 'Not saved: HTML Notebook is not running');
    await pages.serve();
    const other = await context.newPage();
    await other.goto(pages.address('五'));
    await other.waitForTimeout(500);
    await other.close();
    await page.bringToFront();
    await until(() => loaded === 2);
    await page.getByRole('checkbox').first().click();
    await says(page, 'Saved');
    assert.match(await pages.says('五'), /<input type="checkbox" checked> late/);
    await context.close();
  } finally { await pages.close(); }
});

test('one control is told from another with the same words beside it, in another order, too, and the day after', async () => {
  const card = (what, days) => `<article data-days="${days}"><h3>${what}</h3><label><input type="checkbox"> Done</label></article>`;
  const cards = `<h1>List</h1>\n<div id="d">\n${card('Rent', 9)}\n${card('Shopping', 1)}\n${card('Report', 4)}\n</div>\n`, sort = 'd.append(...[...d.children].sort((a, b) => a.dataset.days - b.dataset.days));';
  const made = {sorted: `${cards}<script>${sort}</script>`, left: `${cards}<script>for (const it of d.children) it.append(Math.ceil((Date.UTC(2027, 0, 5 + +it.dataset.days) - new Date()) / 864e5) + ' days left'); ${sort}</script>`};
  const pages = await running(made), day = Date.UTC(2027, 0, 4, 12);
  try {
    for (const [name, text] of Object.entries(made)) {
      const context = await browser.newContext(), page = await context.newPage();
      await page.clock.setFixedTime(day);
      await page.goto(pages.address(name));
      assert.match(await page.locator('#d').innerText(), /Shopping[^]*Report[^]*Rent/);
      await page.clock.setFixedTime(day + 864e5);
      await page.getByRole('article').filter({hasText: 'Shopping'}).getByRole('checkbox').click();
      await page.locator('output', {hasText: 'Saved'}).waitFor();
      assert.equal(await pages.says(name), text.replace(card('Shopping', 1), it => it.replace('"checkbox"', '"checkbox" checked')));
      await context.close();
    }
  } finally { await pages.close(); }
});

test('a click on a link to a script beside the page runs it', {skip: process.platform === 'win32'}, async () => {
  const bin = await fs.mkdtemp(path.join(os.tmpdir(), '桌面 ')), list = '<h1>清单</h1>\n<p><input type="checkbox"> 甲</p>\n<p><a href="更新.mjs" class="button">更新</a> <a href="坏.mjs">坏</a> <a href="自己.mjs" id="self">自己</a> <button onclick="self2.click()">按</button><a href="自己.mjs" id="self2" hidden></a></p>\n<p id="words"></p>\n<script>addEventListener("load", () => self2.click())</script>';
  // A desktop that opens nothing.
  await fs.writeFile(path.join(bin, 'xdg-open'), '#!/bin/sh\n', {mode: 0o755});
  await fs.copyFile(path.join(bin, 'xdg-open'), path.join(bin, 'open'));
  await fs.chmod(path.join(bin, 'open'), 0o755);
  const pages = await running({'群/清单': list}, {PATH: bin + path.delimiter + process.env.PATH});
  const put = (name, says) => fs.writeFile(path.join(pages.root, '群', name), says), ran = async () => (await fs.readFile(path.join(pages.root, '群/次数'), 'utf8').catch(() => '')).length;
  await put('更新.mjs', `import fs from 'node:fs'; const page = '清单.html', now = fs.readFileSync(page, 'utf8'); fs.writeFileSync(page, now.replace('<h1>清单', '<h1>' + (/checked/.test(now) ? '甲' : '无') + '的清单')); setTimeout(() => console.log('更新好了'), 1200);`);
  await put('坏.mjs', `throw Error('连不上')`);
  await put('自己.mjs', `import fs from 'node:fs'; fs.appendFileSync('次数', 'x'); console.log('跑了');`);
  try {
    for (const address of [pages.address('群/清单'), `http://127.0.0.1:${pages.port}/k1/html-notebook/${encodeURIComponent('群')}/${encodeURIComponent('清单')}.html`]) {
      await pages.put('群/清单', list.replace('id="words">', `id="words">脚本在 ${path.join(pages.root, '群/自己.mjs')} 里`));
      const page = await browser.newPage(), bar = page.locator('output'), says = text => page.locator('output', {hasText: text}).waitFor(), link = name => page.getByRole('link', {name, exact: true}), before = await ran();
      await page.goto(address);
      await page.locator('#words a').waitFor();
      assert.equal(await ran(), before, 'a page that clicks by itself runs nothing');
      // Before the click the bar says what it does. A path in the words is only a path.
      await link('更新').hover();
      assert.equal(await bar.textContent(), 'Run 群/更新.mjs');
      await page.locator('#words a').hover();
      assert.match(await bar.textContent(), /^(?!Run).*群\/自己\.mjs$/);
      await page.locator('#words a').click();
      await says('自己.mjs is selected in its folder');
      assert.equal(await ran(), before);
      // It reads what was ticked just now, and what it writes is on the screen when it is done.
      await page.getByRole('checkbox').click();
      await link('更新').click();
      await says('Running…');
      await page.getByRole('heading', {name: '甲的清单'}).waitFor();
      await says('更新好了');
      await link('坏').click();
      await says('坏.mjs failed: Error: 连不上');
      await page.getByRole('button', {name: '按'}).click();
      await says('跑了');
      assert.equal(await ran(), before + 1);
      await page.close();
    }
  } finally { await pages.close(); await fs.rm(bin, {recursive: true, force: true}); }
});

test('Contents has the pages that were written since the page was opened', async () => {
  const pages = await running({'项目/一': '<p>一</p>'});
  try {
    const page = await browser.newPage();
    await page.goto(pages.address('项目/一'));
    await pages.put('项目/二', '<p>二</p>');
    await pages.put('新的', '<p>新的</p>');
    pages.check();
    await page.getByRole('button', {name: 'Contents', exact: true}).click();
    await page.getByRole('link', {name: '新的', exact: true}).waitFor();
    assert.deepEqual(await page.getByRole('link').allTextContents(), ['一', '二', '新的']);
    await page.keyboard.press('Escape');
    await page.getByRole('button', {name: '项目', exact: true}).click();
    await page.getByRole('link', {name: '二', exact: true}).click();
    await page.getByText('二', {exact: true}).and(page.locator('p')).waitFor();
    // One that someone has put there by hand gets its bar now, too.
    await fs.writeFile(pages.file('手放的'), '<p>三</p>');
    for (const name of ['项目/一', '项目/二', '新的', '手放的']) await fs.utimes(pages.file(name), 1, 1);
    await page.getByRole('button', {name: 'Contents', exact: true}).click();
    await page.getByRole('link', {name: '手放的', exact: true}).waitFor();
    for (let i = 0; i < 100 && !(await fs.readFile(pages.file('手放的'), 'utf8')).includes('.nav.js'); i++) await new Promise(done => setTimeout(done, 20));
    await page.getByRole('link', {name: '手放的', exact: true}).click();
    await page.getByText('三', {exact: true}).waitFor();
    await page.getByRole('button', {name: 'Contents', exact: true}).waitFor();
  } finally { await pages.close(); }
});

test('Contents finds a page by its name and by what it says, and opens it at these words', async () => {
  // A page that does as if it had a server is one like any other.
  const lines = '<p>一行</p>'.repeat(80), list = `<script>fetch = async () => new Response('{"error": "only to look at"}', {status: 400})</script><h1>这周</h1>${lines}<ul><li>明天，交<b>房</b>租！别忘了</li></ul>${lines}`;
  const pages = await running({'日记': '<p>海边</p><script>heard = 0; for (const it of ["keydown", "input"]) addEventListener(it, () => heard++)</script>', '日记本推荐': '<p>纸</p>', '家/待办': list, '论文-1/综述 100%#1': '<p>-1 度的 <b>KV</b> cache</p>'});
  try {
    const page = await browser.newPage(), box = page.getByRole('searchbox', {name: 'Search titles and text'}), errors = [];
    page.on('pageerror', it => errors.push(it.message));
    const contents = page.getByRole('button', {name: 'Contents', exact: true}), shown = () => page.locator('#p0').evaluate(it => it.matches(':popover-open'));
    const found = () => page.locator('#p0 section :is(a, p)').evaluateAll(all => all.filter(it => it.checkVisibility()).map(it => it.textContent)), finds = all => until(async () => JSON.stringify(await found()) === JSON.stringify(all));
    const on = name => page.waitForURL(url => url.href.split('#')[0] === pages.address(name));
    const tree = ['日记', '日记本推荐'];
    await page.goto(pages.address('日记'));
    await contents.click();
    assert.deepEqual(await found(), tree);
    await page.keyboard.type('日记');
    assert.deepEqual((await found()).slice(0, 2), tree, 'names at once, the closest one first');
    await box.fill('');
    await page.keyboard.type('交房租');
    await finds(['待办家明天，交房租！别忘了']);
    assert.deepEqual(await page.locator('#p0 mark').allTextContents(), ['交房租']);
    for (const _ of '交房租') await page.keyboard.press('Backspace');
    await finds(tree);
    await page.keyboard.type('<b>');
    await finds(['Nothing found']);
    assert.equal(await page.evaluate('heard'), 0, 'a page that turns its slides by keys does not hear them');
    // Escape takes out the words first, then closes the list. Opened again, it begins anew.
    await page.keyboard.press('Escape');
    await finds(tree);
    await page.keyboard.press('Escape');
    assert.equal(await shown(), false);
    await contents.click();
    await page.keyboard.type('论文');
    await finds(['综述 100%#1论文-1']);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await on('论文-1/综述 100%#1');
    // Enter before there is anything to open waits for it.
    await contents.click();
    await page.keyboard.type('房租');
    await page.keyboard.press('Enter');
    await on('家/待办');
    const words = page.locator('li'), seen = () => words.evaluate(it => { const {top, bottom} = it.getBoundingClientRect(); return top > 40 && bottom < innerHeight; });
    await until(seen);
    assert.equal(await page.evaluate('location.hash'), '');
    assert.equal(await pages.says('家/待办'), list);
    // In the page itself, and while it is written in.
    await page.evaluate(() => scrollTo(0, 0));
    await contents.click();
    await page.keyboard.type('房租');
    await finds(['待办家明天，交房租！别忘了']);
    await page.locator('#p0 section a').click();
    await until(async () => await seen() && !await shown());
    const writes = async () => { await page.getByRole('button', {name: 'Edit', exact: true}).click(); await page.getByRole('button', {name: 'Done', exact: true}).waitFor(); };
    await writes();
    await contents.click();
    await page.keyboard.press('Escape');
    assert.equal(await shown(), false);
    await page.waitForTimeout(300);
    assert.equal(await page.getByRole('button', {name: 'Done', exact: true}).count(), 1, 'Escape has only closed the list');
    await contents.click();
    await page.frameLocator('iframe').locator('li').click();
    await until(async () => !await shown());
    const written = page.frames().at(-1);
    await written.evaluate(() => scrollTo(0, 0));
    await contents.click();
    await page.keyboard.type('房租');
    await page.keyboard.press('Enter');
    await until(() => written.evaluate(() => { const {top, bottom} = document.querySelector('li').getBoundingClientRect(); return top > 0 && bottom < innerHeight; }));
    assert.equal(await written.evaluate('String(getSelection())'), '交房租');
    await page.frameLocator('iframe').locator('li').click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', {name: 'Edit', exact: true}).waitFor();
    // The names are there without the program.
    await pages.stop();
    await contents.click();
    await page.keyboard.type('日记');
    await until(async () => (await found()).length === 3 && !(await found()).includes('…'));
    assert.deepEqual((await found()).slice(0, 2), tree);
    assert.match((await found())[2], /not running/);
    assert.deepEqual(errors, []);
  } finally { await pages.close(); }
});

test('the cursor is seen in whatever words it stands', async () => {
  const text = `<style>body{background:#111;color:#eee}h1{background:linear-gradient(red,blue);background-clip:text;-webkit-background-clip:text;color:transparent}h2{color:#fff;-webkit-text-fill-color:transparent}i{caret-color:transparent}</style>
<h1>渐变标题</h1><h2>镂空</h2><p>普通</p><p><i>藏起来</i></p><svg width="200" height="60"><rect width="200" height="60" fill="#222"/><text x="10" y="30" fill="#ff0">图里的字</text></svg>`;
  const pages = await running({'光标': text});
  try {
    const page = await browser.newPage(), inside = page.frameLocator('html > iframe');
    await page.goto(pages.address('光标'));
    await page.getByRole('button', {name: 'Edit', exact: true}).click();
    await page.locator('output', {hasText: 'Editing'}).waitFor();
    const blue = 'rgb(75, 139, 245)';
    for (const [words, colour] of [['渐变标题', blue], ['镂空', blue], ['普通', 'rgb(238, 238, 238)'], ['藏起来', 'rgb(238, 238, 238)']]) {
      await inside.getByText(words).click();
      await page.waitForTimeout(100);
      assert.deepEqual(await inside.getByText(words).evaluate(it => [getSelection().type, getSelection().anchorNode.data, getComputedStyle(it).caretColor, document.hasFocus()]), ['Caret', words, colour, true], words);
    }
    // A drawing is pale, words and all, and a click on it says whose it is.
    assert.equal(await inside.locator('svg').evaluate(it => getComputedStyle(it).opacity), '0.35');
    await inside.getByText('图里的字').click();
    await page.locator('output', {hasText: 'leave it a comment'}).waitFor();
    await page.keyboard.type('x');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('html > iframe'));
    assert.equal(await pages.says('光标'), text);
  } finally { await pages.close(); }
});

test('a formula the browser draws stays in its sentence, and the cursor goes past it', async () => {
  const text = '<!doctype html><p>设<math><msqrt><mi>k</mi></msqrt></math>为数</p>', pages = await running({'公式': text});
  try {
    const page = await browser.newPage(), formula = page.frameLocator('html > iframe').locator('math');
    await page.goto(pages.address('公式'));
    const place = await page.locator('math').boundingBox();
    await page.getByRole('button', {name: 'Edit', exact: true}).click();
    await page.locator('output', {hasText: 'Editing'}).waitFor();
    assert.deepEqual(await formula.boundingBox(), place);
    await formula.click();
    await page.locator('output', {hasText: 'leave it a comment'}).waitFor();
    await page.frameLocator('html > iframe').locator('p').click();
    for (const key of ['Home', 'ArrowRight', 'ArrowRight', 'x', 'Escape']) await page.keyboard.press(key);
    await page.waitForFunction(() => !document.querySelector('html > iframe'));
    assert.equal(await pages.says('公式'), text.replace('为', 'x为'));
  } finally { await pages.close(); }
});

test('in the words the mouse and the keys are the person\'s, all else of a page works', async () => {
  // Slides that a click turns, and a right click turns back; they listen in every way a page can.
  const slides = `<style>section{display:none;user-select:none}section.on{display:block;height:300px}</style>
<section class="on"><p>第一页 hello</p><img src="a.png" width="40" height="40"><a href="https://localhost:1/">链接</a></section>
<section><p>第二页</p></section>
<div style="position:fixed;inset:0 0 auto;height:200px;z-index:9"></div>
<button onclick="heard.push('button')">按钮</button>
<script>
window.heard = []; let at = 0;
const all = document.querySelectorAll('section'), turn = by => { all[at].className = ''; at = Math.max(0, Math.min(all.length - 1, at + by)); all[at].className = 'on'; };
for (const type of ['pointerdown', 'mousedown', 'mouseup', 'selectstart', 'click', 'dblclick', 'contextmenu', 'auxclick', 'wheel', 'keydown'])
  for (const where of [window, document, document.body]) for (const capture of [true, false]) where.addEventListener(type, event => { heard.push(type); if (type !== 'click') event.preventDefault(); }, {capture, passive: false});
document.addEventListener('click', () => turn(1));
document.addEventListener('contextmenu', () => turn(-1));
document.addEventListener('keydown', event => { if (!event.target.isContentEditable && event.key === 'ArrowRight') turn(1); });
</script>`;
  const pages = await running({'幻灯片': slides});
  await fs.writeFile(path.join(pages.root, 'a.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  try {
    const page = await browser.newPage({viewport: {width: 800, height: 600}}), inside = page.frameLocator('html > iframe'), says = text => page.locator('output', {hasText: text}).waitFor();
    const heard = () => inside.locator('body').evaluate(() => window.heard.splice(0)), picked = () => inside.locator('body').evaluate(() => String(getSelection()).trim());
    await page.goto(pages.address('幻灯片'));
    await page.mouse.click(300, 60);
    assert.equal(await page.getByText('第二页').isVisible(), true, 'read, it turns');
    await page.getByRole('button', {name: 'Edit', exact: true}).click();
    await says('Editing');
    assert.equal(await inside.locator('html').getAttribute('data-editing'), '');
    // The browser's own menu comes, and words are picked, when nobody stops it.
    await inside.locator('body').evaluate(() => { window.stopped = []; const was = Event.prototype.preventDefault; Event.prototype.preventDefault = function () { stopped.push(this.type); was.call(this); }; });
    await heard();

    const words = inside.getByText('第一页 hello');
    // The mouse comes first, as it does with a person: what lies over the words is out of its way then.
    const {x, y} = await words.boundingBox();
    await page.mouse.click(x + 20, y + 10);
    await page.keyboard.type('!');
    await page.keyboard.press('Backspace');
    assert.equal(await inside.locator('body').evaluate(() => getSelection().anchorNode.parentElement.closest('p')?.textContent), '第一页 hello', 'the cursor is in the words');
    await words.click({button: 'right'});
    const box = await words.evaluate(it => { const range = document.createRange(); range.setStart(it.firstChild, 5); range.setEnd(it.firstChild, 7); const {left, top, height} = range.getBoundingClientRect(); return {x: left, y: top + height / 2}; });
    await page.mouse.dblclick(box.x, box.y + 40);
    assert.equal(await picked(), 'hello', 'a word is picked');
    await words.click({position: {x: 300, y: 5}});
    assert.equal(await picked(), '');
    await page.mouse.move(box.x, box.y + 40);
    await page.mouse.down();
    await page.mouse.move(box.x + 25, box.y + 40, {steps: 4});
    await page.mouse.up();
    assert.ok((await picked()).length > 0, 'words are picked by drawing over them');
    await page.mouse.move(box.x + 10, box.y + 40);
    await page.mouse.down();
    await page.mouse.move(box.x + 60, box.y + 90, {steps: 4});
    await page.mouse.up();
    assert.equal(await words.textContent(), '第一页 hello', 'and stay where they are, dragged by mistake');
    await inside.getByText('链接').click();
    assert.deepEqual(await heard(), [], 'the page hears nothing');
    assert.deepEqual(await inside.locator('body').evaluate(() => stopped.filter(it => !['mousedown', 'click', 'dragstart', 'beforeinput'].includes(it))), []);
    assert.equal(await inside.getByText('第二页').isVisible(), false);

    // Beside the words a click turns the page, there and back, and its button works. The second slide is written in.
    await inside.getByRole('button', {name: '按钮'}).click();
    assert.ok((await heard()).includes('button'));
    assert.equal(await inside.getByText('第二页').isVisible(), true);
    // The browser takes the cursor out of a line that is hidden only when it has drawn the page anew. Nobody is quicker, but a test is.
    await inside.locator('body').evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.mouse.click(300, 300, {button: 'right'});
    assert.equal(await words.isVisible(), true, 'and back');
    await page.keyboard.press('ArrowRight');
    assert.equal(await inside.getByText('第二页').isVisible(), true, 'and by the keys');
    await heard();
    await inside.getByText('第二页').click();
    await page.keyboard.press('End');
    await page.keyboard.type('改了');
    await says('Saved');
    assert.deepEqual(await heard(), []);
    assert.equal(await pages.says('幻灯片'), slides.replace('第二页', '第二页改了'), 'what the page did is not kept');
  } finally { await pages.close(); }
});

/** Whatever way a page is written, only what is typed changes in it. */
test('nothing but what was typed changes, however the page is written', async () => {
  const written = {
    entities: '<p>a &amp; b&nbsp;&mdash; &lt;c&gt; 5 < 6</p>\n<p>HERE</p>\n<pre>\n  x\n   y</pre>',
    whole: '<!DOCTYPE html>\n<!-- top -->\n<html lang="en">\n<head>\n<title>T</title>\n</head>\n<body class="a">\n\n<p id="p" class="q">HERE</p>\n<svg viewBox="0 0 1 1"><path d="M0 0"/></svg><br/>\n</body>\n</html>',
    loose: '<title>T</title><style>p{color:red}</style>\n<ul>\n<li>one\n<li>HERE\n</ul>\n<table>\n<tr><td>1<td>2\n</table>\n<p>a<div>b</div>',
    lines: '<div>\n  <p>\n    HERE\n    and <b>more</b>\n  </p>\n  <!-- kept --><script>1 && 2</script>\n</div>',
    hidden: '<template id="t"><style>p{}</style><tr><td>a &amp; b<p>c</template>\n<p>HERE<template><b>d</b></template></p>\n<template>e<template>f</template></template>',
  };
  const picture = '<p>a<img width="50" height="50" src="data:image/svg+xml,<svg xmlns=\'http://www.w3.org/2000/svg\'/>"></p>\n<p>b</p>', pages = await running({...written, picture});
  try {
    const page = await browser.newPage({viewport: {width: 800, height: 600}}), inside = page.frameLocator('iframe');
    // What was written is loaded again, and only then may the next page be asked for.
    const leave = async wrote => {
      const loaded = wrote ? page.waitForEvent('load') : null;
      await page.keyboard.press('Escape');
      await loaded;
      await page.waitForFunction(() => !document.querySelector('html > iframe'));
    };
    const type = async (name, ...keys) => {
      await page.goto(pages.address(name));
      await page.getByRole('button', {name: 'Edit', exact: true}).click();
      await page.locator('output', {hasText: 'Editing'}).waitFor();
      await inside.getByText('HERE').evaluate(it => { const text = [...it.childNodes].find(one => one.data?.includes('HERE')); it.ownerDocument.getSelection().collapse(text, text.data.indexOf('HERE') + 4); });
      for (const key of keys) if (key.length > 1 && key[0] === '+') await page.keyboard.press(key.slice(1)); else await page.keyboard.type(key);
      await leave(keys.length > 0);
      return pages.says(name);
    };
    for (const [name, text] of Object.entries(written)) {
      assert.equal(await type(name), text, name + ' untouched');
      assert.equal(await type(name, ' & <i> x'), text.replace('HERE', 'HERE &amp; &lt;i&gt; x'), name);
      await pages.put(name, text);
    }
    // A picture is no word: no key takes it out, also when it is picked with the words around it.
    await page.goto(pages.address('picture'));
    await page.getByRole('button', {name: 'Edit', exact: true}).click();
    await page.locator('output', {hasText: 'Editing'}).waitFor();
    await inside.locator('p').first().click();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Delete');
    await page.keyboard.press('Backspace');
    await leave(true);
    assert.equal(await pages.says('picture'), picture.replace('<p>a', '<p>'));
    assert.equal(await type('whole', '+Enter', 'new'), written.whole.replace('HERE</p>', 'HERE</p><p class="q">new</p>'));
    assert.equal(await type('loose', '+Enter', 'new'), written.loose.replace('HERE\n', 'HERE\n<li>new</li>'));
  } finally { await pages.close(); }
});

test('one more line is the very same as the one above it, and a box stays one box', async () => {
  const css = '<style>.card,td{border:1px solid;background:#eee}h2{border-bottom:1px solid}code{background:#eee}.dot{display:inline-block;width:8px;height:8px;background:red}</style><p>top</p>';
  const card = '<div class="card">card</div>', table = '<table><tr><td>cell</td><td></td></tr></table>', two = {'text/plain': 'x\ny', 'text/html': '<p>x</p><p>y</p>'}, list = '<ul><li>one<ul><li>below</li></ul></li></ul>';
  // The page, where the cursor is, what is pressed, and the page then.
  const cases = {
    'a heading is a line like any other': ['<h2 id="a">onetwo</h2>', ['onetwo', 3], ['Enter'], '<h2 id="a">one</h2><h2>two</h2>'],
    'both halves of a line are as it was': ['<p id="a" class="b"><b title="&amp;">onetwo</b></p>', ['onetwo', 3], ['Enter'], '<p id="a" class="b"><b title="&amp;">one</b></p><p class="b"><b title="&amp;">two</b></p>'],
    'and one again': ['<p>a <b>o<code>net</code>wo</b></p>', ['net', 1], ['Enter', 'Backspace'], '<p>a <b>o<code>net</code>wo</b></p>'],
    'so many Enters, so many lines': ['<ul><li>one</li></ul><p>end</p>', ['one', 3], ['Enter', 'Enter', 'Enter', 'a'], '<ul><li>one</li><li><br></li><li><br></li><li>a</li></ul><p>end</p>'],
    'so many Backspaces, and they are gone': [list, ['below', 5], ['Enter', 'Enter', 'Backspace', 'Backspace', 'a'], list.replace('below', 'belowa')],
    'the dot and the size come along, no words and no link': ['<p><i class="dot"></i><big>see <a href="x">here</a></big></p>', ['here', 4], ['Enter', 'a'], '<p><i class="dot"></i><big>see <a href="x">here</a></big></p><p><i class="dot"></i><big>a</big></p>'],
    'a new box to tick is not ticked': ['<ul><li><label><input type="checkbox" checked> one</label></li></ul>', [' one', 4], ['Enter', 'a'], '<ul><li><label><input type="checkbox" checked> one</label></li><li><label><input type="checkbox">a</label></li></ul>'],
    'above a line, too, and the words stay under the cursor': ['<p>one</p>', ['one', 0], ['Enter', 'a'], '<p><br></p><p>aone</p>'],
    'what is below an item is below the last one': [list, ['one', 3], ['Enter', 'a'], '<ul><li>one</li><li>a<ul><li>below</li></ul></li></ul>'],
    'and stays below when its line goes up': ['<ul><li>zero</li>' + list.slice(4), ['one', 0], ['Backspace'], '<ul><li>zeroone<ul><li>below</li></ul></li></ul>'],
    'nothing of the browser comes along when two lines become one': ['<p>one</p><p><b>two</b></p>', ['two', 0], ['Backspace'], '<p>one<b>two</b></p>'],
    'in a box the line breaks': [card + '<p>end</p>', ['card', 4], ['Enter', 'a', 'ArrowRight', 'b'], '<div class="card">card<br>a</div><p>bend</p>'],
    'in a cell, too, and Tab goes to the next': [table, ['cell', 4], ['Enter', 'a', 'Tab', 'b'], table.replace('cell', 'cell<br>a').replace('<td></td>', '<td>b</td>')],
    'nothing is pulled into a box': [card + '<p>end</p>', ['end', 0], ['Backspace'], card + '<p>end</p>'],
    'nor out of it': ['<p>line</p>' + card, ['line', 2], [...Array(4).fill('Shift+ArrowRight'), 'Delete', 'Delete'], '<p>li</p>' + card],
    'a letter looks like the one before it': ['<p>a <code>code</code> b</p>', [' b', 0], ['x'], '<p>a <code>codex</code> b</p>'],
    'but is no link behind a link': ['<p>a <a href="x">link</a></p>', ['link', 4], ['x'], '<p>a <a href="x">link</a>x</p>'],
    'what is pasted keeps to the same': ['<h2>onetwo</h2>' + card, ['onetwo', 3], [two, ['card', 2], two], '<h2>onex</h2><h2>ytwo</h2><div class="card">cax<br>yrd</div>'],
    'a line break in code is seen': ['<pre>one\ntwo</pre>', ['one\ntwo', 4], ['Backspace', 'Space'], '<pre>one two</pre>'],
  };
  const pages = await running(Object.fromEntries(Object.entries(cases).map(([name, [html]]) => [name, css + html])));
  try {
    const page = await browser.newPage({viewport: {width: 800, height: 600}}), inside = page.frameLocator('iframe').locator('body');
    for (const [name, [html, where, keys, then]] of Object.entries(cases)) {
      await page.goto(pages.address(name));
      await page.getByRole('button', {name: 'Edit', exact: true}).click();
      await page.locator('output', {hasText: 'Editing'}).waitFor();
      const seen = () => inside.evaluate(it => it.innerHTML), before = await seen();
      const press = async key => {
        if (typeof key === 'string') return page.keyboard.press(key);
        await inside.evaluate((body, key) => {
          const doc = body.ownerDocument, chosen = doc.getSelection();
          if (Array.isArray(key)) {
            const walker = doc.createTreeWalker(body, 4);
            while (walker.nextNode()) if (walker.currentNode.data === key[0]) return chosen.collapse(walker.currentNode, key[1]);
          }
          const clipboardData = new DataTransfer();
          for (const [type, text] of Object.entries(key)) clipboardData.setData(type, text);
          chosen.anchorNode.parentElement.dispatchEvent(new ClipboardEvent('paste', {clipboardData, bubbles: true, cancelable: true}));
        }, key);
      };
      for (const key of [where, ...keys]) await press(key);
      const after = await seen();
      for (let i = 0; i < 9; i++) await press('Control+z');
      assert.equal(await seen(), before, name + ', taken back');
      for (let i = 0; i < 9; i++) await press('Control+y');
      if (html !== then) assert.equal(await seen(), after, name + ', and forth');
      const loaded = html === then ? null : page.waitForEvent('load');
      await page.keyboard.press('Escape');
      await loaded;
      await page.waitForFunction(() => !document.querySelector('html > iframe'));
      assert.equal(await pages.says(name), css + then, name);
    }
  } finally { await pages.close(); }
});
