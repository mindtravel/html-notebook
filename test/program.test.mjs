// The program kept with the pages, by itself, as the hooks run it.
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { merge } from '../src/changes.mjs';
import { check } from '../src/check.mjs';
import { parse } from '../src/html.mjs';
import { change } from '../src/pages.mjs';
import { NAME } from './running.mjs';

process.env.PACKUP_LANG = 'en';
const from = fileURLToPath(new URL('../src/', import.meta.url));
// Not one a system hands out by itself, from 32768 on: any connection may have it. Nor one of the other two files that run at the same time.
let ports = 20000 + process.pid % 4000;
function library(t) {
  const root = path.join(fs.mkdtempSync(path.join(os.tmpdir(), '页面 ')), NAME);
  // Neither cpSync nor rmSync: on Windows, those of some versions of Node go astray in a folder of this name.
  for (const name of fs.readdirSync(from, { recursive: true })) if (path.extname(name)) { fs.mkdirSync(path.dirname(path.join(root, '.program', name)), { recursive: true }); fs.copyFileSync(path.join(from, name), path.join(root, '.program', name)); }
  const file = (name) => path.join(root, name), port = ports++;
  fs.writeFileSync(file('.program/server.json'), JSON.stringify({ port, key: 'k', language: 'en' }));
  const page = (what, name = '', body = '', key = 'k') => fetch(`http://127.0.0.1:${port}/page?${new URLSearchParams({ key, do: what, page: name })}`, { method: 'POST', body }).then((it) => it.json());
  // Whatever was run here had the program run in the background.
  t.after(async () => { for (let i = 0; i < 40 && it.begun; i++) if (await page('quit').catch(() => null)) return; else await wait(50); });
  const run = (args, input = '') => { it.begun = true; return execFileSync(process.execPath, [file('.program/packup.mjs'), ...args], { input, encoding: 'utf8' }); };
  const it = {
    root, file, run, port, page,
    put(name, says) { fs.mkdirSync(path.dirname(file(name)), { recursive: true }); fs.writeFileSync(file(name + '.html'), says); },
    move(name, to) { fs.mkdirSync(path.dirname(file(to)), { recursive: true }); fs.renameSync(file(name + '.html'), file(to + '.html')); },
    says: (name) => fs.readFileSync(file(name + '.html'), 'utf8').replace('\uFEFF', '').replace('<script src=".nav.js"></script>\n', ''),
    hook(agent, event, id = 'a', input = `cat > ~/${NAME}/x.html`) { const said = run(['hook', agent], JSON.stringify({ hook_event_name: event, conversationId: id, tool_input: input })); return said && JSON.parse(said); },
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
/** So many words that a page is known by them. */
const words = (what, many = 40) => Array.from({ length: many }, (_, at) => what + at).join(' ');
/** The links in the page [name], as they are written there. */
const links = (it, name) => [...it.says(name).matchAll(/href="([^"]*)"/g)].map((one) => one[1]);
/** A check that is ended when it has written so [many] files. */
function endedAfter(many, it) {
  const { renameSync } = fs;
  fs.renameSync = (...paths) => { if (many-- <= 0) throw Error('Ended'); renameSync(...paths); };
  syncBuiltinESMExports();
  try { check(it.root); } finally { fs.renameSync = renameSync; syncBuiltinESMExports(); }
}

test('says what is wrong with what was written, to each AI in its own form', (t) => {
  const it = library(t), where = fs.realpathSync(it.root).replaceAll('\\', '/');
  it.put('论文/旧的', '<p>旧的</p>\n<div>一直没完\n');
  assert.equal(context(it.hook('claude', 'SessionStart')), `The user's pages are in ${where}/, and the packup skill says how to use them. Their folders now:\n论文`);
  assert.match(it.git('log', '--format=%s'), /snapshot/);
  assert.match(it.git('ls-files'), /^\.gitignore\n[^\n]*\n$/, 'neither the program nor the bar is kept');
  assert.equal(it.hook('claude', 'PostToolUse'), '', 'what was wrong before may stay');
  it.put('论文/旧的', '<p>改了</p>\n<div>一直没完\n');
  assert.equal(it.run([]), FINE);
  it.put('论文/新的', '<h2>摘要</h2>\n<div><b>没完</div>\n<img src="没有.png">\n<table><tr><td>1<td>2<tr><td>1</table>');
  it.put('论文/字', '只有字');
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
  assert.equal(it.hook('claude', 'PostToolUse', 'a', 'ls /别处'), '');
  it.put('读书/书单', '<p>一</p>');
  assert.equal(context(it.hook('claude', 'PostToolUse')), 'The folders have changed. new: 读书');
  assert.equal(it.hook('claude', 'PostToolUse'), '');
  // A page that wants a program of its own, or keeps something in the browser, may have its reasons: only once.
  const calls = '<p>一</p>\n<button>Save</button>\n<script>\nconst at = "http://localhost:3000/";\ndocument.querySelector("button").onclick = () => fetch(at + "save", { method: "POST" });\n</script>';
  it.put('读书/书单', calls);
  assert.match(it.run([]), /^读书\/书单\.html:4  it needs neither a program of its own nor a copy in the browser: [^\n]+$/);
  assert.equal(it.run([]), FINE);
  it.put('读书/书单', calls.replace('一', '二'));
  assert.equal(it.run([]), FINE);
  for (const what of ['localStorage', 'sessionStorage', 'window.indexedDB']) {
    it.put('读书/' + what, `<input>\n<script>\nconst kept = ${what};\n</script>`);
    assert.match(it.run([]), RegExp(`^读书/${what}\\.html:3  it needs neither [^\\n]+$`));
    assert.equal(it.run([]), FINE);
  }
  it.put('读书/地址', '<p>http://localhost:3000/ localStorage</p><script>const at = "http://localhost:3000/";</script><script>fetch("https://a.b/c")</script>');
  assert.equal(it.run([]), FINE);
  // Nor is what a script draws saved, unless it is only filled in for the moment.
  const draws = (what) => `<ul></ul><script>\nconst all = ['a', 'b'], u = document.querySelector('ul');\n${what}\n</script>`;
  for (const [name, what] of Object.entries({ 甲: 'u.innerHTML = all.map((it) => `<li><input type="checkbox"> ${it}</li>`).join("");', 乙: "const box = document.createElement('input'); box.type = 'checkbox'; u.append(box);" })) {
    it.put('读书/' + name, draws(what));
    assert.match(it.run([]), RegExp(`^读书/${name}\\.html:3  controls that a script draws are not saved; [^\\n]+$`));
    assert.equal(it.run([]), FINE);
  }
  it.put('读书/丙', draws(`u.innerHTML = '<li><input type="search"><button>Go</button></li>'; const paper = document.createElement('textarea'); if (all.length <input.length) paper.select();`));
  assert.equal(it.run([]), FINE);
});

test('a snapshot leaves out what is big, and one that was ended midway does not stand in the way of the next', (t) => {
  const it = library(t), video = it.file('一页.files/录像 [1].mp4'), lock = it.file('.git/index.lock');
  const kept = () => it.git('-c', 'core.quotePath=false', 'ls-files').trim().split('\n'), many = () => +it.git('rev-list', '--count', 'HEAD');
  // At most one is made every half hour.
  const later = () => execFileSync('git', ['-C', it.root, '-c', 'user.name=a', '-c', 'user.email=a@localhost', 'commit', '-q', '--amend', '--no-edit'], { env: { ...process.env, GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z' } });
  it.put('一页', '<p>一</p>');
  fs.mkdirSync(path.dirname(video));
  fs.writeFileSync(video, Buffer.alloc(11 * 1024 * 1024));
  fs.writeFileSync(it.file('一页.files/小的.png'), 'x');
  it.hook('claude', 'SessionStart');
  assert.deepEqual(kept(), ['.gitignore', '一页.files/小的.png', '一页.html']);
  // The next one has the bar's line, which the page got only then.
  later();
  it.hook('claude', 'SessionStart');
  later();
  fs.appendFileSync(video, 'x');
  it.hook('claude', 'SessionStart');
  assert.equal(many(), 2, 'nothing else has changed');
  it.put('一页', '<p>二</p>');
  fs.writeFileSync(lock, '');
  it.hook('claude', 'SessionStart');
  assert.equal(many(), 2, 'somebody may be at it');
  fs.utimesSync(lock, Date.now() / 1000 - 3600, Date.now() / 1000 - 3600);
  it.hook('claude', 'SessionStart');
  assert.equal(many(), 3);
  assert.match(it.git('show', 'HEAD:一页.html'), /二/);
  assert.deepEqual(kept(), ['.gitignore', '一页.files/小的.png', '一页.html']);
});

test('conversations that begin at the same moment make one snapshot between them', async (t) => {
  const it = library(t), begin = (id) => { const one = promisify(execFile)(process.execPath, [it.file('.program/packup.mjs'), 'hook', 'claude']); one.child.stdin.end(JSON.stringify({ hook_event_name: 'SessionStart', session_id: id })); return one; };
  it.put('一', '<p>一</p>');
  it.begun = true;
  for (const { stdout } of await Promise.all(['a', 'b', 'c', 'd'].map(begin))) assert.doesNotMatch(stdout, /could not/);
  assert.equal(it.git('rev-list', '--count', 'HEAD').trim(), '1');
});

test('what the program itself cannot do is said once, and all else is done', (t) => {
  const it = library(t), started = () => context(it.hook('claude', 'SessionStart')).split('\n')[0];
  it.put('家/一', '<p>一</p>');
  fs.writeFileSync(it.file('.git'), 'x');
  assert.match(started(), /^Packup could not keep a snapshot of the pages: \S.*\. Please tell the user\.$/);
  assert.match(started(), /^The user's pages are in /);
  fs.unlinkSync(it.file('.git'));
  assert.match(started(), /^The user's pages are in /);
  assert.equal(it.git('rev-list', '--count', 'HEAD').trim(), '1');
  // Nobody can be kept from reading on Windows by this, nor can root.
  if (process.platform === 'win32' || !process.getuid()) return;
  it.put('二', '<a href="家/一.html">一</a><div>');
  fs.chmodSync(it.file('家'), 0);
  try {
    assert.match(it.run([]), /^Packup could not read a folder: EACCES[^\n]*家'\. Please tell the user\.\n二\.html:1  <div> is never closed\nJust fix this file\.$/);
    it.put('二', '<a href="家/一.html">一</a>');
    assert.equal(it.run([]), FINE);
  } finally { fs.chmodSync(it.file('家'), 0o755); }
  assert.equal(it.run([]), FINE);
  it.move('家/一', '家/丙');
  assert.equal(it.run([]), FINE);
  assert.deepEqual(links(it, '二'), ['家/丙.html'], 'what could not be read was not taken for gone');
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
  assert.throws(() => execFileSync(process.execPath, [it.file('.program/packup.mjs'), 'copy', '没有'], { stdio: 'pipe' }), /There is no page 没有/);
});

test('whatever can be ticked or filled in has a number of its own in the file, and nothing else in it changes', async (t) => {
  const it = library(t), page = `<!doctype html><html><head><title><input></title></head><body>
<p><input type="checkbox"> <INPUT TYPE=radio checked /> <input value=a/><input / title="a > b"class="c" / > <input value=it's?a=b></p>
<select><option>一</select> <textarea placeholder='"x" > y'><input></textarea>
<input type="search"> <input type=Password /> <input type="submit"> <!-- <input> --> <template><input></template>
<script>const box = '<input type="checkbox">';</script>
</body></html>
`;
  it.put('甲', page);
  const file = it.file('甲.html'), { mtimeMs } = fs.statSync(file);
  it.run([]);
  const numbered = page.replace('"checkbox"> <INPUT TYPE=radio checked />', '"checkbox" data-packup="1"> <INPUT TYPE=radio checked data-packup="2" />').replace('value=a/>', 'value=a/ data-packup="3">').replace('"c"', '"c" data-packup="4"').replace("it's?a=b>", `it's?a=b data-packup="5">`).replace('<select>', '<select data-packup="6">').replace("> y'>", `> y' data-packup="7">`);
  assert.equal(it.says('甲'), numbered);
  assert.ok(Math.abs(fs.statSync(file).mtimeMs - mtimeMs) < .01);
  // A number stays with what has it. What is new gets another one, and so does a copy.
  const more = numbered.replace('<p>', '<p><input> <input type="checkbox" data-packup="1"> ');
  it.put('甲', more);
  assert.equal(it.run([]), FINE);
  assert.equal(it.says('甲'), more.replace('<p><input>', '<p><input data-packup="8">').replace(/(data-packup="1".*)data-packup="1"/, '$1data-packup="9"'));
  // In the middle of a script that is written in two goes nothing is a tag.
  const half = '<p><input></p>\n<script>\nconst one = "<p><input type=\'checkbox\'></p>";\n', rest = 'const two = "<input>";\n</script>\n<select></select>\n';
  it.put('写两次', half);
  it.run([]);
  assert.equal(it.says('写两次'), half.replace('<input>', '<input data-packup="1">'));
  fs.appendFileSync(it.file('写两次.html'), rest);
  it.run([]);
  assert.equal(it.says('写两次'), half.replace('<input>', '<input data-packup="1">') + rest.replace('<select>', '<select data-packup="2">'));
  // Whoever gets a copy has no use for them.
  assert.ok(!fs.readFileSync(it.run(['copy', '甲']).trim(), 'utf8').includes('data-packup'));
  // One that nobody has checked yet gets them as it is opened, and has to be loaded again to have them, too.
  it.run(['start']);
  assert.ok(await until(() => it.page('who').catch(() => null)));
  it.put('乙', '<input>\n<script src=".nav.js"></script>\n');
  assert.deepEqual(await it.page('open', '乙'), { source: '<input data-packup="1">\n', again: true });
  assert.deepEqual(await it.page('open', '乙'), { source: '<input data-packup="1">\n', again: false });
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
  // A version that kept nothing but snapshots did the last check.
  fs.unlinkSync(it.file('.program/places.json'));
  const written = fs.statSync(it.file('总览.html')).mtimeMs;
  it.move('读书/书单', '归档/书单');
  it.move('读书/笔记', '论文/读书 笔记');
  assert.equal(it.run([]), FINE, 'nobody is told');
  assert.equal(it.says('总览'), '<p>都在这里 <a class="x" href="归档/书单.html">书单</a> <a href="论文/读书%20笔记.html?a=1">笔记</a> <a href="https://a.com/读书/书单.html">网上</a></p>\n');
  assert.equal(it.says('归档/书单'), '<p>正文够长，搬家时认得出来 <a href="../论文/读书%20笔记.html#二">笔记</a> <a href="../读书/没有.html">没有</a></p>\n');
  assert.equal(it.says('论文/读书 笔记'), '<p>另一个页面的内容，和书单完全不同 <a href="../归档/书单.html">书单</a> <a href="../读书/原文.pdf">原文</a></p>\n');
  assert.ok(Math.abs(fs.statSync(it.file('总览.html')).mtimeMs - written) < 2);
  assert.equal(it.run([]), FINE);
  assert.ok(fs.existsSync(it.file('归档/.nav.js')) && fs.existsSync(it.file('读书/原文.pdf')));
  it.keep();
  it.move('归档/书单', '旧的/书单');
  assert.equal(it.run([]), FINE);
  assert.equal(links(it, '总览')[0], '旧的/书单.html');
  assert.ok(!fs.existsSync(it.file('归档')), 'an empty folder goes');
});

test('links follow a page however it was moved, and a copy is a page of its own', (t) => {
  const it = library(t), all = (...names) => names.map((name) => links(it, name));
  it.put('总览', '<a href="甲/一.html">一</a> <a href="甲/二.html">二</a> <a href="甲/三.html">三</a>');
  it.put('甲/一', `<p>${words('一')}</p><a href="二.html">二</a>`);
  it.put('甲/二', `<p>${words('二')}</p><a href="一.html">一</a>`);
  it.put('甲/三', `<p>${words('三')}</p><a href="四.html">四</a>`);
  it.put('甲/四', `<p>${words('四')}</p><a href="三.html">三</a>`);
  it.run([]);
  // By hand, and written anew at once: one is still the same file, where the system tells, the other another one with most of its words.
  it.move('甲/一', '乙/一');
  it.put('乙/一', `<p>${words(process.platform === 'win32' || fs.statSync(it.root).birthtimeMs ? '新' : '一')}</p><a href="二.html">二</a>`);
  it.put('乙/丙/二', `<p>${words('二', 30)} ${words('改', 20)}</p><a href="一.html">一</a>`);
  fs.unlinkSync(it.file('甲/二.html'));
  it.hook('claude', 'SessionStart');
  assert.deepEqual(all('总览', '乙/一', '乙/丙/二'), [['乙/一.html', '乙/丙/二.html', '甲/三.html'], ['丙/二.html'], ['../一.html']]);
  // A folder is copied, as a beginning for another one; then the first is taken away.
  it.put('丁/一', it.says('乙/一'));
  it.put('丁/丙/二', it.says('乙/丙/二'));
  assert.equal(it.run([]), FINE);
  assert.deepEqual(all('总览', '丁/一', '丁/丙/二'), [['乙/一.html', '乙/丙/二.html', '甲/三.html'], ['丙/二.html'], ['../一.html']]);
  fs.unlinkSync(it.file('乙/一.html'));
  fs.unlinkSync(it.file('乙/丙/二.html'));
  it.run([]);
  assert.deepEqual(all('总览', '丁/一', '丁/丙/二'), [['丁/一.html', '丁/丙/二.html', '甲/三.html'], ['丙/二.html'], ['../一.html']]);
  // One is written elsewhere, looked at, and only then taken away where it was.
  it.put('戊/己/一', it.says('丁/一'));
  assert.equal(it.run([]), FINE);
  fs.unlinkSync(it.file('丁/一.html'));
  it.run([]);
  assert.deepEqual(all('总览', '戊/己/一', '丁/丙/二'), [['戊/己/一.html', '丁/丙/二.html', '甲/三.html'], ['../../丁/丙/二.html'], ['../../戊/己/一.html']]);
  // What is old is put away, and something new is written in its place.
  for (const name of ['三', '四']) { it.move(`甲/${name}`, `归档/${name}`); it.put(`甲/${name}`, `<p>${words('另写的' + name)}</p>`); }
  assert.equal(it.run([]), FINE);
  assert.deepEqual(all('总览', '归档/三', '归档/四'), [['戊/己/一.html', '丁/丙/二.html', '甲/三.html'], ['四.html'], ['三.html']]);
});

test('of a link that follows only the address changes, whatever else its tag says', (t) => {
  const it = library(t), says = (to) => `<a title="it was href=x" href="${to}">一</a>\n<a data-href="甲/一.html" class='b>' href="${to}"hidden>一</a>\n<!-- <a href="甲/一.html"> -->\n`;
  it.put('甲/一', `<p>${words('一')}</p>`);
  it.put('总览', says('甲/一.html') + '<A HREF=甲/一.html title=一>一</A>\n');
  it.run([]);
  it.move('甲/一', '乙/一');
  it.run([]);
  assert.equal(it.says('总览'), says('乙/一.html') + '<A href="乙/一.html" title=一>一</A>\n');
});

test('what was put away is still led to, and what was deleted is once more when it is written again', (t) => {
  const it = library(t), leads = (to) => { assert.equal(it.run([]), FINE); assert.deepEqual(links(it, '总览'), [`${to}.html#二`]); };
  it.put('总览', '<p>都在这里</p>\n<a href="甲/一.html#二">一</a>');
  it.put('甲/一', `<p>${words('一')}</p>`);
  it.run([]);
  it.move('甲/一', '旧的/一');
  it.hook('claude', 'SessionStart');
  assert.equal(it.hook('claude', 'PostToolUse'), '');
  leads('旧的/一');
  it.move('旧的/一', '乙/一');
  leads('乙/一');
  fs.unlinkSync(it.file('乙/一.html'));
  leads('乙/一');
  it.put('丙/一', `<p>${words('一')}</p>`);
  leads('丙/一');
});

test('links follow files and folders, too, and on Windows also outside of the root', (t) => {
  const it = library(t), beside = (name) => path.join(path.dirname(it.root), name), url = (name) => pathToFileURL(beside(name)).href;
  const add = (file, says = file) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, says); }, move = (one, other) => { fs.mkdirSync(path.dirname(other), { recursive: true }); fs.renameSync(one, other); };
  // Of the last two only what they lead to counts: Windows has two names for a folder like this one.
  const leads = (page, near, far) => {
    assert.equal(it.run([]), FINE);
    const all = links(it, page), real = (file) => fs.existsSync(file) ? fs.realpathSync.native(file) : file;
    assert.deepEqual(all.slice(0, -2), near);
    assert.deepEqual(all.slice(-2).map((one) => real(one.startsWith('file:') ? fileURLToPath(one) : one)), far.map((name) => real(beside(name))));
  };
  add(it.file('素材/片子 #1.mp4')); add(it.file('素材/图/一.png')); add(it.file('工作/附件.zip')); add(beside('外面/合同 100%.docx')); add(beside('外面/别的/说明.txt'));
  it.put('工作/总览', `<a href="../素材/片子%20%231.mp4#t=3">片子</a> <a href="../素材/图/">图</a> <a href="../素材/图/一.png">一</a> <a href="附件.zip">附件</a> <a href="${url('外面/合同 100%.docx')}">合同</a> <a href="${beside('外面/别的')}">别的</a>`);
  leads('工作/总览', ['../素材/片子%20%231.mp4#t=3', '../素材/图/', '../素材/图/一.png', '附件.zip'], ['外面/合同 100%.docx', '外面/别的']);

  // Given another name on the way; a folder with all there is in it. One that was deleted meanwhile does not keep the others from being found.
  const far = process.platform === 'win32' ? ['外面/签了/合同.docx', '外面/签了/其他'] : ['外面/合同 100%.docx', '外面/别的'];
  add(beside('外面/没了.txt'));
  it.put('别的', `<a href="${url('外面/没了.txt')}">没了</a>`);
  it.run([]);
  fs.unlinkSync(beside('外面/没了.txt'));
  move(it.file('素材/片子 #1.mp4'), it.file('成片/片子 定稿.mp4'));
  move(it.file('素材/图'), it.file('成片/插图'));
  move(beside('外面/合同 100%.docx'), beside('外面/签了/合同.docx'));
  move(beside('外面/别的'), beside('外面/签了/其他'));
  leads('工作/总览', ['../成片/片子%20定稿.mp4#t=3', '../成片/插图/', '../成片/插图/一.png', '附件.zip'], far);
  // The page itself, alone and with its folder.
  it.move('工作/总览', '工作/今年/总览');
  leads('工作/今年/总览', ['../../成片/片子%20定稿.mp4#t=3', '../../成片/插图/', '../../成片/插图/一.png', '../附件.zip'], far);
  move(it.file('工作'), it.file('旧的/工作'));
  leads('旧的/工作/今年/总览', ['../../../成片/片子%20定稿.mp4#t=3', '../../../成片/插图/', '../../../成片/插图/一.png', '../附件.zip'], far);
  move(it.file('旧的/工作/今年/总览.html'), it.file('工作/总览.html'));
  leads('工作/总览', ['../成片/片子%20定稿.mp4#t=3', '../成片/插图/', '../成片/插图/一.png', '../旧的/工作/附件.zip'], far);
  // Where something new is in the place of the old one, or the old one was only deleted, the link stays. Copied there and removed here is as good as moved.
  move(it.file('旧的/工作/附件.zip'), it.file('附件.zip'));
  add(it.file('旧的/工作/附件.zip'), '另一个');
  const film = it.file('成片/片子 定稿.mp4'), { atime, mtime } = fs.statSync(film);
  fs.copyFileSync(film, it.file('片子 定稿.mp4'));
  fs.utimesSync(it.file('片子 定稿.mp4'), atime, mtime);
  for (const one of [film, it.file('成片/插图/一.png')]) fs.unlinkSync(one);
  leads('工作/总览', ['../片子%20定稿.mp4#t=3', '../成片/插图/', '../成片/插图/一.png', '../旧的/工作/附件.zip'], far);
});

test('hundreds of pages are moved long before a hook is ended, and what was ended midway is finished', (t) => {
  const it = library(t), all = Array.from({ length: 300 }, (_, at) => at);
  for (const at of all) it.put(`甲/${at}`, `<p>${words(`p${at}n`)}</p><a href="${(at + 1) % all.length}.html">下一页</a><a href="../总览.html">总览</a>`);
  it.put('总览', all.map((at) => `<a href="甲/${at}.html">${at}</a>`).join('\n'));
  check(it.root);
  for (const at of all) it.move(`甲/${at}`, `乙/丙/${at}`);
  endedAfter(100, it);
  const begun = Date.now();
  check(it.root);
  assert.ok(Date.now() - begun < 10_000);
  assert.deepEqual(links(it, '总览'), all.map((at) => `乙/丙/${at}.html`));
  for (const at of all) assert.deepEqual(links(it, `乙/丙/${at}`), [`${(at + 1) % all.length}.html`, '../../总览.html']);
  assert.equal(check(it.root), '');
});

test('whatever is done to the pages, each link leads to its page, or to where that was last', (t) => {
  const it = library(t), at = new Map(), last = new Map(), used = new Set(), { join, dirname, relative } = path.posix;
  let seed = 1, id = 0, round = 0, busy;
  const any = (many) => { seed = seed + 0x6D2B79F5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x ^= x + Math.imul(x ^ x >>> 7, 61 | x); return ((x ^ x >>> 14) >>> 0) % many; };
  const pick = (list) => list[any(list.length)], here = () => [...at].filter(([, place]) => place);
  // None is used twice: a link would lead to the other page there.
  const free = () => { for (;;) { const place = pick(['', '甲/', '乙/', '甲/丙/', '乙/丙/', 'a b/']) + any(200); if (!used.has(place)) { used.add(place); return place; } } };
  const make = () => {
    const place = free(), to = [1, 2].map(() => pick(here())).filter(Boolean);
    for (const [one] of to) busy.add(one);
    it.put(place, `<p>${words(`p${++id}n`)}</p>` + to.map(([one, there]) => `<a href="${encodeURI(relative(dirname(place), there))}.html" title="${one}">去</a>`).join(''));
    at.set(id, place);
    busy.add(id);
  };
  const move = ([one, place]) => {
    at.set(one, free());
    it.move(place, at.get(one));
    // As often as not something is written in it at once, by one who writes the file anew.
    if (any(2)) { const says = it.says(at.get(one)).replace('</p>', ` ${words(`more${round}n`, 9)}</p>`); fs.unlinkSync(it.file(at.get(one) + '.html')); it.put(at.get(one), says); }
  };
  const remove = ([one, place]) => { fs.unlinkSync(it.file(place + '.html')); at.set(one, null); last.set(one, place); };
  for (; round < 80; round++) {
    busy = new Set();
    for (let acts = 1 + any(4); acts; acts--) {
      const one = pick(here().filter(([one]) => !busy.has(one)));
      if (!one || here().length < 12 || !any(4)) make(); else { busy.add(one[0]); (any(5) ? move : remove)(one); }
    }
    if (!any(3)) endedAfter(any(9), it);
    assert.equal(check(it.root), '');
    for (const [, place] of here()) for (const [, href, to] of it.says(place).matchAll(/href="([^"]*)" title="(\d+)"/g)) {
      const leads = join(dirname(place), decodeURI(href)).slice(0, -5);
      assert.equal(leads, at.get(+to) ?? last.get(+to), `round ${round}, in ${place}`);
    }
  }
});

test('what was moved this moment is found when somebody asks for it, also from a page that is open since before', async (t) => {
  const it = library(t), at = (place) => place.split('/').map(encodeURIComponent).join('/'), follow = (address, page = '总览') => it.page('follow', page, address);
  it.put('总览', '<p>都在这里 <a href="甲/一.html">一</a> <a href="甲/片子.mp4">片子</a> <a href="https://a.b/甲/一.html">网上</a></p>');
  it.put('甲/一', `<p>${words('一')}</p>`);
  fs.writeFileSync(it.file('甲/片子.mp4'), '片子');
  it.run([]);
  await until(() => it.page('who').catch(() => null));
  for (const address of ['甲/一.html', '甲/片子.mp4', 'https://a.b/甲/一.html', '']) assert.deepEqual(await follow(address), {}, 'it leads there');
  it.move('甲/一', '乙/二 #1');
  assert.deepEqual(await follow('甲/一.html'), { to: at('乙/二 #1.html') });
  assert.equal(links(it, '总览')[0], '乙/二%20%231.html', 'and the page has it, too');
  fs.renameSync(it.file('甲'), it.file('丙'));
  assert.deepEqual(await follow(pathToFileURL(it.file('甲/片子.mp4')).href), { to: at('丙/片子.mp4') });
  // Both, and one after the other, seen from where the page was when it was opened.
  it.move('总览', '丁/总览');
  it.move('乙/二 #1', '戊/二');
  assert.deepEqual(await follow('乙/二%20%231.html'), { to: at('戊/二.html') });
  assert.deepEqual(await follow('甲/一.html'), { to: at('戊/二.html') });
  assert.deepEqual(await it.page('look', '总览', '{"at":"1"}'), { to: '丁/总览' });
  const { source } = await it.page('open', '总览');
  assert.equal(source, it.says('丁/总览'));
  it.move('丁/总览', '总的');
  assert.equal((await it.page('save', '总览', JSON.stringify({ before: source, text: source.replace('都在', '全在') }))).source, it.says('总的'));
  assert.match(it.says('总的'), /全在/);
  // What is nowhere is said to be so.
  fs.unlinkSync(it.file('丙/片子.mp4'));
  for (const place of ['甲/片子.mp4', '没有.html']) { const { to, says } = await follow(place); assert.equal(to, null); assert.ok(says.startsWith(place + ' ')); }
  assert.equal(it.run([]), FINE);
});

test('every page has its bar, also one that was put there by hand', async (t) => {
  const it = library(t), barred = (name) => /<script src="\.nav\.js"><\/script>\n$/.test(fs.readFileSync(it.file(name + '.html'), 'utf8')) && fs.existsSync(it.file(path.dirname(name) + '/.nav.js'));
  it.put('一', '<p>一</p>');
  it.hook('claude', 'SessionStart');
  it.put('下载的/二', '<p>二</p>');
  it.hook('claude', 'SessionStart', 'b');
  assert.ok(barred('下载的/二'));
  // Contents asks for this when it is opened. While something is being written, that is left alone.
  it.put('下载的/三', '<p>三</p>');
  await until(() => it.page('who').catch(() => null));
  await it.page('tidy');
  assert.ok(!barred('下载的/三'));
  for (const name of ['一', '下载的/二', '下载的/三']) fs.utimesSync(it.file(name + '.html'), 1, 1);
  await it.page('tidy');
  assert.ok(barred('下载的/三'));
  // Its path is set right, whatever was written.
  for (const [at, path] of ['../../.nav.js', './.nav.js', 'C:\\a b\\.nav.js'].entries()) it.put(`深/一层/${at}`, `<p>${at}</p>\n<script defer src="${path}"></script>\n`);
  assert.equal(it.run([]), FINE);
  for (const at of [0, 1, 2]) { assert.equal(it.says(`深/一层/${at}`), `<p>${at}</p>\n`); assert.ok(barred(`深/一层/${at}`)); }
});

/** the looks of the template [name] beside the page [place], without the line that says where they are from. */
const looks = (it, place, name = '默认') => { const file = it.file(path.posix.join(path.posix.dirname(place), `.${name}.css`)); return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/^\uFEFF\/\* Made from (Templates|模板)\/[^/]*\.html\. Change it there\. \*\/\n/, '') : null; };

test('a page has the looks of a template only where it names it', (t) => {
  const it = library(t), plain = '<h1>甲</h1>', whole = '<!doctype html>\n<html lang="zh">\n<head>\n  <meta charset="utf-8">\n</head>\n<body><p>乙</p></body>\n</html>\n';
  it.put('甲', plain);
  it.put('工作/乙', whole);
  it.put('工作/丙', '<link rel="stylesheet" href=".笔记.css">\n<h1>丙</h1>\n');
  assert.equal(it.run([]), '工作/丙.html:1  .笔记.css is not beside the page\nJust fix this file.');
  it.put('模板/笔记', '<style>\nh1{color:red;background:url("图.png")}\n</style>\n<h1>笔记</h1>\n<style>p{margin:0}</style>\n');
  fs.writeFileSync(it.file('模板/图.png'), Buffer.from([1, 2, 3]));
  assert.equal(it.run([]), FINE);
  assert.equal(looks(it, '工作/丙', '笔记'), 'h1{color:red;background:url("data:image/png;base64,AQID")}\np{margin:0}\n');
  // Nobody else is given anything.
  assert.deepEqual([it.says('甲').trim(), it.says('工作/乙')], [plain, whole]);
  assert.deepEqual(fs.readdirSync(it.root, { recursive: true }).filter((name) => name.endsWith('.css') && !name.startsWith('.program')), [path.join('工作', '.笔记.css')]);

  // What is written there shows on every page that names it, and the pages stay as they are.
  const before = fs.statSync(it.file('工作/丙.html'));
  it.put('模板/笔记', '<style>h1{color:blue}</style>\n<h1>笔记</h1>\n');
  assert.equal(it.run([]), FINE);
  assert.equal(looks(it, '工作/丙', '笔记'), 'h1{color:blue}\n');
  assert.deepEqual([fs.statSync(it.file('工作/丙.html')).ino, fs.statSync(it.file('工作/丙.html')).mtimeMs], [before.ino, before.mtimeMs]);

  // It goes with the page, and is not left behind.
  it.move('工作/丙', '学习/新/丙');
  assert.equal(it.run([]), FINE);
  assert.deepEqual([looks(it, '学习/新/丙', '笔记'), looks(it, '工作/乙', '笔记')], ['h1{color:blue}\n', null]);
  it.move('学习/新/丙', '丙');
  assert.equal(it.run([]), FINE);
  assert.deepEqual([looks(it, '丙', '笔记'), fs.existsSync(it.file('学习'))], ['h1{color:blue}\n', false]);

  // A copy has it in itself.
  assert.equal(fs.readFileSync(it.run(['copy', '丙']).trim(), 'utf8'), '\uFEFF<style>\nh1{color:blue}\n</style>\n<h1>丙</h1>\n');

  // Whoever takes the template away does not take the looks of the pages away.
  fs.unlinkSync(it.file('模板/笔记.html'));
  it.move('丙', '学习/丙');
  assert.equal(it.run([]), FINE);
  assert.equal(looks(it, '学习/丙', '笔记'), 'h1{color:blue}\n');
  // A file that was not made here is left alone.
  fs.writeFileSync(it.file('工作/.自己的.css'), 'p{color:red}');
  it.put('模板/自己的', '<style>p{color:blue}</style>');
  it.put('工作/丁', '<link rel=stylesheet href="./.%E8%87%AA%E5%B7%B1%E7%9A%84.css"><p>丁</p>');
  assert.equal(it.run([]), FINE);
  fs.unlinkSync(it.file('工作/丁.html'));
  it.run([]);
  assert.equal(looks(it, '工作/丁', '自己的'), 'p{color:red}');
});

test('with a template called Default, a page that says nothing of its looks has those', (t) => {
  for (const [folder, name] of [['Templates', 'Default'], ['模板', '默认']]) {
    const it = library(t), line = `<link rel="stylesheet" href=".${name}.css">`;
    const pages = {
      '甲': ['<h1>甲</h1>\n', `<!doctype html>${line}\n<h1>甲</h1>\n`],
      '工作/整页': ['<!doctype html>\n<html lang="zh">\n<head>\n  <meta charset="utf-8">\n</head>\n<body><p>乙</p></body>\n</html>\n', `<!doctype html>\n<html lang="zh">\n<head>\n${line}\n  <meta charset="utf-8">\n</head>\n<body><p>乙</p></body>\n</html>\n`],
      '工作/没有头': ['<!-- <head> --><!DOCTYPE html><html data-a="1>0"><body><p>丙</p></body></html>\n', `<!-- <head> --><!DOCTYPE html><html data-a="1>0">\n${line}<body><p>丙</p></body></html>\n`],
      '工作/没写类型': ['<html>\n<p>丙</p></html>\n', `<!doctype html><html>\n${line}\n<p>丙</p></html>\n`],
      '工作/自己的': ['<style></style><p>丁</p>\n'], '工作/图': ['<svg><style>path{fill:red}</style><path d="M0 0"/></svg>\n'], '工作/别处的': ['<link href="https://a.b/c.css" rel="stylesheet"><p>戊</p>\n'],
    };
    for (const [place, [says]] of Object.entries(pages)) it.put(place, says);
    it.hook('claude', 'SessionStart');
    it.put(`${folder}/${name}`, '<style>h1{color:red}</style>\n<h1>样子</h1>\n');
    // What an earlier version remembers of the pages does not say how they look.
    const memory = it.file('.program/places.json'), known = JSON.parse(fs.readFileSync(memory, 'utf8'));
    for (const one of Object.values(known)) delete one.looks;
    fs.writeFileSync(memory, JSON.stringify(known));
    const { mtimeMs } = fs.statSync(it.file('甲.html'));
    // Ended midway, it is finished by the next one.
    for (const many of [0, 2, 4]) endedAfter(many, it);
    assert.equal(it.run([]), FINE);
    const right = () => { for (const [place, [says, dressed = says]] of Object.entries(pages)) assert.equal(it.says(place), dressed); };
    right();
    assert.ok(Math.abs(fs.statSync(it.file('甲.html')).mtimeMs - mtimeMs) < .01);
    assert.deepEqual([looks(it, '甲', name), looks(it, '工作/整页', name), looks(it, `${folder}/${name}`, name)], ['h1{color:red}\n', 'h1{color:red}\n', null]);
    // Also one that comes later, and one that was made before and is written anew.
    pages['学习/新的'] = ['<p>己</p>\n', `<!doctype html>${line}\n<p>己</p>\n`];
    it.put('学习/新的', '<p>己</p>\n');
    it.put('甲', '<h1>甲</h1>\n');
    assert.equal(context(it.hook('claude', 'PostToolUse')), 'The folders have changed. new: ' + (folder === 'Templates' ? 'Templates, 学习' : '学习, 模板'));
    right();
    // What it is given does not hide what is wrong with it.
    it.put('学习/字', '只有字');
    it.put('学习/断了', '<p>一</p>\n<div class="x"');
    assert.match(it.run([]), /^学习\/字\.html  a page is written in HTML[^\n]*\nJust fix this file\.\n学习\/断了\.html  [^\n]+\nJust fix this file\.$/);
    for (const one of ['字', '断了']) fs.unlinkSync(it.file(`学习/${one}.html`));
    it.run([]);
    const times = Object.keys(pages).map((place) => fs.statSync(it.file(place + '.html')).ino);
    it.run([]);
    assert.deepEqual(Object.keys(pages).map((place) => fs.statSync(it.file(place + '.html')).ino), times);
    // Without the template nothing is given to new ones.
    fs.unlinkSync(it.file(`${folder}/${name}.html`));
    it.put('学习/再来', '<p>庚</p>\n');
    it.run([]);
    assert.equal(it.says('学习/再来'), '<p>庚</p>\n');
    right();
  }
});

test('a page is taken apart as a browser does it', () => {
  const tree = ({ name, inside }) => `${name}(${inside.map((it) => typeof it === 'string' ? it : tree(it)).join(' ')})`;
  for (const [source, made] of [
    ['<ul><li>a<li>b<ul><li>c</ul><li>d</ul>', '(ul(li(a) li(b ul(li(c))) li(d)))'],
    ['<p>a<b>b<div>c</div>', '(p(a b(b)) div(c))'],
    ['<table><td>a<td>b<tr><th>c</table>', '(table(tbody(tr(td(a) td(b)) tr(th(c)))))'],
    ['<select><option>a<optgroup><option>b<optgroup><option>c</select>', '(select(option(a) optgroup(option(b)) optgroup(option(c))))'],
    ['<p>a<template><p>b</template>c', '(p(a template(p(b)) c))'],
    ['<template><td>a<td>b</template>', '(template(td(a) td(b)))'],
    ['<a title=x="y>z</a>', '(a(z))'],
    ['<a title="x>y"href=b>z</a>', '(a(z))'],
    ['<textarea><b>a</textarea><!-- <b> -->b', '(textarea(<b>a) b)'],
  ]) assert.equal(tree(parse(source).root), made, source);
});

test('two who write a page at the same time both find in it what they wrote', (t) => {
  const list = (...all) => `<ul>\n${all.map((it) => `<li><label><input type="checkbox"${it.startsWith('x ') ? ' checked' : ''}> ${it.replace('x ', '')}</label></li>\n`).join('')}</ul>\n`;
  const both = (...three) => { const { text, lost } = merge(...three.map((it) => list(...it))); return [text, lost]; };
  assert.deepEqual(both(['a', 'b'], ['a', 'mine', 'b'], ['a', 'theirs', 'b']), [list('a', 'mine', 'theirs', 'b'), false], 'one more line each, at the same place');
  assert.deepEqual(both(['a', 'x b'], ['a', 'x mine', 'x b'], ['x a', 'b']), [list('x a', 'x mine', 'b'), false], 'the tick is taken from its own line, not from the new one beside it');
  assert.deepEqual(both(['a', 'b', 'c'], ['a', 'c'], ['x a', 'b', 'c']), [list('x a', 'c'), false]);
  assert.deepEqual(both(['a', 'b'], ['a', 'mine'], ['x a', 'theirs']), [list('x a', 'mine'), true], 'of what both have changed the words of the person stay');

  const it = library(t), file = it.file('一.html'), other = (how) => it.put('一', how(it.says('一')));
  it.put('一', '<p>a</p>\n<p>b</p>\n');
  let tries = 0;
  const { source } = change(file, (now) => { if (!tries++) other((says) => says.replace('b', 'theirs')); return now.replace('a', 'mine'); });
  assert.deepEqual([tries, source, it.says('一')], [2, '<p>mine</p>\n<p>theirs</p>\n', source], 'somebody else has written it since it was read');
  assert.throws(() => change(file, (now) => { other((says) => says + '<p>more</p>\n'); return now.replace('mine', 'yours'); }), /being written all the time|一直有人在写/);
  assert.doesNotMatch(it.says('一'), /yours/);
  assert.deepEqual(fs.readdirSync(it.root).sort(), ['.program', '一.html'], 'nothing is left behind');
});

test('an agent that writes back an older page is told what the person had changed, once', async (t) => {
  const it = library(t), name = '家/预算', told = () => { const said = it.hook('claude', 'PostToolUse'); return said && context(said); };
  const person = async (from, to) => {
    const { source } = await it.page('open', name);
    assert.ok(source.includes(from), from);
    assert.equal((await it.page('save', name, JSON.stringify({ before: source, text: source.replace(from, to) }))).says, undefined);
  };
  const back = (line, says) => `${name}.html:${line}  ${says}\nPut this back, unless the user has asked for it to be so.`;
  it.put(name, '<h1>Kitchen</h1>\n<p>It may cost 300.</p>\n<label><input type="checkbox"> Paint</label>\n<p>He comes on Monday.</p>\n');
  it.run(['start']);
  assert.ok(await until(() => it.page('who').catch(() => null)));
  await person('300', '500');
  assert.equal(told(), '', 'what the person has changed is there');
  const early = it.says(name);
  await person('type="checkbox"', 'type="checkbox" checked');
  const late = it.says(name);

  // It had read the page after the first change and before the second.
  const box = back(3, 'the user has made this “<label><input type="checkbox" checked> Paint</label>”, and it is “<label><input type="checkbox"> Paint</label>” again');
  it.put(name, early.replace('Kitchen', 'New kitchen'));
  assert.equal(told(), box);
  assert.equal(told(), '', 'it may be meant to be so');
  it.put(name, late);
  assert.equal(told(), '');
  await person('He comes on Monday.</p>', 'He comes on Monday.</p>\n<p>Ask for the key.</p>');
  await person('<h1>Kitchen</h1>\n', '');
  it.put(name, late);
  assert.equal(told(), `${name}.html:1  “<h1>Kitchen</h1>”, which the user has taken out, is back\n` + back(5, '“<p>Ask for the key.</p>”, which the user has added, is gone'));
  // What the agent makes of what it has read since is no mistake.
  await person('He comes', 'She comes');
  it.put(name, it.says(name).replace('She comes on Monday.', 'She does not come.'));
  assert.equal(told(), '');
  await person('<p>She does not come.</p>\n', '');
  it.put(name, it.says(name) + '<p>He does not come.</p>\n');
  assert.equal(told(), '', 'a line like one that was taken out is another one');
  // All this goes along with a page that is moved, also while the person writes in it, and the next one in its place has none of it.
  const plain = it.says(name), moved = '家/旧预算';
  await person('Paint', 'White paint');
  const { source } = await it.page('open', name);
  it.move(name, moved);
  assert.equal((await it.page('save', name, JSON.stringify({ before: source, text: source.replace('White', 'Grey') }))).lost, false);
  assert.equal(it.says(moved), source.replace('White', 'Grey'));
  // Where the system has no number for a file, one cannot be told from the other.
  if (fs.statSync(it.root).birthtimeMs) it.put(name, plain);
  assert.equal(told(), '');
  it.put(moved, plain);
  assert.equal(told(), back(3, 'the user has made this “<label><input type="checkbox" checked> Grey paint</label>”, and it is “<label><input type="checkbox" checked> Paint</label>” again').replace(name, moved));
  // Nor has one that says something else altogether.
  it.put(moved, `<h1>Garden</h1>\n<p>${words('new')}</p>\n`);
  assert.equal(told(), '');
  it.put(moved, `<h1>Garden</h1>\n<p>${words('new')}</p>\n<label><input type="checkbox" checked> Paint</label>\n`);
  assert.equal(told(), '');
});

test('the program finds the pages that say all the words, and the line that says them', async (t) => {
  const it = library(t);
  it.put('家/待办', '<h1>这周要做的</h1>\n<ul><li>买菜</li><li><label><input type="checkbox"> 明天，交<b>房</b>租！别忘了</label></li></ul>');
  it.put('论文/实验', '<p>The cache of <i>K</i>V pairs</p>');
  it.put('论文/综述', '<p>Why a KV\n  cache helps: R&amp;D says so</p><table><tr><td>甲</td><td>乙</td></tr></table>');
  it.put('日记', '<style>.kv{}</style><script>"KV cache"</script><textarea>鱼 &lt;b&gt;</textarea><input value="虾"><input type="hidden" value="蟹"><!-- 贝 --><p title="螺">海边 &rarr; 山，票&nbsp;&le; 300 &#8364;</p>');
  it.run([]);
  for (const [at, name] of ['日记', '论文/综述', '论文/实验', '家/待办'].entries()) fs.utimesSync(it.file(name + '.html'), 1_000 + at, 1_000 + at);
  it.hook('claude', 'SessionStart');
  for (let i = 0; i < 100 && !await it.page('who').catch(() => null); i++) await new Promise((done) => setTimeout(done, 30));
  const find = async (words) => (await it.page('search', '日记', words)).found;
  assert.deepEqual(await find('交房租'), [['家/待办', ' 明天，', '交房租', '！别忘了']], 'a word of which a part is bold is one word');
  assert.deepEqual(await find('kv  Cache'), [['论文/综述', 'Why a ', 'KV cache', ' helps: R&D says so'], ['论文/实验', 'The cache of ', 'KV', ' pairs']], 'first where they stand together, though it is older');
  assert.deepEqual(await find('ach'), [['论文/实验', 'The ', 'cache', ' of KV pairs'], ['论文/综述', 'Why a KV ', 'cache', ' helps: R&D says so']], 'the last written first, and the whole word');
  assert.deepEqual((await find('r&d')).map(([page]) => page), ['论文/综述']);
  assert.deepEqual([await find('甲乙'), (await find('甲 乙')).length], [[], 1], 'two cells are not one word');
  assert.deepEqual([(await find('<b>')).length, (await find('虾')).length], [1, 1], 'what is in a field');
  assert.deepEqual(await find('海边 → 山'), [['日记', '', '海边 → 山', '，票 ≤ 300 €']], 'signs that are written by their names');
  for (const unseen of ['蟹', '贝', '螺', '.kv', 'nbsp', '没有的', '(*[\\', '', '  ']) assert.deepEqual(await find(unseen), [], unseen);
  // It keeps what it has read, and sees what changed since.
  it.put('日记', '<p>交房租</p>');
  fs.renameSync(it.file('论文/实验.html'), it.file('论文/旧实验.html'));
  assert.deepEqual([(await find('房租')).map(([page]) => page), (await find('pairs')).map(([page]) => page), await find('海边')], [['日记', '家/待办'], ['论文/旧实验'], []]);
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

  // Which file it took the place of, and which one it is now, is what an open page asks for.
  const at = async () => (await it.page('look', '工作/周报', '{}')).at;
  const save = async (before, text) => { const now = await at(), { was, at: then, ...more } = await it.page('save', '工作/周报', JSON.stringify({ before, text })); if (!more.says) assert.deepEqual([was, then], [now, await at()]); return more; };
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
  if (process.platform !== 'win32') assert.equal(fs.readFileSync(copied.replace('Saved as ', ''), 'utf8'), '\uFEFF' + both.source.replace('甲改', '甲再改').replace('图.png', 'data:image/png;base64,AQID'));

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
  for (const hidden of [`/${NAME}/工作/周报.html`, '/.program/server.json', '/server.json', '/packup.mjs', `/x/${NAME}/工作/周报.html`]) assert.equal(await get(hidden), 404, hidden);
  // An app that opens no files gets them with the key, and what is hidden not even so. It asks by the whole path, or from the folder of all pages on, as the plugin of DSH did until 0.7.0.
  for (const name of ['工作/.默认.css', '.program/.x.css']) fs.writeFileSync(it.file(name), '');
  for (const folder of [[NAME], it.root.split(path.sep).filter(Boolean)]) {
    const own = ['', JSON.parse(fs.readFileSync(it.file('.program/server.json'), 'utf8')).key, ...folder, ''].join('/');
    for (const shown of ['工作/周报.html', '工作/图.png', '工作/.nav.js', '工作/.默认.css']) assert.equal(await get(own + shown), 200, own + shown);
    assert.equal(await get(own + '工作/周报.html', 'example.com'), 403);
    for (const hidden of ['.program/server.json', '.program\\server.json', '.program/.nav.js', '.program/.x.css', '../x.html', '工作', '%', '.open.html']) assert.equal(await get(own + hidden), 404, own + hidden);
  }
  assert.equal(fs.readFileSync(it.file('.open.html'), 'utf8'), fs.readFileSync(path.join(from, 'open.html'), 'utf8'));

  // Asked again it is there already; another version takes its place.
  const { version } = await it.page('who'), seen = await at();
  it.run(['start']);
  await new Promise((done) => setTimeout(done, 400));
  assert.equal((await it.page('who')).version, version);
  assert.equal(await at(), seen);
  fs.appendFileSync(it.file('.program/packup.mjs'), '// \n');
  it.run(['start']);
  for (let i = 0; i < 100 && [version, undefined].includes((await it.page('who').catch(() => null))?.version); i++) await new Promise((done) => setTimeout(done, 30));
  assert.notEqual((await it.page('who')).version, version);
  // So the pages that are open are loaded again, and have its bar.
  assert.notEqual(await at(), seen);
  assert.equal(Math.trunc(await at()), Math.trunc(seen));
});

test('a script that lies among the pages is run for whoever has the key, and says how it went', async (t) => {
  const it = library(t), windows = process.platform === 'win32', put = (name, says) => { fs.mkdirSync(path.dirname(it.file(name)), { recursive: true }); fs.writeFileSync(it.file(name), says); };
  const run = async (name, what = 'run') => (await it.page(what, '工作/周报', name.split('/').map(encodeURIComponent).join('/'))).says;
  it.put('工作/周报', '<p>一</p>\n');
  // In its own folder. The last line is what it says.
  put('工作/更 新.mjs', `import fs from 'node:fs'; const page = '周报.html'; fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('一', '二')); console.log('读了 1 个'); console.log('更新好了\\n');`);
  put('工作/坏.js', `console.log('开始'); console.error('at first'); throw TypeError('没有这个');`);
  put('工作/停.cjs', 'process.exit(3)');
  put('工作/安静.mjs', '');
  put('工作/长.mjs', `console.log('长'.repeat(5000))`);
  // Nobody answers what it asks.
  const shell = windows ? '试 (1)&二.cmd' : '试 (1)&二.sh', kept = it.file('工作/次数');
  put('工作/' + shell, windows ? '@echo off\r\npause >nul\r\necho done 3\r\n' : 'read x; [[ $((1 + 2)) == 3 ]] && echo done 3');
  put('工作/慢.mjs', `import fs from 'node:fs'; fs.appendFileSync(${JSON.stringify(kept)}, 'x'); setTimeout(() => console.log('慢的好了'), 700);`);
  it.run([]);
  it.run(['start']);
  assert.ok(await until(() => it.page('who').catch(() => null)));
  assert.equal(await run('工作/更 新.mjs'), '更新好了');
  assert.equal(it.says('工作/周报'), '<p>二</p>\n');
  assert.equal(await run('工作/坏.js'), '坏.js failed: TypeError: 没有这个');
  assert.equal(await run('工作/停.cjs'), '停.cjs failed: it ended with 3');
  assert.equal(await run('工作/安静.mjs'), '安静.mjs is done');
  assert.equal(await run('工作/长.mjs'), '长'.repeat(300));
  assert.equal(await run('工作/' + shell), 'done 3');
  assert.deepEqual(await Promise.all([run('工作/慢.mjs'), run('工作/慢.mjs')]), ['慢的好了', '慢的好了']);
  assert.equal(fs.readFileSync(kept, 'utf8'), 'x', 'two clicks run it once');
  assert.match(await run('工作/没有.mjs'), /没有\.mjs is not there$/);
  // What it makes of the page is what the person wants, who has clicked: nobody is to put anything back.
  put('工作/重来.mjs', `import fs from 'node:fs'; const page = '周报.html'; fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace(' checked', ''));`);
  it.put('工作/周报', '<label><input type="checkbox"> 甲</label>\n');
  const { source } = await it.page('open', '工作/周报');
  assert.equal((await it.page('save', '工作/周报', JSON.stringify({ before: source, text: source.replace('type="checkbox"', 'type="checkbox" checked') }))).lost, false);
  assert.equal(await run('工作/重来.mjs'), '重来.mjs is done');
  assert.doesNotMatch(it.says('工作/周报'), /checked/);
  assert.equal(it.run([]), FINE);
  assert.match((await it.page('run', '工作/周报', '工作/慢.mjs', 'x')).says, /out of date/);
});

test('no other script is run', { skip: process.platform !== 'linux' }, async (t) => {
  const it = library(t), bin = fs.mkdtempSync(path.join(os.tmpdir(), '桌面 ')), ran = path.join(bin, 'ran'), script = `import fs from 'node:fs'; fs.appendFileSync(${JSON.stringify(ran)}, 'x');`;
  // A desktop that opens nothing.
  fs.writeFileSync(path.join(bin, 'xdg-open'), '#!/bin/sh\n', { mode: 0o755 });
  const before = process.env.PATH;
  process.env.PATH = bin + path.delimiter + before;
  t.after(() => { process.env.PATH = before; fs.rmSync(bin, { recursive: true, force: true }); });
  it.put('工作/周报', '<p>一</p>\n');
  const outside = path.join(path.dirname(it.root), '外面.mjs'), places = ['工作/看.mjs', '.program/x.mjs', '工作/.藏/x.mjs'];
  for (const file of [outside, ...places.map((name) => it.file(name))]) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, script); }
  fs.symlinkSync(outside, it.file('工作/连着.mjs'));
  it.run(['start']);
  assert.ok(await until(() => it.page('who').catch(() => null)));
  const says = async (what, address) => (await it.page(what, '工作/周报', address)).says;
  for (const address of ['../外面.mjs', '工作/../../外面.mjs', String(pathToFileURL(outside)), '工作/连着.mjs', ...places.slice(1)]) assert.match(await says('run', address), /is selected in its folder$/, address);
  // One whose path only stands in the words.
  assert.equal(await says('show', String(pathToFileURL(it.file('工作/看.mjs')))), '看.mjs is selected in its folder');
  assert.equal(fs.existsSync(ran), false);
  assert.equal(await says('run', '工作/看.mjs'), '看.mjs is done');
  assert.equal(fs.readFileSync(ran, 'utf8'), 'x');
});

for (const [how, other] of Object.entries({ 'one that answers': http.createServer((request, reply) => reply.end('{}')), 'one that hangs up at once': net.createServer((socket) => socket.destroy()) })) test(`whoever else has the port keeps it, and the bars say the other one: ${how}`, async (t) => {
  const it = library(t);
  it.put('一', '<p>一</p>');
  it.run([]);
  await new Promise((done) => other.listen(it.port, '127.0.0.1', done));
  const server = spawn(process.execPath, [it.file('.program/packup.mjs'), 'serve']);
  t.after(() => { server.kill(); other.close(); });
  let port = it.port;
  for (let i = 0; i < 400 && port === it.port; i++) { await new Promise((done) => setTimeout(done, 30)); port = JSON.parse(fs.readFileSync(it.file('.program/server.json'), 'utf8')).port; }
  assert.notEqual(port, it.port);
  for (let i = 0; i < 50 && !fs.readFileSync(it.file('.nav.js'), 'utf8').includes(`})(${port}, `); i++) await new Promise((done) => setTimeout(done, 30));
  assert.ok(fs.readFileSync(it.file('.nav.js'), 'utf8').includes(`})(${port}, `));
});

test('whoever has checked finds the program running, only once, and nothing is left when it ends', async (t) => {
  const it = library(t), runs = () => it.page('who').catch(() => null), gone = () => programs(it) === 0;
  it.put('一', '<p>一</p>');
  it.begun = true;
  // Two agents at the same time.
  await Promise.all([1, 2].map(() => promisify(execFile)(process.execPath, [it.file('.program/packup.mjs')])));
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

test('where it is taken off while it starts, nothing of it comes back', async (t) => {
  const it = library(t), program = it.file('.program');
  it.put('一', '<p>一</p>');
  // Somebody else listens at its port, so it looks for another one, and has it written down.
  const other = http.createServer(async (request, reply) => { await fs.promises.rm(program, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); reply.writeHead(403).end('{}'); });
  await new Promise((done) => other.listen(0, '127.0.0.1', done));
  t.after(() => other.close());
  fs.writeFileSync(it.file('.program/server.json'), JSON.stringify({ port: other.address().port, key: 'k', language: 'en' }));
  const started = spawn(process.execPath, [it.file('.program/packup.mjs'), 'serve'], { stdio: 'ignore' });
  t.after(() => started.kill());
  assert.ok(await until(() => started.exitCode !== null));
  assert.deepEqual(fs.readdirSync(it.root), ['一.html']);
});

test('in the sandbox of an agent it checks, starts nothing and changes nothing', async (t) => {
  const it = library(t), settings = () => fs.readFileSync(it.file('.program/server.json'), 'utf8'), before = settings();
  it.put('一', '<p>一</p>');
  const sealed = `import { Server } from 'node:net'; const no = () => Object.assign(Error('no'), { code: 'EPERM' });
    globalThis.fetch = async () => { throw Object.assign(Error('no'), { cause: no() }); };
    if (LISTEN) Server.prototype.listen = function () { setImmediate(() => this.emit('error', no())); return this; };`;
  const run = (listen, ...what) => execFileSync(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(sealed.replace('LISTEN', listen)), it.file('.program/packup.mjs'), ...what], { encoding: 'utf8', timeout: 20_000 });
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
  const start = (PATH) => execFileSync(process.execPath, ['--import', app, it.file('.program/packup.mjs'), 'start'], { env: { ...process.env, PATH }, encoding: 'utf8' });
  start(bin + path.delimiter + process.env.PATH);
  for (let i = 0; i < 100 && !(fs.existsSync(ran) && fs.readFileSync(ran, 'utf8')); i++) await new Promise((done) => setTimeout(done, 30));
  assert.equal(fs.readFileSync(ran, 'utf8'), 'serve\n');
  assert.equal(start('/nowhere'), '', 'without Node it stays quiet');
});
