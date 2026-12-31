// The DSH bridge, exercised against the real program in a temporary folder.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { apply } from '../dsh/index.js';
import { NAME } from './running.mjs';

process.env.PACKUP_LANG = 'en';
const from = new URL('../src/', import.meta.url);
let ports = 24200 + process.pid % 4000;

function library(t) {
  const root = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'packup dsh ')), NAME);
  fs.cpSync(from, path.join(root, '.program'), { recursive: true });
  const port = ports++;
  fs.writeFileSync(path.join(root, '.program/server.json'), JSON.stringify({ port, key: 'k', language: 'en' }));
  const file = (name) => path.join(root, name);
  const it = {
    root, file, port,
    put(name, says) { fs.mkdirSync(path.dirname(file(name)), { recursive: true }); fs.writeFileSync(file(name + '.html'), says); },
    /** Installing it does this too. The first check of all begins the history, for which a slow computer may need longer than DSH waits. */
    begin() { execFileSync(process.execPath, [file('.program/packup.mjs')]); },
    async cleanup() {
      for (let i = 0; i < 40; i++) {
        if (await fetch(`http://127.0.0.1:${port}/page?key=k&do=quit`, { method: 'POST' }).then((r) => r.ok).catch(() => false)) return;
        await new Promise((done) => setTimeout(done, 50));
      }
    },
  };
  t.after(async () => { await it.cleanup(); fs.rmSync(path.dirname(root), { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); });
  return it;
}

function fakeContext() {
  const handlers = new Map(), agents = [];
  return {
    agents: { list: () => agents, get: (id) => agents.find((one) => one.id === id) },
    add(agent) { agents.push(agent); return agent; },
    on(event, handler) { const list = handlers.get(event) ?? []; list.push(handler); handlers.set(event, list); return () => {}; },
    async emit(event, ...args) { let last; for (const handler of handlers.get(event) ?? []) last = await handler(...args); return last; },
  };
}

function fakeAgent(ctx, id) {
  const inbox = [];
  const agent = { id, ctx, session: { id, header: { cwd: 'C:\\work' } }, inject(message) { inbox.push(message); } };
  ctx.add(agent);
  return { agent, inbox };
}

test('injects the folder list, feeds back page errors, and restores context after compaction', async (t) => {
  const it = library(t), ctx = fakeContext();
  it.put('论文/旧的', '<p>old words</p>\n');
  it.begin();
  apply(ctx, { root: it.root });
  const { agent, inbox } = fakeAgent(ctx, 'dsh-session-a');

  await ctx.emit('agent/created', { agent, source: 'startup' });
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].role, 'user');
  assert.equal(inbox[0].source.kind, 'packup');
  assert.equal(inbox[0].source.form, 'catalog');
  assert.match(inbox[0].content[0].text, /The user's pages are in .*Their folders now:\n论文/);

  it.put('论文/新的', '<div>');
  const original = { kind: 'accept', content: [{ type: 'text', text: 'tool output' }] };
  const next = async () => original;
  const said = await ctx.emit('tools/post-execute', { name: 'write', arguments: { path: it.file('论文/新的.html') }, agent }, { isError: false, value: null, content: [] }, next);
  assert.equal(said.kind, 'accept');
  assert.deepEqual(said.content, original.content);
  assert.equal(said.additionalContexts.length, 1);
  assert.equal(said.additionalContexts[0].source.form, 'notice');
  assert.match(said.additionalContexts[0].content[0].text, /论文\/新的\.html:1\s+<div> is never closed/);

  it.put('论文/另一篇', '<span>');
  const relative = await ctx.emit('tools/post-execute', { name: 'write', arguments: { path: '另一篇.html' }, host: { cwd: it.file('论文') }, agent }, original, next);
  assert.match(relative.additionalContexts[0].content[0].text, /另一篇\.html:1/, 'written from within the folder');
  it.put('论文/另一篇', '<p>fine</p>');

  const elsewhere = await ctx.emit('tools/post-execute', { name: 'read', arguments: { path: 'C:\\work\\other.txt' }, agent }, original, next);
  assert.equal(elsewhere, original, 'a tool that does not name the folder is left untouched');

  it.put('论文/新的', '<p>fixed</p>\n');
  const clean = await ctx.emit('tools/post-execute', { name: 'write', arguments: { path: it.file('论文/新的.html') }, agent }, original, next);
  assert.equal(clean, original, 'pages without a fault add no context');

  await ctx.emit('session/event', agent.session, { type: 'compaction/end', data: { compactionId: 'c1', turn: null } });
  assert.equal(inbox.length, 2);
  assert.equal(inbox[1].source.form, 'notice');
  assert.match(inbox[1].content[0].text, /This conversation was just compacted/);
  assert.match(inbox[1].content[0].text, /Their folders now:\n论文/);
});

