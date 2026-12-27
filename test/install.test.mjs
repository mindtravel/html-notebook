// Putting it on a computer and taking it off again, in a home made up for it.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../bin/html-notebook.mjs', import.meta.url));
function home(t, ...folders) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'home ')));
  const env = { ...process.env, HOME: root, USERPROFILE: root, HTML_NOTEBOOK_LANG: 'en' }, file = (name) => path.join(root, name);
  const run = (...what) => execFileSync(process.execPath, [cli, ...what], { env, encoding: 'utf8' });
  for (const it of folders) fs.mkdirSync(file(it), { recursive: true });
  // One of its own, so that a notebook on this computer is not disturbed.
  fs.mkdirSync(file('html-notebook/.program'), { recursive: true });
  fs.writeFileSync(file('html-notebook/.program/server.json'), JSON.stringify({ port: 40000 + process.pid % 9000 + homes++, key: 'k' }));
  t.after(async () => {
    spawnSync(process.execPath, [cli, 'uninstall'], { env });
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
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
  for (const skill of ['.claude/skills', '.codex/skills', '.gemini/config/skills']) assert.match(fs.readFileSync(it.file(skill + '/html-notebook/SKILL.md'), 'utf8'), /^---\r?\nname: html-notebook/);
  it.run('install');
  assert.deepEqual(it.json('.claude/settings.json'), claude);

  // Run as the AI runs it: by a shell, from its settings.
  const says = (command, event) => spawnSync(command, { shell: true, env: it.env, encoding: 'utf8', input: JSON.stringify({ hook_event_name: event, session_id: 'a', tool_input: 'html-notebook' }) });
  fs.writeFileSync(it.file('html-notebook/Bad.html'), '<div>');
  const said = says(claude.hooks.PostToolUse[1].hooks[0].command, 'PostToolUse');
  assert.match(JSON.parse(said.stdout).hookSpecificOutput.additionalContext, /Bad\.html:1 {2}<div> is never closed/, said.stderr);
  assert.match(it.run('check'), /Bad\.html/);

  assert.match(it.run('uninstall'), /Your pages are still in/);
  assert.deepEqual(it.json('.claude/settings.json'), mine);
  assert.deepEqual(it.json('.codex/hooks.json'), {});
  assert.deepEqual(it.json('.gemini/config/hooks.json'), other);
  assert.ok(!fs.existsSync(it.file('.claude/skills/html-notebook')) && !fs.existsSync(it.file('html-notebook/.program')));
  assert.ok(fs.existsSync(it.file('html-notebook/Welcome.html')));
});

test('settings that cannot be read are left alone, and an AI that is not here gets nothing', (t) => {
  const it = home(t, '.claude');
  fs.writeFileSync(it.file('.claude/settings.json'), '{ // mine\n}');
  assert.match(it.run('install'), /Claude Code: skill only\. .*not plain JSON/);
  assert.equal(fs.readFileSync(it.file('.claude/settings.json'), 'utf8'), '{ // mine\n}');
  assert.ok(!fs.existsSync(it.file('.codex')) && !fs.existsSync(it.file('.gemini')));
});

test('all of it is in the language it was installed in, until another is asked for', (t) => {
  const it = home(t, '.claude'), chinese = /[\u4e00-\u9fff]/, skill = () => fs.readFileSync(it.file('.claude/skills/html-notebook/SKILL.md'), 'utf8'), bar = () => fs.readFileSync(it.file('html-notebook/.nav.js'), 'utf8');
  delete it.env.HTML_NOTEBOOK_LANG;
  assert.match(it.run('install', 'zh'), /你的笔记本：[^]*欢迎|你的笔记本：[^]*%E6%AC%A2/);
  assert.match(skill(), chinese);
  assert.match(bar(), /'true' === 'true'/);
  assert.match(it.run('check'), /没有问题/);
  assert.match(it.run('install'), /你的笔记本/, 'an update keeps it');
  assert.doesNotMatch(it.run('install', 'en'), chinese);
  assert.doesNotMatch(skill(), chinese);
  assert.match(bar(), /'false' === 'true'/);
  assert.match(it.run('check'), /No problems/);
  assert.equal(it.json('html-notebook/.program/server.json').key, 'k');
  assert.throws(() => it.run('install', 'fr'));
});

test('the welcome page can be written in at once', (t) => {
  const it = home(t);
  fs.rmSync(it.file('html-notebook/.program/server.json'));
  // Only the check, which writes the bar: the port of a first time may be in use here by a notebook of this computer.
  fs.cpSync(new URL('../src', import.meta.url), it.file('html-notebook/.program'), { recursive: true });
  fs.writeFileSync(it.file('html-notebook/Welcome.html'), '<p>x</p>');
  execFileSync(process.execPath, [it.file('html-notebook/.program/notebook.mjs')], { env: it.env });
  const { port, key } = it.json('html-notebook/.program/server.json');
  assert.ok(port && key && fs.readFileSync(it.file('html-notebook/.nav.js'), 'utf8').includes(`})(${port}, '${key}', `));
  fs.rmSync(it.file('html-notebook/.program'), { recursive: true });
});

test('pages that are there already get no welcome', (t) => {
  const it = home(t);
  fs.writeFileSync(it.file('html-notebook/Mine.html'), '<p>mine</p>');
  assert.match(it.run('install'), /No Claude Code, Codex, Antigravity or DSH/);
  assert.ok(!fs.existsSync(it.file('html-notebook/Welcome.html')));
});

test('DSH gets the skill; DSH itself owns its automatic plugin', (t) => {
  const it = home(t, '.dsh');
  const said = it.run('install');
  assert.match(said, /DSH: ready, once you add github:mindtravel\/html-notebook as a plugin/);
  assert.doesNotMatch(said, /No Claude Code, Codex, Antigravity or DSH/);
  assert.match(fs.readFileSync(it.file('.dsh/skills/html-notebook/SKILL.md'), 'utf8'), /^---\r?\nname: html-notebook/);
  assert.ok(!fs.existsSync(it.file('.dsh/profiles')), 'the installer must not invent a DSH profile');
  it.run('uninstall');
  assert.ok(!fs.existsSync(it.file('.dsh/skills/html-notebook')));
});
