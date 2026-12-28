// The program kept with the pages, by itself, as the hooks run it.
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { check } from '../src/notebook.mjs';

process.env.HTML_NOTEBOOK_LANG = 'en';
const from = fileURLToPath(new URL('../src/', import.meta.url));
let ports = 20000 + process.pid % 20000;
function library(t) {
  const root = path.join(fs.mkdtempSync(path.join(os.tmpdir(), '页面 ')), 'html-notebook');
  // Neither cpSync nor rmSync: on Windows, those of some versions of Node go astray in a folder of this name.
  for (const name of fs.readdirSync(from, { recursive: true })) if (path.extname(name)) { fs.mkdirSync(path.dirname(path.join(root, '.program', name)), { recursive: true }); fs.copyFileSync(path.join(from, name), path.join(root, '.program', name)); }
  const file = (name) => path.join(root, name), port = ports++;
  fs.writeFileSync(file('.program/server.json'), JSON.stringify({ port, key: 'k' }));
  const page = (what, name = '', body = '', key = 'k') => fetch(`http://127.0.0.1:${port}/page?${new URLSearchParams({ key, do: what, page: name })}`, { method: 'POST', body }).then((it) => it.json());
  // Whatever was run here had the program run in the background.
  t.after(async () => { for (let i = 0; i < 40 && it.begun; i++) if (await page('quit').catch(() => null)) return; else await wait(50); });
  const run = (args, input = '') => { it.begun = true; return execFileSync(process.execPath, [file('.program/notebook.mjs'), ...args], { input, encoding: 'utf8' }); };
  const it = {
    root, file, run, port, page,
    put(name, says) { fs.mkdirSync(path.dirname(file(name)), { recursive: true }); fs.writeFileSync(file(name + '.html'), says); },
    move(name, to) { fs.mkdirSync(path.dirname(file(to)), { recursive: true }); fs.renameSync(file(name + '.html'), file(to + '.html')); },
    says: (name) => fs.readFileSync(file(name + '.html'), 'utf8').replace('\uFEFF', '').replace('<script src=".nav.js"></script>\n', ''),
    hook(agent, event, id = 'a', input = 'cat > ~/html-notebook/x.html') { const said = run(['hook', agent], JSON.stringify({ hook_event_name: event, conversationId: id, tool_input: input })); return said && JSON.parse(said); },
    git: (...words) => execFileSync('git', ['-C', root, '-c', 'core.autocrlf=false', '-c', 'user.name=a', '-c', 'user.email=a@localhost', ...words], { encoding: 'utf8' }),
    keep() { this.git('add', '-A'); this.git('commit', '-qm', '快照'); },
  };
  t.after(() => fs.promises.rm(path.dirname(root), { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  return it;
}
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
/** Until [what] is true, or gives something; what it gave last. */
async function until(what) { let now; for (let i = 0; i < 100 && !(now = await what()); i++) await wait(50); return now; }
/** How many programs run in the background for [it]. */
function programs(it) {
  const mark = path.basename(path.dirname(it.root)).slice(-6);
  const all = process.platform === 'win32' ? execFileSync('powershell.exe', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "Name='node.exe'").CommandLine`]) : execFileSync('ps', ['-A', '-o', 'args=']);
  return all.toString().split('\n').filter((line) => line.includes(mark) && line.trim().endsWith(' serve')).length;
}
const context = (said) => said.hookSpecificOutput.additionalContext;
const FINE = 'No problems.';

test('says what is wrong with what was written, to each AI in its own form', (t) => {
  const it = library(t), where = fs.realpathSync(it.root).replaceAll('\\', '/');
  it.put('论文/旧的', '<p>旧的</p>\n<div>一直没完\n');
  assert.equal(context(it.hook('claude', 'SessionStart')), `The user's notebook is in ${where}/, and the html-notebook skill says how to use it. Its folders now:\n论文`);
  assert.match(it.git('log', '--format=%s'), /snapshot/);
  assert.match(it.git('ls-files'), /^\.gitignore\n[^\n]*\n$/, 'neither the program nor the bar is kept');
  assert.equal(it.hook('claude', 'PostToolUse'), '', 'what was wrong before may stay');
  it.put('论文/旧的', '<p>改了</p>\n<div>一直没完\n');
  assert.equal(it.run([]), FINE);
  it.put('论文/新的', '<h2>摘要</h2>\n<div><b>没完</div>\n<img src="没有.png">\n<table><tr><td>1<td>2<tr><td>1</table>');
  it.put('论文/字', '只有字');
  it.put('Trash/坏的', '<div>没完');
  const said = context(it.hook('codex', 'PostToolUse'));
  assert.equal(said, '论文/字.html  a page is written in HTML, like <h2>Title</h2><p>Words</p>\nJust fix this file.\n'
    + '论文/新的.html:2  <b> is never closed\n论文/新的.html:3  没有.png is not beside the page\n论文/新的.html:4  row 2 of the table is 1 wide, those before it 2 (merged cells counted)\nJust fix this file.');
  it.keep();
  assert.equal(it.run([]), said, 'a snapshot does not make it right');
  assert.deepEqual(it.hook('gemini', 'PreInvocation'), {});
  assert.deepEqual(it.hook('gemini', 'PostToolUse'), {});
  assert.deepEqual(it.hook('gemini', 'PreInvocation', 'b'), {});
  assert.equal(it.hook('gemini', 'PreInvocation').injectSteps[0].systemMessage.systemMessage, said);
  it.put('论文/新的', '<p>好了</p>');
  it.put('论文/字', '<p>好了</p>');
  assert.equal(it.run([]), FINE);
  assert.deepEqual(fs.readdirSync(it.file('.program/wrong')), []);
  assert.equal(it.hook('claude', 'PostToolUse', 'a', 'ls /别处'), '');
  it.put('读书/书单', '<p>一</p>');
  assert.equal(context(it.hook('claude', 'PostToolUse')), 'The folders have changed. new: 读书');
  assert.equal(it.hook('claude', 'PostToolUse'), '');
});

test('a link leads to a file or a folder that is there, or to a page still to come', (t) => {
  const it = library(t), local = (name) => pathToFileURL(it.file(name)).href;
  it.put('甲', '<p><a href="旧的.pdf">旧的</a></p>');
  // What was wrong before may stay.
  it.hook('claude', 'SessionStart');
  fs.mkdirSync(it.file('素材'));
  fs.writeFileSync(it.file('素材/100%.mp4'), '');
  it.put('甲', `<p><a href="旧的.pdf">旧的</a></p>\n<p><a href="素材/">甲</a> <a href="素材/100%25.mp4#t=1">乙</a> <a href="${local('素材/100%.mp4')}">丙</a> <a href="${it.file('素材')}">丁</a> <a href="还没写.html">戊</a>
<a href="${local('还没写.html')}">己</a> <a href="https://a.b/c.mp4">庚</a> <a href="file://elsewhere/c.mp4">辛</a> <a href="#x">壬</a> <a href="mailto:a@b.c">癸</a></p>\n`);
  assert.equal(it.run([]), FINE);
  it.put('甲', `<p><a href="素材/没有.mp4">甲</a></p>\n<p><a href="${local('没有/')}">乙</a></p>\n`);
  assert.equal(it.run([]), `甲.html:1  the link leads to 素材/没有.mp4, which is not there\n甲.html:2  the link leads to ${it.file('没有')}${path.sep}, which is not there\nJust fix this file.`);
});

test('an agent gets a page as one file that says nothing of this computer', (t) => {
  const it = library(t);
  it.put('工作/周报', `<p>甲 $x^2$</p><img src="图.png"><a href="${pathToFileURL(it.root).href}">原件</a> <a href="D:\\片子\\一.mp4">原件</a> <a href="https://a.b/">外面</a>`);
  fs.writeFileSync(it.file('工作/图.png'), Buffer.from([1, 2, 3]));
  it.run([]);
  for (const name of ['工作/周报', '工作/周报.html', it.file('工作/周报.html')]) {
    const file = it.run(['copy', name]).trim(), says = fs.readFileSync(file, 'utf8');
    assert.equal(path.basename(file), '周报.html');
    assert.match(says, /^\uFEFF<p>甲 <span class="katex">[^]*<img src="data:image\/png;base64,AQID"><a href="#">原件<\/a> <a href="#">原件<\/a> <a href="https:\/\/a\.b\/">外面<\/a>[^]*<style>/);
    assert.ok(!says.includes('.nav.js') && !says.includes(path.basename(path.dirname(it.root))));
  }
  assert.throws(() => execFileSync(process.execPath, [it.file('.program/notebook.mjs'), 'copy', '没有'], { stdio: 'pipe' }), /There is no page 没有/);
});

test('says which formula is wrong, and takes neither money nor code for one', (t) => {
  const it = library(t);
  it.put('公式', String.raw`<p>\(x^2\)</p>
<p>\(\frac{1\)</p>
<p>$100 $200 $this->a($b) <code>\(\frac{1\)</code></p>`);
  assert.match(it.run([]), /^公式\.html:2  this formula is not right: [^\n]+\nJust fix this file\.$/);
});

test('links follow what was moved, and when it was written stays', (t) => {
  const it = library(t);
  it.put('读书/书单', '<p>正文够长，搬家时认得出来 <a href="笔记.html#二">笔记</a> <a href="没有.html">没有</a></p>\n');
  it.put('读书/笔记', '<p>另一个页面的内容，和书单完全不同 <a href="书单.html">书单</a> <a href="原文.pdf">原文</a></p>\n');
  fs.writeFileSync(it.file('读书/原文.pdf'), 'pdf');
  it.put('总览', '<p>都在这里 <a class="x" href="读书/书单.html">书单</a> <a href="%E8%AF%BB%E4%B9%A6/笔记.html?a=1">笔记</a> <a href="https://a.com/读书/书单.html">网上</a></p>\n');
  it.run([]); it.git('init', '-q'); fs.writeFileSync(it.file('.gitignore'), '.nav.js\n/.program/\n'); it.keep();
  const written = fs.statSync(it.file('总览.html')).mtimeMs;
  it.move('读书/书单', '归档/书单');
  it.move('读书/笔记', '论文/读书 笔记');
  assert.match(it.run([]), /^Pages were moved; the links in 3 page\(s\) now lead there: /);
  assert.equal(it.says('总览'), '<p>都在这里 <a class="x" href="归档/书单.html">书单</a> <a href="论文/读书%20笔记.html?a=1">笔记</a> <a href="https://a.com/读书/书单.html">网上</a></p>\n');
  assert.equal(it.says('归档/书单'), '<p>正文够长，搬家时认得出来 <a href="../论文/读书%20笔记.html#二">笔记</a> <a href="没有.html">没有</a></p>\n');
  assert.equal(it.says('论文/读书 笔记'), '<p>另一个页面的内容，和书单完全不同 <a href="../归档/书单.html">书单</a> <a href="../读书/原文.pdf">原文</a></p>\n');
  assert.ok(Math.abs(fs.statSync(it.file('总览.html')).mtimeMs - written) < 2);
  assert.equal(it.run([]), FINE);
  assert.ok(fs.existsSync(it.file('归档/.nav.js')) && fs.existsSync(it.file('读书/原文.pdf')));
  it.keep();
  it.move('归档/书单', 'Trash/书单');
  const before = it.says('总览');
  it.run([]);
  assert.equal(it.says('总览'), before, 'one thrown away has not moved');
  assert.ok(!fs.existsSync(it.file('归档')), 'an empty folder goes');
});

test('the program in the background shows the pages, and writes and copies them for whoever has the key', async (t) => {
  const it = library(t);
  it.put('工作/周报', '<p>甲</p>\n<p>乙。丙。</p>\n<img src="图.png">\n');
  fs.writeFileSync(it.file('工作/图.png'), Buffer.from([1, 2, 3]));
  it.run([]);
  it.hook('claude', 'SessionStart');
  for (let i = 0; i < 100 && !await it.page('who').catch(() => null); i++) await new Promise((done) => setTimeout(done, 30));
  const { source } = await it.page('open', '工作/周报');
  assert.equal(source, it.says('工作/周报'));

  const save = (before, text) => it.page('save', '工作/周报', JSON.stringify({ before, text }));
  const mine = source.replace('甲', '甲改');
  assert.deepEqual(await save(source, mine), { source: mine, lost: false });
  assert.equal(fs.readFileSync(it.file('工作/周报.html'), 'utf8'), '\uFEFF' + mine + '<script src=".nav.js"></script>\n');
  it.put('工作/周报', mine.replace('丙', '丙，AI 写的') + '<p>AI 加的</p>\n');
  const more = mine.replace('乙', '乙改');
  const both = await save(mine, more);
  assert.deepEqual(both, { source: more.replace('丙', '丙，AI 写的') + '<p>AI 加的</p>\n', lost: false });
  assert.equal(it.says('工作/周报'), both.source);
  it.put('工作/周报', both.source.replace('甲改', 'AI 改'));
  assert.deepEqual(await save(more, more.replace('甲改', '甲再改')), { source: both.source.replace('甲改', '甲再改'), lost: true });
  assert.match((await save(more, more + '<div>')).says, /never closed/);
  assert.equal((await save(more, '')).says, 'Nothing was received');
  const copied = (await it.page('copy', '工作/周报')).says;
  if (process.platform !== 'win32') assert.match(fs.readFileSync(copied.replace('Saved as ', ''), 'utf8'), /src="data:image\/png;base64,AQID"[^]*<style>[^<]*<\/style>$/);

  it.put('工作/封面', `<style>h1{background:url("图 1.png")}</style><h1 style="background:url('图%201.png')">一</h1><video poster="图 1.png"></video><i style="background:url(图%201.png)"></i><a href="图 1.png">附件</a><p>url(没有.png) url(https://a.b/c.png)</p>`);
  fs.writeFileSync(it.file('工作/图 1.png'), Buffer.from([1, 2, 3]));
  const cover = (await it.page('copy', '工作/封面')).says, data = 'data:image/png;base64,AQID';
  if (process.platform !== 'win32') assert.equal(fs.readFileSync(cover.replace('Saved as ', ''), 'utf8').trim(), `\uFEFF<style>h1{background:url("${data}")}</style><h1 style="background:url('${data}')">一</h1><video poster="${data}"></video><i style="background:url(${data})"></i><a href="图 1.png">附件</a><p>url(没有.png) url(https://a.b/c.png)</p>`.trim());

  for (const name of ['../外面', '没有', '.program/x', '']) assert.match((await it.page('open', name)).says, /is gone/);
  assert.match((await it.page('open', '工作/周报', '', 'x')).says, /out of date/);
  // No page and nothing else in the folder can be read here, by whatever name this computer is called.
  const get = (at, host = '127.0.0.1') => new Promise((done, fail) => http.get({ host: '127.0.0.1', port: it.port, path: encodeURI(at), headers: { Host: `${host}:${it.port}` } }, (reply) => { reply.resume(); done(reply.statusCode); }).on('error', fail));
  assert.equal(await get('/edit.js'), 200);
  assert.equal(await get('/edit.js', 'example.com'), 403);
  for (const hidden of ['/html-notebook/工作/周报.html', '/.program/server.json', '/server.json', '/notebook.mjs', '/x/html-notebook/工作/周报.html']) assert.equal(await get(hidden), 404, hidden);
  // An app that opens no files gets them with the key, and what is hidden not even so.
  const own = `/${JSON.parse(fs.readFileSync(it.file('.program/server.json'), 'utf8')).key}/html-notebook/`;
  for (const shown of ['工作/周报.html', '工作/图.png', '工作/.nav.js']) assert.equal(await get(own + shown), 200, shown);
  assert.equal(await get(own + '工作/周报.html', 'example.com'), 403);
  for (const hidden of ['.program/server.json', '.program\\server.json', '.program/.nav.js', '../x.html', '工作', '%', '.open.html']) assert.equal(await get(own + hidden), 404, hidden);
  assert.equal(fs.readFileSync(it.file('.open.html'), 'utf8'), fs.readFileSync(path.join(from, 'open.html'), 'utf8'));

  // Asked again it is there already; another version takes its place.
  const { version } = await it.page('who');
  it.run(['start']);
  await new Promise((done) => setTimeout(done, 400));
  assert.equal((await it.page('who')).version, version);
  fs.appendFileSync(it.file('.program/notebook.mjs'), '// \n');
  it.run(['start']);
  for (let i = 0; i < 100 && [version, undefined].includes((await it.page('who').catch(() => null))?.version); i++) await new Promise((done) => setTimeout(done, 30));
  assert.notEqual((await it.page('who')).version, version);
});

test('whoever else has the port keeps it, and the bars say the other one', async (t) => {
  const it = library(t);
  it.put('一', '<p>一</p>');
  it.run([]);
  const other = http.createServer((request, reply) => reply.end('{}'));
  await new Promise((done) => other.listen(it.port, '127.0.0.1', done));
  const server = spawn(process.execPath, [it.file('.program/notebook.mjs'), 'serve']);
  t.after(() => { server.kill(); other.close(); });
  let port = it.port;
  for (let i = 0; i < 200 && port === it.port; i++) { await new Promise((done) => setTimeout(done, 30)); port = JSON.parse(fs.readFileSync(it.file('.program/server.json'), 'utf8')).port; }
  assert.notEqual(port, it.port);
  for (let i = 0; i < 50 && !fs.readFileSync(it.file('.nav.js'), 'utf8').includes(`})(${port}, `); i++) await new Promise((done) => setTimeout(done, 30));
  assert.ok(fs.readFileSync(it.file('.nav.js'), 'utf8').includes(`})(${port}, `));
});

test('whoever has checked finds the program running, only once, and nothing is left when it ends', async (t) => {
  const it = library(t), runs = () => it.page('who').catch(() => null), gone = () => programs(it) === 0;
  it.put('一', '<p>一</p>');
  it.begun = true;
  // Two agents at the same time.
  await Promise.all([1, 2].map(() => promisify(execFile)(process.execPath, [it.file('.program/notebook.mjs')])));
  assert.ok(await until(runs));
  assert.ok(await until(() => programs(it) === 1));
  it.run([]);
  assert.equal(programs(it), 1);
  await it.page('quit');
  assert.ok(await until(gone));
  // It ended in the middle of a conversation: a tool that has nothing to do with the pages leaves it so, one that wrote a page does not.
  it.hook('claude', 'PostToolUse', 'a', 'ls /elsewhere');
  await wait(300);
  assert.ok(gone());
  it.hook('claude', 'PostToolUse');
  assert.ok(await until(runs));
  await it.page('quit');
  assert.ok(await until(gone));
});

test('in the sandbox of an agent it checks, starts nothing and changes nothing', async (t) => {
  const it = library(t), settings = () => fs.readFileSync(it.file('.program/server.json'), 'utf8'), before = settings();
  it.put('一', '<p>一</p>');
  const sealed = `import { Server } from 'node:net'; const no = () => Object.assign(Error('no'), { code: 'EPERM' });
    globalThis.fetch = async () => { throw Object.assign(Error('no'), { cause: no() }); };
    if (LISTEN) Server.prototype.listen = function () { setImmediate(() => this.emit('error', no())); return this; };`;
  const run = (listen, ...what) => execFileSync(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(sealed.replace('LISTEN', listen)), it.file('.program/notebook.mjs'), ...what], { encoding: 'utf8', timeout: 20_000 });
  assert.equal(run(false), FINE);
  assert.equal(run(true), FINE);
  assert.equal(run(true, 'serve'), '');
  await wait(300);
  assert.equal(programs(it), 0);
  assert.equal(settings(), before);
  // Version 0.3.0 left this behind there, and never ran again.
  fs.writeFileSync(it.file('.program/server.json'), '{"port":false,"key":"k"}');
  check(it.root);
  assert.deepEqual(JSON.parse(settings()), { port: 8918, key: 'k' });
});

test('an app that runs it as itself is not what runs in the background', { skip: process.platform === 'win32' }, async (t) => {
  const it = library(t), bin = path.join(path.dirname(it.root), 'bin'), ran = path.join(bin, 'ran');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'node'), `#!/bin/sh\necho "$2" > '${ran}'\n`, { mode: 0o755 });
  const app = `data:text/javascript,Object.defineProperty(process, 'versions', { value: { ...process.versions, electron: '1' } })`;
  const start = (PATH) => execFileSync(process.execPath, ['--import', app, it.file('.program/notebook.mjs'), 'start'], { env: { ...process.env, PATH }, encoding: 'utf8' });
  start(bin + path.delimiter + process.env.PATH);
  for (let i = 0; i < 100 && !(fs.existsSync(ran) && fs.readFileSync(ran, 'utf8')); i++) await new Promise((done) => setTimeout(done, 30));
  assert.equal(fs.readFileSync(ran, 'utf8'), 'serve\n');
  assert.equal(start('/nowhere'), '', 'without Node it stays quiet');
});