test('brings already-live sessions in when the plugin is enabled mid-session', async (t) => {
  const it = library(t), ctx = fakeContext();
  it.put('读书/书单', '<p>book list</p>\n');
  it.begin();
  const { agent, inbox } = fakeAgent(ctx, 'dsh-session-live');
  apply(ctx, { root: it.root });
  // As long as the plugin waits for the program.
  for (const end = Date.now() + 10_000; !inbox.length && Date.now() < end;) await new Promise((done) => setTimeout(done, 20));
  assert.equal(inbox.length, 1);
  assert.match(inbox[0].content[0].text, /Their folders now:\n读书/);
});

test('says nothing, and breaks nothing, where it is not installed', async () => {
  const ctx = fakeContext(), { agent, inbox } = fakeAgent(ctx, 'dsh-session-none'), original = { kind: 'accept' };
  apply(ctx, { root: path.join(os.tmpdir(), 'nowhere', 'packup') });
  await ctx.emit('agent/created', { agent, source: 'startup' });
  assert.equal(await ctx.emit('tools/post-execute', { name: 'write', arguments: { path: 'packup/x.html' }, agent }, original, async () => original), original);
  assert.equal(inbox.length, 0);
});

/** A home of its own, in which DSH is and [others]; what the plugin asks for its home is told this one. */
function newHome(t, ...others) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), '李四 '))), file = (name) => path.join(home, name), was = { ...process.env };
  for (const it of ['.dsh', ...others]) fs.mkdirSync(file(it), { recursive: true });
  Object.assign(process.env, { HOME: home, USERPROFILE: home });
  t.after(async () => {
    Object.assign(process.env, was);
    for (const it of ['packup', 'html-notebook', NAME]) if (fs.existsSync(file(it + '/.program/packup.mjs'))) execFileSync(process.execPath, [file(it + '/.program/packup.mjs'), 'stop']);
    await fs.promises.rm(home, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  });
  const read = (name) => fs.readFileSync(file(name), 'utf8'), put = (name, says) => { fs.mkdirSync(path.dirname(file(name)), { recursive: true }); fs.writeFileSync(file(name), says); };
  /** DSH is started, and a conversation in it; what that one is told. */
  const start = async () => { const ctx = fakeContext(); apply(ctx); const { agent, inbox } = fakeAgent(ctx, 'dsh-session-new'); await ctx.emit('agent/created', { agent, source: 'startup' }); return inbox.map((it) => it.content[0].text); };
  return { file, read, put, start };
}

