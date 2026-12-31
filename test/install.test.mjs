// Putting it on a computer and taking it off again, in a home made up for it.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { check } from '../src/check.mjs';

const cli = fileURLToPath(new URL('../bin/packup.mjs', import.meta.url));
function home(t, ...folders) {
  // Named as a person may be, and with a space: on Windows, some versions of Node lose their way in such a path.
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), '张三 ')));
  const env = { ...process.env, HOME: root, USERPROFILE: root, PACKUP_LANG: 'en' }, file = (name) => path.join(root, name);
  const run = (...what) => execFileSync(process.execPath, [cli, ...what], { env, encoding: 'utf8' });
  for (const it of folders) fs.mkdirSync(file(it), { recursive: true });
  // One of its own, so that one on this computer is not disturbed.
  fs.mkdirSync(file('packup/.program'), { recursive: true });
  fs.writeFileSync(file('packup/.program/server.json'), JSON.stringify({ port: 28400 + process.pid % 4000 + homes++, key: 'k' }));
  t.after(async () => {
    spawnSync(process.execPath, [cli, 'uninstall'], { env });
    await fs.promises.rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  });
  return { file, run, env, json: (name) => JSON.parse(fs.readFileSync(file(name), 'utf8')) };
}
let homes = 0;

test('settings that were there stay, twice installed is once, and all of it goes again', (t) => {
  const it = home(t, '.claude', '.codex', '.gemini/config');
  const mine = { model: 'x', hooks: { PostToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: 'mine' }] }] } }, other = { other: { PostToolUse: [] } };
  fs.writeFileSync(it.file('.claude/settings.json'), JSON.stringify(mine));
  fs.writeFileSync(it.file('.gemini/config/hooks.json'), JSON.stringify(other));
  assert.match(it.run('install'), /Claude Code: ready\n.*Codex: ready, once you open Codex[^]*Antigravity: ready\n[^]*Welcome\.html/);
  const claude = it.json('.claude/settings.json');
  assert.equal(claude.model, 'x');
  assert.equal(claude.hooks.PostToolUse[0].hooks[0].command, 'mine');
  assert.deepEqual(JSON.parse(fs.readFileSync(it.file('.claude/settings.json.before-packup'), 'utf8')), mine);
  for (const skill of ['.claude/skills', '.agents/skills', '.gemini/config/skills']) assert.match(fs.readFileSync(it.file(skill + '/packup/SKILL.md'), 'utf8'), /^---\r?\nname: packup/);
  it.run('install');
  assert.deepEqual(it.json('.claude/settings.json'), claude);

  // Run as the agent runs it: by a shell, from its settings.
  const says = (command, event) => spawnSync(command, { shell: true, env: it.env, encoding: 'utf8', input: JSON.stringify({ hook_event_name: event, session_id: 'a', tool_input: 'packup' }) });
  fs.writeFileSync(it.file('packup/Bad.html'), '<div>');
  const said = says(claude.hooks.PostToolUse[1].hooks[0].command, 'PostToolUse');
  assert.match(JSON.parse(said.stdout).hookSpecificOutput.additionalContext, /Bad\.html:1 {2}<div> is never closed/, said.stderr);
  assert.match(it.run('check'), /Bad\.html/);

  assert.match(it.run('uninstall'), /Your pages are still in/);
  assert.equal(fs.readFileSync(it.file('.claude/settings.json'), 'utf8'), JSON.stringify(mine));
  assert.deepEqual(fs.existsSync(it.file('.codex/hooks.json')), false);
  assert.equal(fs.readFileSync(it.file('.gemini/config/hooks.json'), 'utf8'), JSON.stringify(other));
  assert.ok(!fs.existsSync(it.file('.claude/skills/packup')) && !fs.existsSync(it.file('packup/.program')));
  assert.ok(fs.existsSync(it.file('packup/Welcome.html')));
});

