// Putting it on a computer and taking it off again, in a home made up for it.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { check } from '../src/notebook.mjs';

const cli = fileURLToPath(new URL('../bin/html-notebook.mjs', import.meta.url));
function home(t, ...folders) {
  // Named as a person may be, and with a space: on Windows, some versions of Node lose their way in such a path.
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), '张三 ')));
  const env = { ...process.env, HOME: root, USERPROFILE: root, HTML_NOTEBOOK_LANG: 'en' }, file = (name) => path.join(root, name);
  const run = (...what) => execFileSync(process.execPath, [cli, ...what], { env, encoding: 'utf8' });
  for (const it of folders) fs.mkdirSync(file(it), { recursive: true });
  // One of its own, so that a notebook on this computer is not disturbed.
  fs.mkdirSync(file('html-notebook/.program'), { recursive: true });
  fs.writeFileSync(file('html-notebook/.program/server.json'), JSON.stringify({ port: 40000 + process.pid % 9000 + homes++, key: 'k' }));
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
  assert.deepEqual(JSON.parse(fs.readFileSync(it.file('.claude/settings.json.before-html-notebook'), 'utf8')), mine);
  for (const skill of ['.claude/skills', '.agents/skills', '.gemini/config/skills']) assert.match(fs.readFileSync(it.file(skill + '/html-notebook/SKILL.md'), 'utf8'), /^---\r?\nname: html-notebook/);
  it.run('install');
  assert.deepEqual(it.json('.claude/settings.json'), claude);

  // Run as the agent runs it: by a shell, from its settings.
  const says = (command, event) => spawnSync(command, { shell: true, env: it.env, encoding: 'utf8', input: JSON.stringify({ hook_event_name: event, session_id: 'a', tool_input: 'html-notebook' }) });
  fs.writeFileSync(it.file('html-notebook/Bad.html'), '<div>');
  const said = says(claude.hooks.PostToolUse[1].hooks[0].command, 'PostToolUse');
  assert.match(JSON.parse(said.stdout).hookSpecificOutput.additionalContext, /Bad\.html:1 {2}<div> is never closed/, said.stderr);
  assert.match(it.run('check'), /Bad\.html/);

  assert.match(it.run('uninstall'), /Your pages are still in/);
  assert.equal(fs.readFileSync(it.file('.claude/settings.json'), 'utf8'), JSON.stringify(mine));
  assert.deepEqual(fs.existsSync(it.file('.codex/hooks.json')), false);
  assert.equal(fs.readFileSync(it.file('.gemini/config/hooks.json'), 'utf8'), JSON.stringify(other));
  assert.ok(!fs.existsSync(it.file('.claude/skills/html-notebook')) && !fs.existsSync(it.file('html-notebook/.program')));
  assert.ok(fs.existsSync(it.file('html-notebook/Welcome.html')));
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
  const it = home(t, '.claude'), chinese = /[\u4e00-\u9fff]/, skill = () => fs.readFileSync(it.file('.claude/skills/html-notebook/SKILL.md'), 'utf8'), bar = () => fs.readFileSync(it.file('html-notebook/.nav.js'), 'utf8');
  delete it.env.HTML_NOTEBOOK_LANG;
  assert.match(it.run('install', 'zh'), /你的笔记本：[^]*欢迎|你的笔记本：[^]*%E6%AC%A2/);
  assert.match(skill(), chinese);
  assert.match(bar(), /'true' === 'true'/);
  assert.match(it.run('check'), /没有问题/);
  assert.match(it.run('install'), /你的笔记本/, 'an update keeps it');
  assert.doesNotMatch(it.run('install', 'en'), /笔记本/);
  assert.doesNotMatch(skill(), chinese);
  assert.match(bar(), /'false' === 'true'/);
  assert.match(it.run('check'), /No problems/);
  assert.equal(it.json('html-notebook/.program/server.json').key, 'k');
  assert.throws(() => it.run('install', 'fr'));
});

test('the first page says how to begin, in the language of the notebook, and is as right as any other', { skip: process.platform === 'win32' && 'what is opened there would be opened' }, (t) => {
  const it = home(t), bin = it.file('bin');
  // A desktop that only keeps what it was asked to open: nothing, for this home is not that of the person.
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'xdg-open'), `#!/bin/sh\necho "$1" > '${bin}/opened'\n`, { mode: 0o755 });
  it.env.PATH = bin + path.delimiter + it.env.PATH;
  delete it.env.HTML_NOTEBOOK_LANG;
  for (const [language, name, says] of [['zh', '欢迎', /<h1>HTML 笔记本[^]*整理[^]*目录栏/], ['en', 'Welcome', /<h1>HTML Notebook[^]*Bring in[^]*The bar at the top/]]) {
    fs.rmSync(it.file('html-notebook/欢迎.html'), { force: true });
    assert.ok(it.run('install', language).trim().endsWith(`/${encodeURIComponent(name)}.html`));
    const text = fs.readFileSync(it.file(`html-notebook/${name}.html`), 'utf8');
    assert.match(text, says);
    assert.doesNotMatch(text, /\[\[|\]\]/, 'one language, not both');
    assert.match(it.run('check'), language === 'zh' ? /没有问题/ : /No problems/);
  }
  assert.ok(!fs.existsSync(path.join(bin, 'opened')));
});

