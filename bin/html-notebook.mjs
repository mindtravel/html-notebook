#!/usr/bin/env node
// Puts HTML Notebook on this computer and takes it off again. What it writes: the notebook's own folder, a skill for each AI that is
// here, and hooks in that AI's settings, of which it keeps a copy first. It changes nothing else in them.
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(dirname(fileURLToPath(import.meta.url))), HOME = homedir();
const ROOT = join(HOME, 'html-notebook'), PROGRAM = join(ROOT, '.program'), MAIN = join(PROGRAM, 'notebook.mjs'), NAME = 'html-notebook';
const WRITES = 'Bash|PowerShell|Write|Edit|MultiEdit';
const quote = (path) => `"${path.replaceAll('\\', '/')}"`;
// On Windows a command that begins with a quote is taken apart by cmd.exe, so there Node is found by its name.
const hook = (agent) => ({ type: 'command', command: `${process.platform === 'win32' ? 'node' : quote(process.execPath)} ${quote(MAIN)} hook ${agent}`, timeout: 10 });
const ours = (it) => JSON.stringify(it ?? null).includes('html-notebook/.program/notebook.mjs');

/** Adds the hooks to settings in the form Claude Code and Codex share, or takes them out. */
const events = (agent, matcher) => ({
  add: (all) => {
    all.hooks ??= {};
    (all.hooks.SessionStart ??= []).push({ hooks: [hook(agent)] });
    (all.hooks.PostToolUse ??= []).push({ ...matcher && { matcher }, hooks: [hook(agent)] });
  },
  remove: (all) => {
    for (const [event, groups] of Object.entries(all.hooks ?? {})) {
      if (!Array.isArray(groups) || !ours(groups)) continue;
      all.hooks[event] = groups.map((it) => ours(it) ? { ...it, hooks: it.hooks.filter((one) => !ours(one)) } : it).filter((it) => !Array.isArray(it.hooks) || it.hooks.length);
      if (!all.hooks[event].length) delete all.hooks[event];
    }
    if (all.hooks && !Object.keys(all.hooks).length) delete all.hooks;
  },
});
const AIS = [
  { name: 'Claude Code', home: '.claude', skills: '.claude/skills', settings: '.claude/settings.json', ...events('claude', WRITES) },
  { name: 'Codex', home: '.codex', skills: '.codex/skills', settings: '.codex/hooks.json', ...events('codex'), then: 'open Codex, run /hooks and trust the two new ones' },
  { name: 'Antigravity', home: '.gemini/config', skills: '.gemini/config/skills', settings: '.gemini/config/hooks.json',
    add: (all) => { all[NAME] = { SessionStart: [hook('gemini')], PreInvocation: [hook('gemini')], PostToolUse: [{ matcher: '*', hooks: [hook('gemini')] }] }; }, remove: (all) => { delete all[NAME]; } },
];

/** Changes the settings of [ai] with [change], and says whether that was needed. What cannot be read is left alone. */
function settings(ai, change) {
  const file = join(HOME, ai.settings), was = existsSync(file) ? readFileSync(file, 'utf8') : '';
  let all;
  try { all = was.trim() ? JSON.parse(was.replace(/^\uFEFF/, '')) : {}; } catch { throw Error(`${file} is not plain JSON, so it was left as it is`); }
  const before = JSON.stringify(all);
  change(all);
  if (JSON.stringify(all) === before) return false;
  if (was) copyFileSync(file, `${file}.before-${NAME}`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file + '.tmp', JSON.stringify(all, null, 2) + '\n');
  renameSync(file + '.tmp', file);
  return true;
}
const run = (...words) => execFileSync(process.execPath, [MAIN, ...words], { encoding: 'utf8', windowsHide: true });

const WELCOME = `<h1>HTML Notebook</h1>
<p>Every page here is an ordinary HTML file. This is one of them: press <b>Edit</b> at the top right and write in it.</p>
<h2>Bring in what you have</h2>
<p>Send this to your AI:</p>
<blockquote>Use the html-notebook skill to bring in the web pages and project notes I already have. Show me a list first, copy only what I agree to, and leave the originals where they are.</blockquote>
<h2>Good to know</h2>
<ul>
<li>The bar at the top opens every folder.</li>
<li>A page that is open follows its file: written by an AI it reloads, moved it goes along.</li>
<li>Pages are moved, renamed and deleted like any other file. The links between them follow.</li>
</ul>
`;

function install() {
  if (+process.versions.node.split('.')[0] < 20) throw Error(`Node 20 or newer is needed, this is ${process.version}`);
  try { execFileSync('git', ['--version'], { stdio: 'ignore', windowsHide: true }); } catch { throw Error('git is needed, for the history of your pages: https://git-scm.com'); }
  const empty = !existsSync(ROOT) || !readdirSync(ROOT).some((it) => !it.startsWith('.'));
  mkdirSync(PROGRAM, { recursive: true });
  cpSync(join(HERE, 'src'), PROGRAM, { recursive: true });
  if (empty) writeFileSync(join(ROOT, 'Welcome.html'), WELCOME);
  run();
  run('start');
  console.log(`Your notebook: ${ROOT}`);
  const here = AIS.filter((it) => existsSync(join(HOME, it.home)));
  for (const ai of here) {
    mkdirSync(join(HOME, ai.skills, NAME), { recursive: true });
    copyFileSync(join(HERE, 'skill', 'SKILL.md'), join(HOME, ai.skills, NAME, 'SKILL.md'));
    try {
      const fresh = settings(ai, (all) => { ai.remove(all); ai.add(all); });
      console.log(`  ${ai.name}: ready${fresh && ai.then ? `, once you ${ai.then}` : ''}`);
    } catch (problem) { console.log(`  ${ai.name}: skill only. ${problem.message}`); }
  }
  if (!here.length) console.log('  No Claude Code, Codex or Antigravity was found here. Run this again after installing one.');
  if (empty) console.log(`Open this in your browser:\n  ${pathToFileURL(join(ROOT, 'Welcome.html')).href}`);
}

function uninstall() {
  for (const ai of AIS) {
    rmSync(join(HOME, ai.skills, NAME), { recursive: true, force: true });
    try { if (existsSync(join(HOME, ai.settings)) && settings(ai, ai.remove)) console.log(`  ${ai.name}: removed`); } catch (problem) { console.log(`  ${ai.name}: ${problem.message}`); }
  }
  if (existsSync(MAIN)) run('stop');
  rmSync(PROGRAM, { recursive: true, force: true });
  console.log(`HTML Notebook is gone. Your pages are still in ${ROOT}`);
}

const HELP = `html-notebook install     put it on this computer, or bring it up to date
html-notebook uninstall   take it off; your pages stay
html-notebook check       say what is wrong in any page
html-notebook start       run the background program`;
const what = process.argv[2];
try {
  if (what === 'install') install();
  else if (what === 'uninstall') uninstall();
  else if (what === 'check' || what === 'start') {
    if (!existsSync(MAIN)) throw Error('not installed yet: html-notebook install');
    console.log(run(...what === 'check' ? ['all'] : ['start']) || 'Running.');
  } else { console.log(HELP); if (what && !['help', '--help', '-h'].includes(what)) process.exitCode = 1; }
} catch (problem) { console.error(problem.message); process.exitCode = 1; }