test('settings that cannot be read are left alone, and an agent that is not here gets nothing', (t) => {
  // The second is Chinese in the encoding of an older Windows.
  const it = home(t, '.claude', '.gemini', '.vscode'), mine = { '.claude/settings.json': Buffer.from('{ // mine\n}'), '.gemini/settings.json': Buffer.from('7b22d6d0223a317d', 'hex') };
  for (const [name, says] of Object.entries(mine)) fs.writeFileSync(it.file(name), says);
  assert.match(it.run('install'), /Claude Code: skill only\. .*not plain JSON[^]*VS Code, GitHub Copilot: skill only\. There is no ~\/\.copilot[^]*Gemini CLI: skill only\. .*not plain JSON/);
  for (const [name, says] of Object.entries(mine)) assert.deepEqual(fs.readFileSync(it.file(name)), says);
  assert.ok(!fs.existsSync(it.file('.codex')) && !fs.existsSync(it.file('.copilot')));
  assert.doesNotMatch(it.run('uninstall'), /Claude Code|Gemini/);
  // With hooks in them that cannot be taken out, the person is told.
  fs.writeFileSync(it.file('.claude/settings.json'), '{}');
  it.run('install');
  fs.appendFileSync(it.file('.claude/settings.json'), '// mine');
  assert.match(it.run('uninstall'), /Claude Code: .*not plain JSON.*yourself\n/);
});

test('all of it is in the language it was installed in, until another is asked for', (t) => {
  const it = home(t, '.claude'), chinese = /[\u4e00-\u9fff]/, skill = () => fs.readFileSync(it.file('.claude/skills/packup/SKILL.md'), 'utf8'), bar = () => fs.readFileSync(it.file('packup/.nav.js'), 'utf8');
  delete it.env.PACKUP_LANG;
  assert.match(it.run('install', 'zh'), /你的网页：[^]*欢迎|你的网页：[^]*%E6%AC%A2/);
  assert.match(skill(), chinese);
  assert.match(bar(), /"zh":true/);
  assert.match(it.run('check'), /没有问题/);
  assert.match(it.run('install'), /你的网页/, 'an update keeps it');
  assert.doesNotMatch(it.run('install', 'en'), /网页/);
  assert.doesNotMatch(skill(), chinese);
  assert.match(bar(), /"zh":false/);
  assert.match(it.run('check'), /No problems/);
  assert.equal(it.json('packup/.program/server.json').key, 'k');
  assert.throws(() => it.run('install', 'fr'));
});

test('the first page says how to begin, in the language of the others, and is as right as any other', { skip: process.platform === 'win32' && 'what is opened there would be opened' }, (t) => {
  const it = home(t), bin = it.file('bin');
  // A desktop that only keeps what it was asked to open: nothing, for this home is not that of the person.
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'xdg-open'), `#!/bin/sh\necho "$1" > '${bin}/opened'\n`, { mode: 0o755 });
  it.env.PATH = bin + path.delimiter + it.env.PATH;
  delete it.env.PACKUP_LANG;
  for (const [language, name, says] of [['zh', '欢迎', /<h1>Packup[^]*整理[^]*目录栏/], ['en', 'Welcome', /<h1>Packup[^]*Bring in[^]*The bar at the top/]]) {
    fs.rmSync(it.file('packup/欢迎.html'), { force: true });
    assert.ok(it.run('install', language).trim().endsWith(`/${encodeURIComponent(name)}.html`));
    const text = fs.readFileSync(it.file(`packup/${name}.html`), 'utf8');
    assert.match(text, says);
    assert.doesNotMatch(text, /\[\[|\]\]/, 'one language, not both');
    assert.match(it.run('check'), language === 'zh' ? /没有问题/ : /No problems/);
  }
  assert.ok(!fs.existsSync(path.join(bin, 'opened')));
});

