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
/** The one agent to install it for, when that agent's plugin does so. */
const ONLY = process.env.HTML_NOTEBOOK_FOR;
/** How it was installed before. */
let before = {};
try { before = JSON.parse(readFileSync(join(PROGRAM, 'server.json'), 'utf8')); } catch { /* It was not. */ }
/** `install en` or `install zh`; otherwise as before, or as this computer speaks. */
const LANGUAGE = ['en', 'zh'].find((it) => (process.argv[3] ?? before.language ?? process.env.HTML_NOTEBOOK_LANG ?? Intl.DateTimeFormat().resolvedOptions().locale).startsWith(it)) ?? 'en';
// So does the program itself, of which some parts are used here: it is asked in which language only once, when it is loaded.
process.env.HTML_NOTEBOOK_LANG = LANGUAGE;
const [{ atHome, quietly, t }, { AGENTS, isMap, ours }, { show }] = await Promise.all(['base', 'agents', 'browser'].map((it) => import(`../src/${it}.mjs`)));

const quote = (path) => `"${path.replaceAll('\\', '/')}"`;
// On Windows a command that begins with a quote is taken apart by cmd.exe, so there Node is found by its name. Elsewhere an app may not know
// where Node is, so it is told: where it is now, and where it usually is, for when an update has taken that away.
const NODE = process.platform === 'win32' ? 'node' : `PATH=${quote(dirname(process.execPath) + ':$PATH:/opt/homebrew/bin:/usr/local/bin')} node`;
const hook = (id) => ({ type: 'command', command: `${NODE} ${quote(MAIN)} hook ${id}`, timeout: 10 });

/** Where [path] in the person's home really is, links followed. */
const real = (path) => quietly(() => realpathSync(join(HOME, path)), join(HOME, path));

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

const FIRST = join(ROOT, t('Welcome', '欢迎') + '.html');

async function install() {
  if (process.argv[3] && LANGUAGE !== process.argv[3]) throw Error(`html-notebook install en, or html-notebook install zh`);
  if (+process.versions.node.split('.')[0] < 20) throw Error(t(`Node 20 or newer is needed, this is ${process.version}`, `需要 Node 20 以上，现在是 ${process.version}`));
  try { execFileSync('git', ['--version'], { stdio: 'ignore', windowsHide: true }); } catch { throw Error(t('git is needed, for the history of your pages: https://git-scm.com', '需要 git，用来保留页面的历史版本：https://git-scm.com')); }
  const empty = !existsSync(ROOT) || !readdirSync(ROOT).some((it) => !it.startsWith('.'));
  mkdirSync(PROGRAM, { recursive: true });
  // What an agent runs comes last: until then it is the old one, and from then on all is there that it needs.
  await cp(join(HERE, 'src'), PROGRAM, { recursive: true, filter: (it) => !it.endsWith('notebook.mjs') });
  copyFileSync(join(HERE, 'src', 'notebook.mjs'), MAIN);
  writeFileSync(join(PROGRAM, 'server.json'), JSON.stringify({ ...before, language: LANGUAGE }));
  // Both languages are in it: [[中文|English]].
  if (empty) writeFileSync(FIRST, readFileSync(join(HERE, 'locale', 'welcome.html'), 'utf8').replace(/\[\[(.*?)\|(.*?)\]\]/g, (_, zh, en) => t(en, zh)));
  run();
  run('start');
  console.log(t('Your notebook: ', '你的笔记本：') + ROOT);
  // Those that have the skill already get the one that goes with this program, whoever installs it.
  const here = AGENTS.filter((it) => ONLY ? it.name === ONLY || existsSync(join(HOME, it.skills, NAME)) : it.home.some((folder) => existsSync(join(HOME, folder))));
  for (const agent of here) {
    // One that cannot be written to does not stand in the way of the others.
    try {
      mkdirSync(join(HOME, agent.skills, NAME), { recursive: true });
      copyFileSync(join(HERE, 'skill', t('SKILL.md', 'SKILL.zh-CN.md')), join(HOME, agent.skills, NAME, 'SKILL.md'));
      // Unless a link makes it the one just written, or that of another agent.
      if (agent.before && !AGENTS.some((it) => real(join(it.skills, NAME)) === real(join(agent.before, NAME)))) await rm(join(HOME, agent.before, NAME), { recursive: true, force: true });
    } catch (problem) { console.log(`  ${agent.name}: ` + t('not installed. ', '没装上。') + problem.message); continue; }
    if (ONLY) continue;
    try {
      if (!existsSync(join(HOME, agent.within ?? ''))) throw Error(t(`There is no ~/${agent.within} for its hooks`, `没有 ~/${agent.within}，钩子没处放`));
      const fresh = !agent.settings || settings(agent, (all) => { agent.remove(all); agent.add(all, hook(agent.id)); });
      console.log(`  ${agent.name}: ` + t('ready', '好了') + (fresh && agent.then ? t(', once you ', '，还差一步：') + agent.then : ''));
    } catch (problem) { console.log(`  ${agent.name}: ` + t('skill only. ', '只装了 skill。') + problem.message); }
  }
  // For the plugin of DSH, which has it done again when this is missing or older than itself.
  writeFileSync(join(PROGRAM, 'version'), JSON.parse(readFileSync(join(HERE, 'package.json'), 'utf8')).version);
  if (!here.length) console.log(t('  No agent was found here. Run this again after installing one, such as Claude Code, Codex or Cursor.', '  没有找到 agent，装好一个（比如 Claude Code、Codex、Cursor）后再运行一次。'));
  if (!empty) return;
  console.log(t('Open this in your browser:', '在浏览器里打开：') + `\n  ${pathToFileURL(FIRST).href}`);
  // Whoever has an agent install this does not see what it prints. Not for a copy to try something out.
  if (atHome(ROOT)) show(FIRST);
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
