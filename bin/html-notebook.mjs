#!/usr/bin/env node
// Puts HTML Notebook on this computer and takes it off again. What it writes: the notebook's own folder, a skill for each agent that is
// here, and hooks in that agent's settings, of which it keeps a copy first. It changes nothing else in them.
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(dirname(fileURLToPath(import.meta.url))), HOME = homedir();
const ROOT = join(HOME, 'html-notebook'), PROGRAM = join(ROOT, '.program'), MAIN = join(PROGRAM, 'notebook.mjs'), NAME = 'html-notebook';
/** `install en` or `install zh`; otherwise as it was installed before, or as this computer speaks. */
let before = {};
try { before = JSON.parse(readFileSync(join(PROGRAM, 'server.json'), 'utf8')); } catch { /* The first time. */ }
const LANGUAGE = ['en', 'zh'].find((it) => (process.argv[3] ?? before.language ?? process.env.HTML_NOTEBOOK_LANG ?? Intl.DateTimeFormat().resolvedOptions().locale).startsWith(it)) ?? 'en';
const t = (en, zh) => LANGUAGE === 'zh' ? zh : en;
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
const AGENTS = [
  { name: 'Claude Code', home: '.claude', skills: '.claude/skills', settings: '.claude/settings.json', ...events('claude', WRITES) },
  { name: 'Codex', home: '.codex', skills: '.codex/skills', settings: '.codex/hooks.json', ...events('codex'), then: t('open Codex, run /hooks and trust the two new ones', '打开 Codex，运行 /hooks，信任新加的两个钩子') },
  { name: 'Antigravity', home: '.gemini/config', skills: '.gemini/config/skills', settings: '.gemini/config/hooks.json',
    add: (all) => { all[NAME] = { SessionStart: [hook('gemini')], PreInvocation: [hook('gemini')], PostToolUse: [{ matcher: '*', hooks: [hook('gemini')] }] }; }, remove: (all) => { delete all[NAME]; } },
];
const DSH_HOME = join(HOME, '.dsh'), DSH_SKILLS = join(DSH_HOME, 'skills');