test('the welcome page can be written in at once', (t) => {
  const it = home(t);
  fs.unlinkSync(it.file('packup/.program/server.json'));
  // Only the check, which writes the bar, and nothing in the background: the port of a first time may be in use here by the one of this computer.
  fs.writeFileSync(it.file('packup/Welcome.html'), '<p>x</p>');
  check(it.file('packup'));
  const { port, key } = it.json('packup/.program/server.json');
  assert.ok(port && key && fs.readFileSync(it.file('packup/.nav.js'), 'utf8').includes(`})(${port}, '${key}', `));
});

test('pages that are there already get no welcome', (t) => {
  const it = home(t);
  fs.writeFileSync(it.file('packup/Mine.html'), '<p>mine</p>');
  assert.match(it.run('install'), /No agent was found here/);
  assert.ok(!fs.existsSync(it.file('packup/Welcome.html')));
});

test('DSH gets the skill; DSH itself owns its automatic plugin', (t) => {
  const it = home(t, '.dsh');
  const said = it.run('install');
  assert.match(said, /DSH: ready, once you add mindtravel-packup as a plugin/);
  assert.doesNotMatch(said, /No agent was found/);
  assert.match(fs.readFileSync(it.file('.dsh/skills/packup/SKILL.md'), 'utf8'), /^---\r?\nname: packup/);
  assert.ok(!fs.existsSync(it.file('.dsh/profiles')), 'the installer must not invent a DSH profile');
  it.run('uninstall');
  assert.ok(!fs.existsSync(it.file('.dsh/skills/packup')));
});