test('added on its own, it puts Packup here for DSH alone, keeps it up to date, and does not bring it back', async (t) => {
  const it = newHome(t, '.claude'), skill = 'skills/packup/SKILL.md', version = 'packup/.program/version', bar = 'packup/.program/nav.js';
  it.put('.claude/settings.json', '{}');
  assert.deepEqual(await it.start(), [], 'without pages there are no folders to name');
  assert.match(it.read('.dsh/' + skill), /^---\r?\nname: packup/);
  assert.equal(it.read(version), JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  assert.ok(fs.existsSync(it.file('packup/Welcome.html')));
  assert.ok(!fs.existsSync(it.file('.claude/skills')) && it.read('.claude/settings.json') === '{}', 'another agent is not touched');

  it.put('packup/读书/书单.html', '<p>book list</p>\n');
  it.put(bar, 'mine');
  assert.match((await it.start()).join(), /Their folders now:\n读书$/);
  assert.equal(it.read(bar), 'mine', 'this version is here already');
  // An older one, which another agent has as well.
  it.put(version, '0.4.9');
  it.put('.claude/' + skill, 'older');
  assert.match((await it.start()).join(), /Their folders now:\n读书$/);
  assert.notEqual(it.read(bar), 'mine');
  assert.equal(it.read('.claude/' + skill), it.read('.dsh/' + skill));
  assert.equal(it.read('.claude/settings.json'), '{}');
  // A newer one, from elsewhere.
  it.put(version, '0.100.0');
  it.put(bar, 'mine');
  await it.start();
  assert.equal(it.read(bar), 'mine');

  execFileSync(process.execPath, [fileURLToPath(new URL('../bin/packup.mjs', import.meta.url)), 'uninstall']);
  assert.deepEqual(await it.start(), []);
  assert.ok(!fs.existsSync(it.file('packup/.program')) && it.read('packup/读书/书单.html'));
});

test('what was HTML Notebook becomes Packup where it is, and the person is told so once', async (t) => {
  const it = newHome(t);
  it.put('html-notebook/.program/notebook.mjs', '');
  it.put('html-notebook/.program/server.json', JSON.stringify({ port: ports++, key: 'k', language: 'en' }));
  it.put('html-notebook/读书/书单.html', '<p>book list</p>\n');
  const [said, folders, ...more] = await it.start();
  assert.match(said, /^HTML Notebook is called Packup now\. .*\nPlease tell the user\.$/);
  assert.match(folders, /^The user's pages are in ~\/html-notebook\/, .* Their folders now:\n读书$/);
  assert.deepEqual(more, []);
  assert.deepEqual(await it.start(), [folders]);
  assert.ok(!fs.existsSync(it.file('packup')));
  // Whoever had taken that off already, and kept the pages, does not get it back.
  fs.rmSync(it.file('html-notebook/.program'), { recursive: true });
  fs.unlinkSync(it.file('.packup'));
  assert.deepEqual(await it.start(), []);
  assert.ok(!fs.existsSync(it.file('html-notebook/.program')));
});

test('it goes where the pages are to lie, and says so when that cannot be', async (t) => {
  const it = newHome(t), mine = it.file(NAME);
  it.put('.packup', mine + '\n');
  it.put(NAME + '/.program/server.json', JSON.stringify({ port: ports++, key: 'k', language: 'en' }));
  assert.deepEqual(await it.start(), []);
  assert.ok(fs.existsSync(it.file(NAME + '/Welcome.html')) && !fs.existsSync(it.file('packup')));
  it.put('.packup', it.file('work'));
  it.put('work/mine.txt', '');
  assert.match((await it.start()).join(), /^Packup [\d.]+ could not be installed: There are other things in .*work\. Name a folder [^\n]*\nPlease tell the user\./);
  assert.deepEqual(fs.readdirSync(it.file('work')), ['mine.txt']);
});

test('where something it needs is missing, each conversation is told, and it is tried again', async (t) => {
  const it = newHome(t), was = process.env.PATH, bin = it.file('bin');
  fs.mkdirSync(bin);
  process.env.PATH = bin;
  try {
    const [said, ...more] = await it.start();
    assert.match(said, /^Packup [\d.]+ could not be installed: Node\.js 20 or newer is needed, https:\/\/nodejs\.org\nPlease tell the user\./);
    assert.equal(more.length, 0);
    if (process.platform !== 'win32') {
      fs.symlinkSync(process.execPath, path.join(bin, 'node'));
      assert.match((await it.start()).join(), /^Packup [\d.]+ could not be installed: git is needed/);
    }
    assert.ok(!fs.existsSync(it.file('packup')), 'nothing is left behind');
  } finally { process.env.PATH = was; }
  assert.deepEqual(await it.start(), []);
  assert.ok(fs.existsSync(it.file('packup/Welcome.html')));
});

test('is taken by every DSH from the oldest it works in, later ones too', () => {
  assert.match(JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).engines.dsh, /^>=\d+\.\d+\.\d+(-[\w.]+)?$/);
});

for (const [dsh, named] of [['0.3', (file) => file], ['0.4', (file) => file.path]]) test(`its own pages are shown from the program, and by DSH ${dsh} itself where there is none`, async (t) => {
  const it = library(t), places = [], given = [], tabs = [], closed = [];
  // In a project called as the folder of all pages is.
  it.put(NAME + '/书单', '<p>book list</p>\n');
  execFileSync(process.execPath, [it.file('.program/packup.mjs'), 'start']);
  for (let i = 0; i < 100 && !await fetch(`http://127.0.0.1:${it.port}/edit.js`).catch(() => null); i++) await new Promise((done) => setTimeout(done, 30));

  let made;
  const react = { createElement: (name, has) => ({ name, ...has }), useState: () => [places.at(-1), (src) => places.push(src)], useEffect: (run) => run() };
  vm.runInNewContext(fs.readFileSync(new URL('../dsh/client.js', import.meta.url), 'utf8'), { window: { __ModuleLoader__: { load: ({ factory }) => { made = factory(() => react); } } }, fetch, AbortController, TextDecoder });
  let Page;
  made.apply({
    effect: (run) => run(), sidebarRightTabs: { register: (type) => tabs.push(type), candidates: () => [...tabs, { id: 'more/html', kind: 'html' }, { id: 'text', kind: 'text' }] }, slots: { inject: (name, run) => run(), register: (at, body) => { Page = body; } },
    sidebarRight: { openResourceIn: (...how) => given.push(how) },
    remote: { workspaceFiles: { readBytes: async (session, file, { baseFile }) => { try { return { ok: true, value: { data: fs.readFileSync(path.join(path.dirname(baseFile), named(file))) } }; } catch { return { ok: false }; } } } },
  });
  const address = (file) => 'dsh-resource://file/session/s1/' + file.replaceAll('\\', '/').split('/').map(encodeURIComponent).join('/');
  const show = (file) => Page({ useTabInfo: () => ({ tab: { id: 't1', contentId: address(file), navigation: { params: { line: 3 } }, actions: { close: () => closed.push(file) } } }) });
  const until = async (test) => { for (let i = 0; i < 200 && !test(); i++) await new Promise((done) => setTimeout(done, 20)); };
  assert.equal(tabs[0].title(address(it.file(NAME + '/书单.html'))), '书单');
  show(it.file(NAME + '/书单.html'));
  await until(() => places.length);
  const reply = await fetch(show(it.file(NAME + '/书单.html')).src);
  assert.match(await reply.text(), /book list/);
  // A browser asks this before it lets DSH see that there is an answer.
  assert.equal(reply.headers.get('access-control-allow-origin'), '*');
  assert.equal(given.length, 0);
  // One that lies anywhere, and one of which the program does not run while that of other pages listens there.
  const others = ['/elsewhere/a.html', path.join(path.dirname(it.root), 'other', NAME, 'a.html')];
  fs.mkdirSync(path.dirname(others[1]), { recursive: true });
  fs.writeFileSync(path.join(path.dirname(others[1]), '.nav.js'), `})(${it.port}, 'other', '');\n`);
  for (const file of others) { show(file); await until(() => given.some(([, at]) => at === address(file))); }
  assert.equal(JSON.stringify(given), JSON.stringify(others.map((file) => ['s1', address(file), { kind: 'html', params: { line: 3 }, replaceTab: 't1' }])));
  assert.deepEqual(closed, others, 'where it is open already');
});