test('the welcome page can be written in at once', (t) => {
  const it = home(t);
  fs.unlinkSync(it.file('html-notebook/.program/server.json'));
  // Only the check, which writes the bar, and nothing in the background: the port of a first time may be in use here by a notebook of this computer.
  fs.writeFileSync(it.file('html-notebook/Welcome.html'), '<p>x</p>');
  check(it.file('html-notebook'));
  const { port, key } = it.json('html-notebook/.program/server.json');
  assert.ok(port && key && fs.readFileSync(it.file('html-notebook/.nav.js'), 'utf8').includes(`})(${port}, '${key}', `));
});

test('pages that are there already get no welcome', (t) => {
  const it = home(t);
  fs.writeFileSync(it.file('html-notebook/Mine.html'), '<p>mine</p>');
  assert.match(it.run('install'), /No agent was found here/);
  assert.ok(!fs.existsSync(it.file('html-notebook/Welcome.html')));
});

test('DSH gets the skill; DSH itself owns its automatic plugin', (t) => {
  const it = home(t, '.dsh');
  const said = it.run('install');
  assert.match(said, /DSH: ready, once you add github:mindtravel\/html-notebook as a plugin/);
  assert.doesNotMatch(said, /No agent was found/);
  assert.match(fs.readFileSync(it.file('.dsh/skills/html-notebook/SKILL.md'), 'utf8'), /^---\r?\nname: html-notebook/);
  assert.ok(!fs.existsSync(it.file('.dsh/profiles')), 'the installer must not invent a DSH profile');
  it.run('uninstall');
  assert.ok(!fs.existsSync(it.file('.dsh/skills/html-notebook')));
});