const SKILL = '/packup/SKILL.md', SHARED = '.agents/skills', DEVIN = process.platform === 'win32' ? 'AppData/Roaming/devin' : '.config/devin';
/** Every other agent with hooks: the folder that shows it is here, where its skill goes, and its hooks: their file, what they are called and how it is spoken to. */
const OTHERS = {
  Cursor: ['.cursor', SHARED, { file: '.cursor/hooks.json', start: 'sessionStart', after: 'postToolUse', more: { cursor_version: '9' }, says: (it) => it.additional_context }],
  'VS Code, GitHub Copilot': ['.copilot', SHARED, { file: '.copilot/hooks/packup.json', says: (it) => it.additionalContext }],
  'Windsurf (Devin Desktop)': [DEVIN, SHARED, { file: DEVIN + '/config.json' }],
  'Gemini CLI': ['.gemini', SHARED, { file: '.gemini/settings.json', after: 'AfterTool' }],
  Trae: ['.trae', '.trae/skills', { file: '.trae/hooks.json' }],
  'Trae CN': ['.trae-cn', '.trae-cn/skills', { file: '.trae-cn/hooks.json' }],
  CodeBuddy: ['.codebuddy', '.codebuddy/skills', { file: '.codebuddy/settings.json' }],
};
/** Every agent without hooks: the folder that shows it is here, and where its skill goes. */
const PLAIN = {
  Qoder: ['.qoder', '.qoder/skills'], 'Qoder CN': ['.qoder-cn', '.qoder-cn/skills'], QoderWork: ['.qoderwork', '.qoderwork/skills'],
  Kiro: ['.kiro', '.kiro/skills'], Cline: ['.cline', '.cline/skills'], OpenCode: ['.config/opencode', SHARED], Zed: ['.config/zed', SHARED], 'JetBrains Junie': ['.junie', SHARED],
  Kimi: ['.kimi-code', SHARED], 'Roo Code': ['.roo', SHARED], 'Qwen Code': ['.qwen', SHARED], 'Kilo Code': ['.kilo', SHARED], Droid: ['.factory', SHARED], OpenClaw: ['.openclaw', SHARED],
};
/** Every file of the agents, with what it says. */
const files = (it) => Object.fromEntries(fs.readdirSync(it.file('.'), { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => path.join(one.parentPath, one.name))
  .filter((one) => !one.startsWith(it.file('packup'))).map((one) => [path.relative(it.file('.'), one).replaceAll('\\', '/'), fs.readFileSync(one, 'utf8')]).sort());

for (const [name, [folder, skills, hooks]] of Object.entries(OTHERS)) test(name + ' gets what it reads, once, and nothing of it stays', (t) => {
  const it = home(t, folder), event = (all, one) => all.hooks[one];
  // What the person had: in a file of its own nothing can be, everywhere else a setting and a hook, written in a way of their own.
  const shared = !hooks.file.includes('packup'), { start = 'SessionStart', after = 'PostToolUse' } = hooks, flat = start !== 'SessionStart';
  const theirs = flat ? { command: 'theirs' } : { matcher: 'x', hooks: [{ type: 'command', command: 'theirs' }] };
  if (shared) fs.writeFileSync(it.file(hooks.file), '\uFEFF' + JSON.stringify({ version: 1, theirs: true, hooks: { [after]: [theirs] } }, null, '\t').replaceAll('\n', '\r\n'));
  fs.writeFileSync(it.file(folder + '/theirs.txt'), 'theirs');
  const before = files(it);
  assert.ok(it.run('install').includes(`  ${name}: ready`));
  const once = files(it);
  assert.deepEqual(Object.keys(once).sort(), [...new Set([...Object.keys(before), skills + SKILL, hooks.file, ...shared ? [hooks.file + '.before-packup'] : []])].sort(), 'only these files');
  assert.match(once[skills + SKILL], /^---\r?\nname: packup/);
  it.run('install');
  assert.deepEqual(files(it), once);
  const all = it.json(hooks.file), last = (one) => { const group = event(all, one).at(-1); return group.hooks?.[0] ?? group; };
  if (shared) assert.deepEqual(event(all, after)[0], theirs);
  assert.equal(event(all, start).length, 1);
  // As it runs them: by a shell, with the mark of PowerShell in front.
  const says = (one, more) => { const said = spawnSync(last(one).command, { shell: true, env: it.env, encoding: 'utf8', input: '\uFEFF' + JSON.stringify({ hook_event_name: one, session_id: 's', ...hooks.more, ...more }) }).stdout; assert.match(said, /^[\x20-\x7e]*$/); return JSON.parse(said); };
  const heard = hooks.says ?? ((it) => it.hookSpecificOutput.additionalContext);
  fs.mkdirSync(it.file('packup/旅行'));
  fs.writeFileSync(it.file('packup/旅行/Good.html'), '<p>x</p>');
  const began = says(start);
  assert.match(heard(began), /旅行/);
  assert.equal(began.hookSpecificOutput.hookEventName, start);
  fs.writeFileSync(it.file('packup/旅行/Bad.html'), '<div>');
  assert.match(heard(says(after, { tool_input: { file_path: '~/packup/旅行/Bad.html' } })), /Bad\.html:1 {2}<div> is never closed/);
  assert.match(it.run('install', 'zh'), /好了/);
  assert.match(fs.readFileSync(it.file(skills + SKILL), 'utf8'), /[\u4e00-\u9fff]/);
  it.run('uninstall');
  assert.deepEqual(files(it), before);
});

test('the others get the skill where each of them reads it, and nothing of it stays', (t) => {
  const those = Object.values(PLAIN), it = home(t, ...those.map(([folder]) => folder));
  for (const [folder] of those) fs.writeFileSync(it.file(folder + '/theirs.txt'), 'theirs');
  const before = files(it), said = it.run('install');
  for (const name of Object.keys(PLAIN)) assert.ok(said.includes(`  ${name}: ready\n`), said);
  assert.deepEqual(Object.keys(files(it)).sort(), [...new Set([...Object.keys(before), ...those.map(([, skills]) => skills + SKILL)])].sort(), 'only these files');
  it.run('uninstall');
  assert.deepEqual(files(it), before);
});

test('hooks in a form that came later are left alone, and the skill is there all the same', (t) => {
  const it = home(t, '.cursor', '.trae', '.codebuddy', '.codex', '.gemini'), later = { '.cursor/hooks.json': { version: 2, hooks: { sessionStart: [{ command: 'theirs' }] } }, '.trae/hooks.json': { version: 9, hooks: [] }, '.codebuddy/settings.json': { hooks: { SessionStart: { run: 'theirs' } } }, '.codex/hooks.json': [], '.gemini/settings.json': { hooks: 'theirs' } };
  for (const [name, says] of Object.entries(later)) fs.writeFileSync(it.file(name), JSON.stringify(says));
  const said = it.run('install');
  for (const name of ['Cursor', 'Trae', 'CodeBuddy', 'Codex', 'Gemini CLI']) assert.ok(said.includes(`  ${name}: skill only. `), said);
  for (const skills of [SHARED, '.trae/skills', '.codebuddy/skills']) assert.ok(fs.existsSync(it.file(skills + SKILL)));
  it.run('uninstall');
  for (const [name, says] of Object.entries(later)) assert.equal(fs.readFileSync(it.file(name), 'utf8'), JSON.stringify(says));
  assert.ok(!fs.existsSync(it.file(SHARED + '/packup')));
});

test('one that cannot be written to does not stop the others, and Codex is moved to the shared folder', (t) => {
  const it = home(t, '.trae', '.codex/skills/packup', '.codex/skills/theirs', '.qoder');
  fs.writeFileSync(it.file('.trae/skills'), 'a file');
  fs.writeFileSync(it.file('.codex/skills' + SKILL), 'old');
  assert.match(it.run('install'), /Codex: ready[^]*Trae: not installed\. [^]*Qoder: ready/);
  assert.deepEqual(fs.readdirSync(it.file('.codex/skills')), ['theirs']);
  assert.ok(fs.existsSync(it.file(SHARED + SKILL)));
  assert.match(it.run('uninstall'), /Your pages are still in/);
});

for (const to of ['.agents', '.claude']) test(`the skill stays where a link makes the folder of Codex that of ${to}`, (t) => {
  const it = home(t, '.claude', '.codex', to + '/skills');
  fs.symlinkSync(it.file(to + '/skills'), it.file('.codex/skills'), 'junction');
  it.run('install');
  for (const skills of ['.claude/skills', '.codex/skills', SHARED]) assert.ok(fs.existsSync(it.file(skills + SKILL)), skills);
});

test('settings behind a link stay there, and are read by nobody who could not before', { skip: process.platform === 'win32' && 'a link to a file takes rights there' }, (t) => {
  const it = home(t, '.claude', 'mine'), file = it.file('mine/claude.json'), link = it.file('.claude/settings.json'), says = '{"env":{"KEY":"x"}}';
  fs.writeFileSync(file, says, { mode: 0o600 });
  fs.symlinkSync(file, link);
  const kept = () => fs.lstatSync(link).isSymbolicLink() && (fs.statSync(file).mode & 0o777) === 0o600;
  it.run('install');
  assert.ok(kept() && fs.readFileSync(file, 'utf8').includes('packup.mjs'));
  it.run('uninstall');
  assert.ok(kept());
  assert.equal(fs.readFileSync(file, 'utf8'), says);
});

test('the hooks go on when the Node that put them there is gone', { skip: process.platform === 'win32' && 'Node is found by its name there' }, (t) => {
  const it = home(t, '.claude', 'old');
  fs.copyFileSync(process.execPath, it.file('old/node'));
  execFileSync(it.file('old/node'), [cli, 'install'], { env: it.env });
  fs.rmSync(it.file('old'), { recursive: true });
  fs.writeFileSync(it.file('packup/Bad.html'), '<div>');
  const { command } = it.json('.claude/settings.json').hooks.PostToolUse[0].hooks[0], said = spawnSync(command, { shell: true, env: it.env, encoding: 'utf8', input: '{"hook_event_name":"PostToolUse","tool_input":"packup"}' });
  assert.match(said.stdout, /Bad\.html/, said.stderr);
});

test('Cursor, which may run the hooks of Claude Code too, is told once', (t) => {
  const it = home(t, '.claude', '.cursor', 'packup/Travel');
  fs.writeFileSync(it.file('packup/Travel/Lisbon.html'), '<p>x</p>');
  it.run('install');
  const says = (command) => spawnSync(command, { shell: true, env: it.env, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'sessionStart', cursor_version: '9', session_id: 's' }) }).stdout;
  const claude = it.json('.claude/settings.json').hooks.SessionStart[0].hooks[0].command;
  assert.equal(says(claude), '');
  assert.match(says(it.json('.cursor/hooks.json').hooks.sessionStart[0].command), /additional_context/);
  fs.unlinkSync(it.file('.cursor/hooks.json'));
  assert.match(says(claude), /additional_context/, 'and by those when it has none of its own');
});