/** Changes the settings of [agent] with [change], and says whether that was needed. What cannot be read is left alone. */
function settings(agent, change) {
  const file = join(HOME, agent.settings), was = existsSync(file) ? readFileSync(file, 'utf8') : '';
  let all;
  try { all = was.trim() ? JSON.parse(was.replace(/^\uFEFF/, '')) : {}; } catch { throw Error(t(`${file} is not plain JSON, so it was left as it is`, `${file} 不是标准的 JSON，没有动它`)); }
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

const WELCOME = t(`<h1>HTML Notebook</h1>
<p>Every page here is an ordinary HTML file. This is one of them: press <b>Edit</b> at the top right and write in it.</p>
<h2>Bring in what you have</h2>
<p>Send this to your agent:</p>
<blockquote>Use the html-notebook skill to bring in the web pages and project notes I already have. Show me a list first, copy only what I agree to, and leave the originals where they are.</blockquote>
<h2>Good to know</h2>
<ul>
<li>The bar at the top opens every folder.</li>
<li>A page that is open follows its file: written by an agent it reloads, moved it goes along.</li>
<li>Pages are moved, renamed and deleted like any other file. The links between them follow.</li>
</ul>
`, `<h1>HTML 笔记本</h1>
<p>这里的每个页面都是普通的 HTML 文件，这一页也是：点右上角的「编辑」，直接在上面改字。</p>
<h2>把已有的东西放进来</h2>
<p>把这句话发给你的 agent：</p>
<blockquote>用 html-notebook 把我现有的项目进度和已经做好的网页整理进去。先列清单给我看，我同意后再复制，原件不动。</blockquote>
<h2>用起来</h2>
<ul>
<li>顶上的目录栏能打开每个文件夹。</li>
<li>打开着的页面会跟着文件走：agent 改了就自动刷新，搬了家也跟着去。</li>
<li>页面和普通文件一样移动、改名、删除，页面之间的链接会自动改好。</li>
</ul>
`);
const FIRST = join(ROOT, t('Welcome', '欢迎') + '.html');

function install() {
  if (process.argv[3] && LANGUAGE !== process.argv[3]) throw Error(`html-notebook install en, or html-notebook install zh`);
  if (+process.versions.node.split('.')[0] < 20) throw Error(t(`Node 20 or newer is needed, this is ${process.version}`, `需要 Node 20 以上，现在是 ${process.version}`));
  try { execFileSync('git', ['--version'], { stdio: 'ignore', windowsHide: true }); } catch { throw Error(t('git is needed, for the history of your pages: https://git-scm.com', '需要 git，用来保留页面的历史版本：https://git-scm.com')); }
  const empty = !existsSync(ROOT) || !readdirSync(ROOT).some((it) => !it.startsWith('.'));
  mkdirSync(PROGRAM, { recursive: true });
  cpSync(join(HERE, 'src'), PROGRAM, { recursive: true });
  writeFileSync(join(PROGRAM, 'server.json'), JSON.stringify({ ...before, language: LANGUAGE }));
  if (empty) writeFileSync(FIRST, WELCOME);
  run();
  run('start');
  console.log(t('Your notebook: ', '你的笔记本：') + ROOT);
  const here = AGENTS.filter((it) => existsSync(join(HOME, it.home)));
  for (const agent of here) {
    mkdirSync(join(HOME, agent.skills, NAME), { recursive: true });
    copyFileSync(join(HERE, 'skill', t('SKILL.md', 'SKILL.zh-CN.md')), join(HOME, agent.skills, NAME, 'SKILL.md'));
    try {
      const fresh = settings(agent, (all) => { agent.remove(all); agent.add(all); });
      console.log(`  ${agent.name}: ` + t('ready', '好了') + (fresh && agent.then ? t(', once you ', '，还差一步：') + agent.then : ''));
    } catch (problem) { console.log(`  ${agent.name}: ` + t('skill only. ', '只装了 skill。') + problem.message); }
  }
  // DSH loads skills from ~/.dsh/skills, but its automatic hooks live in a
  // bundle installed by DSH itself. Installer puts the skill in place; it does
  // not write DSH's profile or try to impersonate its plugin manager.
  const dsh = existsSync(DSH_HOME);
  if (dsh) {
    mkdirSync(join(DSH_SKILLS, NAME), { recursive: true });
    copyFileSync(join(HERE, 'skill', t('SKILL.md', 'SKILL.zh-CN.md')), join(DSH_SKILLS, NAME, 'SKILL.md'));
    console.log('  DSH: ' + t('skill ready. Install this package as a DSH plugin to enable automatic context and checks.', '技能已就绪。把本包装为 DSH 插件即可启用自动上下文和检查。'));
  }
  if (!here.length && !dsh) console.log(t('  No Claude Code, Codex or Antigravity was found here. Run this again after installing one.', '  没有找到 Claude Code、Codex 或 Antigravity，装好其中一个后再运行一次。'));
  if (empty) console.log(t('Open this in your browser:', '在浏览器里打开：') + `\n  ${pathToFileURL(FIRST).href}`);
}

function uninstall() {
  for (const agent of AGENTS) {
    rmSync(join(HOME, agent.skills, NAME), { recursive: true, force: true });
    try { if (existsSync(join(HOME, agent.settings)) && settings(agent, agent.remove)) console.log(`  ${agent.name}: ` + t('removed', '已移除')); } catch (problem) { console.log(`  ${agent.name}: ${problem.message}`); }
  }
  try { rmSync(join(DSH_SKILLS, NAME), { recursive: true, force: true }); } catch (problem) { console.log(`  DSH: ${problem.message}`); }
  if (existsSync(MAIN)) run('stop');
  rmSync(PROGRAM, { recursive: true, force: true });
  console.log(t('HTML Notebook is gone. Your pages are still in ', 'HTML Notebook 已卸载，你的页面还在 ') + ROOT);
}

const HELP = `html-notebook install     put it on this computer, or bring it up to date;
                          in English or Chinese with install en, install zh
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