const SKILL = '/html-notebook/SKILL.md', SHARED = '.agents/skills', DEVIN = process.platform === 'win32' ? 'AppData/Roaming/devin' : '.config/devin';
/** Every other agent with hooks: the folder that shows it is here, where its skill goes, and its hooks: their file, what they are called and how it is spoken to. */
const OTHERS = {
  Cursor: ['.cursor', SHARED, { file: '.cursor/hooks.json', start: 'sessionStart', after: 'postToolUse', more: { cursor_version: '9' }, says: (it) => it.additional_context }],
  'VS Code, GitHub Copilot': ['.copilot', SHARED, { file: '.copilot/hooks/html-notebook.json', says: (it) => it.additionalContext }],
  'Windsurf (Devin Desktop)': [DEVIN, SHARED, { file: DEVIN + '/config.json' }],
  'Gemini CLI': ['.gemini', SHARED, { file: '.gemini/settings.json', after: 'AfterTool' }],
  Trae: ['.trae', '.trae/skills', { file: '.trae/hooks.json' }],
  'Trae CN': ['.trae-cn', '.trae-cn/skills', { file: '.trae-cn/hooks.json' }],
  CodeBuddy: ['.codebuddy', '.codebuddy/skills', { file: '.codebuddy/settings.json' }],
};
/** Every agent without hooks: the folder that shows it is here, and where its skill goes. */
const PLAIN = {
  WorkBuddy: ['.workbuddy', '.workbuddy/skills'], Qoder: ['.qoder', '.qoder/skills'], 'Qoder CN': ['.qoder-cn', '.qoder-cn/skills'], QoderWork: ['.qoderwork', '.qoderwork/skills'],
  Kiro: ['.kiro', '.kiro/skills'], Cline: ['.cline', '.cline/skills'], OpenCode: ['.config/opencode', SHARED], Zed: ['.config/zed', SHARED], 'JetBrains Junie': ['.junie', SHARED],
  Kimi: ['.kimi-code', SHARED], 'Roo Code': ['.roo', SHARED], 'Qwen Code': ['.qwen', SHARED], 'Kilo Code': ['.kilo', SHARED], Droid: ['.factory', SHARED], OpenClaw: ['.openclaw', SHARED],
};
/** Every file of the agents, with what it says. */
const files = (it) => Object.fromEntries(fs.readdirSync(it.file('.'), { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => path.join(one.parentPath, one.name))
  .filter((one) => !one.startsWith(it.file('html-notebook'))).map((one) => [path.relative(it.file('.'), one).replaceAll('\\', '/'), fs.readFileSync(one, 'utf8')]).sort());

for (const [name, [folder, skills, hooks]] of Object.entries(OTHERS)) test(name + ' gets what it reads, once, and nothing of it stays', (t) => {
  const it = home(t, folder), event = (all, one) => all.hooks[one];
  // What the person had: in a file of its own nothing can be, everywhere else a setting and a hook, written in a way of their own.
  const shared = !hooks.file.includes('html-notebook'), { start = 'SessionStart', after = 'PostToolUse' } = hooks, flat = start !== 'SessionStart';
  const theirs = flat ? { command: 'theirs' } : { matcher: 'x', hooks: [{ type: 'command', command: 'theirs' }] };
  if (shared) fs.writeFileSync(it.file(hooks.file), '\uFEFF' + JSON.stringify({ version: 1, theirs: true, hooks: { [after]: [theirs] } }, null, '\t').replaceAll('\n', '\r\n'));
  fs.writeFileSync(it.file(folder + '/theirs.txt'), 'theirs');
  const before = files(it);
  assert.ok(it.run('install').includes(`  ${name}: ready`));
  const once = files(it);
  assert.deepEqual(Object.keys(once).sort(), [...new Set([...Object.keys(before), skills + SKILL, hooks.file, ...shared ? [hooks.file + '.before-html-notebook'] : []])].sort(), 'only these files');
  assert.match(once[skills + SKILL], /^---\r?\nname: html-notebook/);
  it.run('install');
  assert.deepEqual(files(it), once);
  const all = it.json(hooks.file), last = (one) => { const group = event(all, one).at(-1); return group.hooks?.[0] ?? group; };
  if (shared) assert.deepEqual(event(all, after)[0], theirs);
  assert.equal(event(all, start).length, 1);
  // As it runs them: by a shell, with the mark of PowerShell in front.
  const says = (one, more) => { const said = spawnSync(last(one).command, { shell: true, env: it.env, encoding: 'utf8', input: '\uFEFF' + JSON.stringify({ hook_event_name: one, session_id: 's', ...hooks.more, ...more }) }).stdout; assert.match(said, /^[\x20-\x7e]*$/); return JSON.parse(said); };
  const heard = hooks.says ?? ((it) => it.hookSpecificOutput.additionalContext);
  fs.mkdirSync(it.file('html-notebook/旅行'));
  fs.writeFileSync(it.file('html-notebook/旅行/Good.html'), '<p>x</p>');
  const began = says(start);
  assert.match(heard(began), /旅行/);
  assert.equal(began.hookSpecificOutput.hookEventName, start);
  fs.writeFileSync(it.file('html-notebook/旅行/Bad.html'), '<div>');
  assert.match(heard(says(after, { tool_input: { file_path: '~/html-notebook/旅行/Bad.html' } })), /Bad\.html:1 {2}<div> is never closed/);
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
  assert.ok(!fs.existsSync(it.file(SHARED + '/html-notebook')));
});

test('one that cannot be written to does not stop the others, and Codex is moved to the shared folder', (t) => {
  const it = home(t, '.trae', '.codex/skills/html-notebook', '.codex/skills/theirs', '.qoder');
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
  assert.ok(kept() && fs.readFileSync(file, 'utf8').includes('notebook.mjs'));
  it.run('uninstall');
  assert.ok(kept());
  assert.equal(fs.readFileSync(file, 'utf8'), says);
});

test('the hooks go on when the Node that put them there is gone', { skip: process.platform === 'win32' && 'Node is found by its name there' }, (t) => {
  const it = home(t, '.claude', 'old');
  fs.copyFileSync(process.execPath, it.file('old/node'));
  execFileSync(it.file('old/node'), [cli, 'install'], { env: it.env });
  fs.rmSync(it.file('old'), { recursive: true });
  fs.writeFileSync(it.file('html-notebook/Bad.html'), '<div>');
  const { command } = it.json('.claude/settings.json').hooks.PostToolUse[0].hooks[0], said = spawnSync(command, { shell: true, env: it.env, encoding: 'utf8', input: '{"hook_event_name":"PostToolUse","tool_input":"html-notebook"}' });
  assert.match(said.stdout, /Bad\.html/, said.stderr);
});

test('Cursor, which may run the hooks of Claude Code too, is told once', (t) => {
  const it = home(t, '.claude', '.cursor', 'html-notebook/Travel');
  fs.writeFileSync(it.file('html-notebook/Travel/Lisbon.html'), '<p>x</p>');
  it.run('install');
  const says = (command) => spawnSync(command, { shell: true, env: it.env, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'sessionStart', cursor_version: '9', session_id: 's' }) }).stdout;
  const claude = it.json('.claude/settings.json').hooks.SessionStart[0].hooks[0].command;
  assert.equal(says(claude), '');
  assert.match(says(it.json('.cursor/hooks.json').hooks.sessionStart[0].command), /additional_context/);
  fs.unlinkSync(it.file('.cursor/hooks.json'));
  assert.match(says(claude), /additional_context/, 'and by those when it has none of its own');
});