// ---- what was called HTML Notebook until 0.7.0 ----

/** Its program, as far as it matters here: it ends for whoever shows the key that lies beside it now, and for nobody else. */
const OLD = `import fs from 'node:fs'; import http from 'node:http';
const config = () => { try { return JSON.parse(fs.readFileSync(new URL('server.json', import.meta.url), 'utf8')); } catch { return {}; } }, { port, key } = config();
if (process.argv[2] === 'stop') await fetch('http://127.0.0.1:' + port + '/' + key).catch(() => {});
else http.createServer((request, reply) => { reply.end(); if (request.url === '/' + config().key) process.exit(); }).listen(port, '127.0.0.1', () => console.log('listens'));`;
/** Has all be in [it] as it is in the home [now], but under the old name, and its program run, which is given. */
async function older(t, now, it) {
  const old = (text) => text.replaceAll('packup.mjs', 'notebook.mjs').replaceAll('packup', 'html-notebook'), program = it.file('html-notebook/.program/');
  for (const [name, says] of Object.entries(files(now))) {
    fs.mkdirSync(path.dirname(it.file(old(name))), { recursive: true });
    fs.writeFileSync(it.file(old(name)), old(moved(says, now, it)));
  }
  fs.renameSync(it.file('packup'), it.file('html-notebook'));
  fs.writeFileSync(program + 'notebook.mjs', OLD);
  fs.writeFileSync(program + 'server.json', JSON.stringify({ ...it.json('html-notebook/.program/server.json'), language: 'zh', login: 'x' }));
  const runs = spawn(process.execPath, [program + 'notebook.mjs'], { stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => runs.kill());
  await once(runs.stdout, 'data');
  return runs;
}
/** What is said in the home [from], as it is said in [to]. */
const moved = (says, from, to) => says.replaceAll(...[from, to].map((it) => it.file('.').replaceAll('\\', '/')));
/** The files of the agents, without the copies of what their settings were. */
const theirs = (it) => Object.fromEntries(Object.entries(files(it)).filter(([name]) => !name.includes('.before-')));

const AGENTS = ['.claude', '.codex', '.gemini/config', '.dsh', ...Object.values(OTHERS).map(([folder]) => folder)];
for (const [how, { midway, ...env }] of Object.entries({ 'by whoever installs it': {}, 'by the plugin of DSH': { PACKUP_FOR: 'DSH' }, 'when it was ended midway before': { midway: true } })) test(`what was HTML Notebook is brought over, ${how}`, { timeout: 60_000 }, async (t) => {
  // One that is here and had nothing of it gets something only from whoever installs it for all.
  const it = home(t, ...AGENTS, '.qoder'), now = home(t, ...AGENTS, ...env.PACKUP_FOR ? [] : ['.qoder']), mine = { theirs: true, hooks: { PostToolUse: [{ hooks: [{ type: 'command', command: 'mine' }] }] } };
  fs.writeFileSync(now.file('.claude/settings.json'), JSON.stringify(mine));
  // One that is here only when it has settings.
  fs.writeFileSync(now.file('.gemini/settings.json'), '{}');
  now.run('install', 'zh');
  const runs = await older(t, now, it), ended = once(runs, 'exit'), { port } = it.json('html-notebook/.program/server.json');
  fs.rmSync(it.file('.qoder/skills'), { recursive: true, force: true });
  const page = (root, box) => `\uFEFF<a href="${decodeURI(pathToFileURL(it.file(root)).href).replaceAll(' ', '%20')}/A%20b/two.html#x">x</a> <a href="A%20b/two.html">x</a> <a href="https://example.com/html-notebook/">~/html-notebook</a> ${box}\n<script src=".nav.js"></script>\n`;
  fs.mkdirSync(it.file('html-notebook/A b'));
  fs.writeFileSync(it.file('html-notebook/A b/two.html'), '<p id="x">x</p>');
  fs.writeFileSync(it.file('html-notebook/one.html'), page('html-notebook', '<input type="checkbox" data-notebook="1" checked>'));
  if (midway) {
    fs.renameSync(it.file('html-notebook'), it.file('packup'));
    fs.mkdirSync(it.file('html-notebook/.program'), { recursive: true });
    fs.copyFileSync(it.file('packup/.program/server.json'), it.file('html-notebook/.program/server.json'));
  }
  Object.assign(it.env, env);
  delete it.env.PACKUP_LANG;
  assert.match(it.run('install'), /^HTML Notebook 改名叫 Packup 了/);
  await ended;
  assert.ok(!fs.existsSync(it.file('html-notebook')) && !fs.existsSync(it.file('packup/.program/notebook.mjs')));
  assert.deepEqual(it.json('packup/.program/server.json'), { port, key: 'k', language: 'zh' });
  assert.deepEqual(theirs(it), Object.fromEntries(Object.entries(theirs(now)).map(([name, says]) => [name, moved(says, now, it)])), 'as if it had never had another name');
  assert.equal(fs.readFileSync(it.file('packup/one.html'), 'utf8'), page('packup', '<input type="checkbox" checked data-packup="1">'));
  assert.match(it.run('check'), /没有问题/);
  // An old plugin of DSH may put it here once more.
  fs.mkdirSync(it.file('html-notebook/.program'), { recursive: true });
  fs.writeFileSync(it.file('html-notebook/.program/notebook.mjs'), OLD);
  assert.match(it.run('install'), /^你的网页：/, 'once');
  assert.ok(fs.existsSync(it.file('html-notebook/.program/notebook.mjs')));
  it.run('uninstall');
  assert.deepEqual(it.json('.claude/settings.json'), mine);
});

test('what was HTML Notebook stays as it is where its folder cannot have the new name', { timeout: 60_000 }, async (t) => {
  const it = home(t, '.claude'), now = home(t, '.claude'), windows = process.platform === 'win32';
  now.run('install');
  const runs = await older(t, now, it), before = files(it), stays = (why) => { assert.throws(() => it.run('install', 'en'), why); assert.deepEqual(files(it), before); assert.equal(runs.exitCode, null); };
  fs.mkdirSync(it.file('packup'));
  stays(/Nothing was changed: .*html-notebook has to be renamed to packup, but there is a folder of that name already\. /);
  assert.deepEqual(fs.readdirSync(it.file('packup')), []);
  fs.rmdirSync(it.file('packup'));
  // On Windows because something is at work in it, elsewhere because nothing may be written beside it.
  const busy = windows && spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { cwd: it.file('html-notebook'), stdio: 'ignore' });
  if (!windows) fs.chmodSync(it.file('.'), 0o555);
  try { stays(/Nothing was changed: .*html-notebook has to be renamed to packup, but some program has it open \(E\w+\)\. /); } finally { if (windows) { busy.kill(); await once(busy, 'exit'); } else fs.chmodSync(it.file('.'), 0o755); }
  assert.match(it.run('install', 'en'), /^HTML Notebook is called Packup now/);
});
