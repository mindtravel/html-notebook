#!/usr/bin/env node
// Puts HTML Notebook on this computer and takes it off again. What it writes: the notebook's own folder, a skill for each agent that is
// here, and hooks in that agent's settings, of which it keeps a copy first. It changes nothing else in them.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
// Not cpSync and rmSync: on Windows, those of Node 22 and some later versions go astray where the path has other than plain letters.
import { cp, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(dirname(fileURLToPath(import.meta.url))), HOME = homedir();
const ROOT = join(HOME, 'html-notebook'), PROGRAM = join(ROOT, '.program'), MAIN = join(PROGRAM, 'notebook.mjs'), NAME = 'html-notebook';
const quietly = (work, otherwise) => { try { return work(); } catch { return otherwise; } };
/** `install en` or `install zh`; otherwise as it was installed before, or as this computer speaks. */
const before = quietly(() => JSON.parse(readFileSync(join(PROGRAM, 'server.json'), 'utf8')), {});
const LANGUAGE = ['en', 'zh'].find((it) => (process.argv[3] ?? before.language ?? process.env.HTML_NOTEBOOK_LANG ?? Intl.DateTimeFormat().resolvedOptions().locale).startsWith(it)) ?? 'en';
const t = (en, zh) => LANGUAGE === 'zh' ? zh : en;
const WRITES = 'Bash|PowerShell|Write|Edit|MultiEdit';
const quote = (path) => `"${path.replaceAll('\\', '/')}"`;
// On Windows a command that begins with a quote is taken apart by cmd.exe, so there Node is found by its name. Elsewhere an app may not know
// where Node is, so it is told: where it is now, and where it usually is, for when an update has taken that away.
const NODE = process.platform === 'win32' ? 'node' : `PATH=${quote(dirname(process.execPath) + ':$PATH:/opt/homebrew/bin:/usr/local/bin')} node`;
const hook = (agent) => ({ type: 'command', command: `${NODE} ${quote(MAIN)} hook ${agent}`, timeout: 10 });
const ours = (it) => JSON.stringify(it ?? null).includes('html-notebook/.program/notebook.mjs');

/** Where [path] in the person's home really is, links followed. */
const real = (path) => quietly(() => realpathSync(join(HOME, path)), join(HOME, path));
const isMap = (it) => !!it && typeof it === 'object' && !Array.isArray(it);
/** Hooks in the form Claude Code began, which most have taken over: a list for each event, named [start] and [after]. Some take the
 * command without a group around it, [flat], and some want the [version] of the form, which has been 1 in all of them. */
const events = (agent, { matcher, start = 'SessionStart', after = 'PostToolUse', timeout = 10, limit = 'timeout', flat = false, version } = {}) => ({
  add: (all) => {
    if (version) all.version ??= version;
    all.hooks ??= {};
    // A form that came later: what is not understood is not written to, for the person's own hooks are in there too.
    if (version && all.version !== version || !isMap(all.hooks) || [start, after].some((it) => !Array.isArray(all.hooks[it] ?? []))) throw Error(t('Its hooks are in a form not known here, so they were left as they are', '它的钩子换了格式，没有动它'));
    const { timeout: _, ...one } = hook(agent), entry = { ...one, [limit]: timeout };
    (all.hooks[start] ??= []).push(flat ? entry : { hooks: [entry] });
    (all.hooks[after] ??= []).push(flat ? entry : { ...matcher && { matcher }, hooks: [entry] });
  },
  remove: (all) => {
    if (!isMap(all.hooks)) return;
    for (const [event, groups] of Object.entries(all.hooks)) {
      if (!Array.isArray(groups) || !ours(groups)) continue;
      all.hooks[event] = groups.map((it) => !ours(it) ? it : Array.isArray(it.hooks) ? { ...it, hooks: it.hooks.filter((one) => !ours(one)) } : null).filter((it) => it && (!Array.isArray(it.hooks) || it.hooks.length));
      if (!all.hooks[event].length) delete all.hooks[event];
    }
    if (!Object.keys(all.hooks).length) delete all.hooks;
  },
});
/** The folder of skills that many agents read besides their own, or instead of it. */
const SHARED = '.agents/skills', DEVIN = process.platform === 'win32' ? 'AppData/Roaming/devin' : '.config/devin';
const TRAE = t('see that the two new hooks are on under Settings > Hooks', '在 设置 > Hooks 里确认新加的两个钩子是打开的');
/** Who is here when one of the folders [home] is, where it reads skills, and its settings for hooks, written only when [within] is there.
 * Hooks are only for those that say in their documentation that both the start of a conversation and what follows a tool can tell the
 * agent something: one that got the folders but never the faults would believe its pages are checked. The others are told by the skill
 * to run the check themselves. All folders are those the documentation names, none holds a version. */
const AGENTS = [
  { name: 'Claude Code', home: ['.claude'], skills: '.claude/skills', settings: '.claude/settings.json', ...events('claude', { matcher: WRITES }) },
  // Its own folder of skills still works, but is called deprecated in its source.
  { name: 'Codex', home: ['.codex'], skills: SHARED, before: '.codex/skills', settings: '.codex/hooks.json', ...events('codex'), then: t('open Codex, run /hooks and trust the two new ones', '打开 Codex，运行 /hooks，信任新加的两个钩子') },
  { name: 'Antigravity', home: ['.gemini/config'], skills: '.gemini/config/skills', settings: '.gemini/config/hooks.json',
    add: (all) => { all[NAME] = { SessionStart: [hook('gemini')], PreInvocation: [hook('gemini')], PostToolUse: [{ matcher: '*', hooks: [hook('gemini')] }] }; }, remove: (all) => { delete all[NAME]; } },
  // Its hooks are a plugin, dsh/index.js, which DSH puts in itself.
  { name: 'DSH', home: ['.dsh'], skills: '.dsh/skills', then: t('add github:mindtravel/html-notebook as a plugin in DSH', '在 DSH 里把 github:mindtravel/html-notebook 加为插件') },
  { name: 'Cursor', home: ['.cursor'], skills: SHARED, settings: '.cursor/hooks.json', ...events('cursor', { start: 'sessionStart', after: 'postToolUse', flat: true, version: 1 }) },
  // A file of our own among its hooks. The names of the events with a capital have it send the same fields as Claude Code.
  { name: 'VS Code, GitHub Copilot', home: ['.copilot', '.vscode'], skills: SHARED, settings: `.copilot/hooks/${NAME}.json`, within: '.copilot', ...events('copilot', { limit: 'timeoutSec', flat: true, version: 1 }) },
  { name: 'Windsurf (Devin Desktop)', home: [DEVIN, '.codeium/windsurf'], skills: SHARED, settings: DEVIN + '/config.json', within: DEVIN, ...events('devin') },
  // It counts in milliseconds.
  { name: 'Gemini CLI', home: ['.gemini/settings.json'], skills: SHARED, settings: '.gemini/settings.json', ...events('gemini-cli', { after: 'AfterTool', timeout: 10_000 }) },
  { name: 'Trae', home: ['.trae'], skills: '.trae/skills', settings: '.trae/hooks.json', ...events('trae'), then: TRAE },
  { name: 'Trae CN', home: ['.trae-cn'], skills: '.trae-cn/skills', settings: '.trae-cn/hooks.json', ...events('trae'), then: TRAE },
  { name: 'CodeBuddy', home: ['.codebuddy'], skills: '.codebuddy/skills', settings: '.codebuddy/settings.json', ...events('codebuddy'), then: t('open CodeBuddy, run /hooks and approve the two new ones', '打开 CodeBuddy，运行 /hooks，审核新加的两个钩子') },
  { name: 'WorkBuddy', home: ['.workbuddy'], skills: '.workbuddy/skills' },
  { name: 'Qoder', home: ['.qoder'], skills: '.qoder/skills' },
  { name: 'Qoder CN', home: ['.qoder-cn'], skills: '.qoder-cn/skills' },
  { name: 'QoderWork', home: ['.qoderwork'], skills: '.qoderwork/skills' },
  { name: 'Kiro', home: ['.kiro'], skills: '.kiro/skills' },
  { name: 'Cline', home: ['.cline'], skills: '.cline/skills' },
  { name: 'OpenCode', home: ['.config/opencode'], skills: SHARED },
  { name: 'Zed', home: ['.config/zed', 'AppData/Roaming/Zed'], skills: SHARED },
  { name: 'JetBrains Junie', home: ['.junie'], skills: SHARED },
  { name: 'Kimi', home: ['.kimi-code', '.kimi'], skills: SHARED },
  { name: 'Roo Code', home: ['.roo'], skills: SHARED },
  { name: 'Qwen Code', home: ['.qwen'], skills: SHARED },
  { name: 'Kilo Code', home: ['.kilo', '.config/kilo'], skills: SHARED },
  { name: 'Droid', home: ['.factory'], skills: SHARED },
  { name: 'OpenClaw', home: ['.openclaw'], skills: SHARED },
];

/** What settings say. Letters that are not UTF-8 are not guessed at: they would be written back as something else. */
const parse = (bytes) => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim() || '{}');
/** Changes the settings of [agent] with [change], and says whether that was needed. What cannot be read or written is left alone. */
function settings(agent, change) {
  const file = real(agent.settings), copy = `${file}.before-${NAME}`, was = existsSync(file) ? readFileSync(file, { flag: 'r+' }) : Buffer.of();
  let all;
  try { all = parse(was); } catch { throw Error(t(`${file} is not plain JSON, so it was left as it is`, `${file} 不是标准的 JSON，没有动它`)); }
  if (!isMap(all)) throw Error(t(`${file} is in a form not known here, so it was left as it is`, `${file} 换了格式，没有动它`));
  const before = JSON.stringify(all);
  change(all);
  if (JSON.stringify(all) === before) return false;
  // Taken off: what was there before us comes back as it was, unless more has changed since, and where nothing was, nothing stays.
  if (!ours(all) && quietly(() => JSON.stringify(parse(readFileSync(copy)))) === JSON.stringify(all)) { renameSync(copy, file); return true; }
  if (Object.keys(all).every((it) => it === 'version') && !existsSync(copy)) { unlinkSync(file); return true; }
  if (was.length && !ours(String(was))) copyFileSync(file, copy);
  mkdirSync(dirname(file), { recursive: true });
  // Read by nobody who could not before: there may be keys in it.
  writeFileSync(file + '.tmp', JSON.stringify(all, null, 2) + '\n', { mode: statSync(file, { throwIfNoEntry: false })?.mode });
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

async function install() {
  if (process.argv[3] && LANGUAGE !== process.argv[3]) throw Error(`html-notebook install en, or html-notebook install zh`);
  if (+process.versions.node.split('.')[0] < 20) throw Error(t(`Node 20 or newer is needed, this is ${process.version}`, `需要 Node 20 以上，现在是 ${process.version}`));
  try { execFileSync('git', ['--version'], { stdio: 'ignore', windowsHide: true }); } catch { throw Error(t('git is needed, for the history of your pages: https://git-scm.com', '需要 git，用来保留页面的历史版本：https://git-scm.com')); }
  const empty = !existsSync(ROOT) || !readdirSync(ROOT).some((it) => !it.startsWith('.'));
  mkdirSync(PROGRAM, { recursive: true });
  await cp(join(HERE, 'src'), PROGRAM, { recursive: true });
  writeFileSync(join(PROGRAM, 'server.json'), JSON.stringify({ ...before, language: LANGUAGE }));
  if (empty) writeFileSync(FIRST, WELCOME);
  run();
  run('start');
  console.log(t('Your notebook: ', '你的笔记本：') + ROOT);
  const here = AGENTS.filter((it) => it.home.some((folder) => existsSync(join(HOME, folder))));
  for (const agent of here) {
    // One that cannot be written to does not stand in the way of the others.
    try {
      mkdirSync(join(HOME, agent.skills, NAME), { recursive: true });
      copyFileSync(join(HERE, 'skill', t('SKILL.md', 'SKILL.zh-CN.md')), join(HOME, agent.skills, NAME, 'SKILL.md'));
      // Unless a link makes it the one just written, or that of another agent.
      if (agent.before && !AGENTS.some((it) => real(join(it.skills, NAME)) === real(join(agent.before, NAME)))) await rm(join(HOME, agent.before, NAME), { recursive: true, force: true });
    } catch (problem) { console.log(`  ${agent.name}: ` + t('not installed. ', '没装上。') + problem.message); continue; }
    try {
      if (!existsSync(join(HOME, agent.within ?? ''))) throw Error(t(`There is no ~/${agent.within} for its hooks`, `没有 ~/${agent.within}，钩子没处放`));
      const fresh = !agent.settings || settings(agent, (all) => { agent.remove(all); agent.add(all); });
      console.log(`  ${agent.name}: ` + t('ready', '好了') + (fresh && agent.then ? t(', once you ', '，还差一步：') + agent.then : ''));
    } catch (problem) { console.log(`  ${agent.name}: ` + t('skill only. ', '只装了 skill。') + problem.message); }
  }
  if (!here.length) console.log(t('  No agent was found here. Run this again after installing one, such as Claude Code, Codex or Cursor.', '  没有找到 agent，装好一个（比如 Claude Code、Codex、Cursor）后再运行一次。'));
  if (empty) console.log(t('Open this in your browser:', '在浏览器里打开：') + `\n  ${pathToFileURL(FIRST).href}`);
}

/** Whether hooks of ours are in the settings of [agent]. */
const hooked = (agent) => quietly(() => ours(readFileSync(join(HOME, agent.settings), 'utf8')), false);
async function uninstall() {
  for (const agent of AGENTS) {
    try {
      for (const skills of [agent.skills, agent.before]) if (skills) await rm(join(HOME, skills, NAME), { recursive: true, force: true });
      if (hooked(agent) && settings(agent, agent.remove)) console.log(`  ${agent.name}: ` + t('removed', '已移除'));
    } catch (problem) { console.log(`  ${agent.name}: ${problem.message}` + (hooked(agent) ? t('. Please take out its hooks that name html-notebook/.program yourself', '。里面带 html-notebook/.program 的钩子，请自己删掉') : '')); }
  }
  if (existsSync(MAIN)) run('stop');
  await rm(PROGRAM, { recursive: true, force: true });
  console.log(t('HTML Notebook is gone. Your pages are still in ', 'HTML Notebook 已卸载，你的页面还在 ') + ROOT);
}

const HELP = `html-notebook install     put it on this computer, or bring it up to date;
                          in English or Chinese with install en, install zh
html-notebook uninstall   take it off; your pages stay
html-notebook check       say what is wrong in any page
html-notebook start       run the background program`;
const what = process.argv[2];
try {
  if (what === 'install') await install();
  else if (what === 'uninstall') await uninstall();
  else if (what === 'check' || what === 'start') {
    if (!existsSync(MAIN)) throw Error('not installed yet: html-notebook install');
    console.log(run(...what === 'check' ? ['all'] : ['start']) || 'Running.');
  } else { console.log(HELP); if (what && !['help', '--help', '-h'].includes(what)) process.exitCode = 1; }
} catch (problem) { console.error(problem.message); process.exitCode = 1; }
