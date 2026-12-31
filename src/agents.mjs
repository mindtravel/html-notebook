// The agents: where each of them reads its skills, how its settings call this program, and in what form it takes what it is told. All that is known of one stands in its place in the list.
import { t } from './base.mjs';

const WRITES = 'Bash|PowerShell|Write|Edit|MultiEdit', SKILL = 'packup';
/** Whether something in [it] calls this program, wherever that lies, or the one called [name]. */
export const ours = (it, name = SKILL) => JSON.stringify(it ?? null).includes(`/.program/${name}.mjs`);
export const isMap = (it) => !!it && typeof it === 'object' && !Array.isArray(it);
/** Hooks in the form Claude Code began, which most have taken over: a list for each event, named [start] and [after]. Some take the
 * command without a group around it, [flat], and some want the [version] of the form, which has been 1 in all of them. */
const events = ({ matcher, start = 'SessionStart', after = 'PostToolUse', timeout = 10, limit = 'timeout', flat = false, version } = {}) => ({
  add(all, hook) {
    if (version) all.version ??= version;
    all.hooks ??= {};
    // A form that came later: what is not understood is not written to, for the person's own hooks are in there too.
    if (version && all.version !== version || !isMap(all.hooks) || [start, after].some((it) => !Array.isArray(all.hooks[it] ?? []))) throw Error(t('Its hooks are in a form not known here, so they were left as they are', '它的钩子换了格式，没有动它'));
    const { timeout: _, ...one } = hook, entry = { ...one, [limit]: timeout };
    (all.hooks[start] ??= []).push(flat ? entry : { hooks: [entry] });
    (all.hooks[after] ??= []).push(flat ? entry : { ...matcher && { matcher }, hooks: [entry] });
  },
  remove(all, name) {
    if (!isMap(all.hooks)) return;
    for (const [event, groups] of Object.entries(all.hooks)) {
      if (!Array.isArray(groups) || !ours(groups, name)) continue;
      all.hooks[event] = groups.map((it) => !ours(it, name) ? it : Array.isArray(it.hooks) ? { ...it, hooks: it.hooks.filter((one) => !ours(one, name)) } : null).filter((it) => it && (!Array.isArray(it.hooks) || it.hooks.length));
      if (!all.hooks[event].length) delete all.hooks[event];
    }
    if (!Object.keys(all.hooks).length) delete all.hooks;
  },
});
/** What most of them take after an event, which they [called] so. */
export const answer = (says, called) => ({ hookSpecificOutput: { hookEventName: called, additionalContext: says } });
/** The folder of skills that many agents read besides their own, or instead of it. */
const SHARED = '.agents/skills', DEVIN = process.platform === 'win32' ? 'AppData/Roaming/devin' : '.config/devin';
const TRAE = t('see that the two new hooks are on under Settings > Hooks', '在 设置 > Hooks 里确认新加的两个钩子是打开的');
/** Who is here when one of the folders [home] is, where it reads skills, and its settings for hooks, written only when [within] is there.
 * Hooks are only for those that say in their documentation that both the start of a conversation and what follows a tool can tell the
 * agent something: one that got the folders but never the faults would believe its pages are checked. The others are told by the skill
 * to run the check themselves. All folders are those the documentation names, none holds a version.
 * Its hooks call the program with its [id]. One that takes what it is told in another form than most has its own [answer]. */
export const AGENTS = [
  { name: 'Claude Code', id: 'claude', home: ['.claude'], skills: '.claude/skills', settings: '.claude/settings.json', ...events({ matcher: WRITES }) },
  // Its own folder of skills still works, but is called deprecated in its source.
  { name: 'Codex', id: 'codex', home: ['.codex'], skills: SHARED, before: '.codex/skills', settings: '.codex/hooks.json', ...events(), then: t('open Codex, run /hooks and trust the two new ones', '打开 Codex，运行 /hooks，信任新加的两个钩子') },
  // It may only be spoken to before the model's next turn, and always wants an answer.
  { name: 'Antigravity', id: 'gemini', home: ['.gemini/config'], skills: '.gemini/config/skills', settings: '.gemini/config/hooks.json',
    add: (all, hook) => { all[SKILL] = { SessionStart: [hook], PreInvocation: [hook], PostToolUse: [{ matcher: '*', hooks: [hook] }] }; }, remove: (all, name) => { for (const it of Object.keys(all)) if (ours(all[it], name)) delete all[it]; },
    waits: true, answer: (says) => says ? { injectSteps: [{ systemMessage: { systemMessage: says } }] } : {} },
  // Its hooks are a plugin, dsh/index.js, which DSH puts in itself.
  { name: 'DSH', id: 'dsh', home: ['.dsh'], skills: '.dsh/skills', then: t('add mindtravel-packup as a plugin in DSH', '在 DSH 里把 mindtravel-packup 加为插件') },
  { name: 'Cursor', id: 'cursor', home: ['.cursor'], skills: SHARED, settings: '.cursor/hooks.json', ...events({ start: 'sessionStart', after: 'postToolUse', flat: true, version: 1 }), answer: (says, called) => ({ ...answer(says, called), additional_context: says }) },
  // A file of our own among its hooks. The names of the events with a capital have it send the same fields as Claude Code.
  { name: 'VS Code, GitHub Copilot', id: 'copilot', home: ['.copilot', '.vscode'], skills: SHARED, settings: `.copilot/hooks/${SKILL}.json`, within: '.copilot', ...events({ limit: 'timeoutSec', flat: true, version: 1 }), answer: (says, called) => ({ ...answer(says, called), additionalContext: says }) },
  { name: 'Windsurf (Devin Desktop)', id: 'devin', home: [DEVIN, '.codeium/windsurf'], skills: SHARED, settings: DEVIN + '/config.json', within: DEVIN, ...events() },
  // It counts in milliseconds.
  { name: 'Gemini CLI', id: 'gemini-cli', home: ['.gemini/settings.json'], skills: SHARED, settings: '.gemini/settings.json', ...events({ after: 'AfterTool', timeout: 10_000 }) },
  { name: 'Trae', id: 'trae', home: ['.trae'], skills: '.trae/skills', settings: '.trae/hooks.json', ...events(), then: TRAE },
  { name: 'Trae CN', id: 'trae', home: ['.trae-cn'], skills: '.trae-cn/skills', settings: '.trae-cn/hooks.json', ...events(), then: TRAE },
  { name: 'CodeBuddy', id: 'codebuddy', home: ['.codebuddy'], skills: '.codebuddy/skills', settings: '.codebuddy/settings.json', ...events(), then: t('open CodeBuddy, run /hooks and approve the two new ones', '打开 CodeBuddy，运行 /hooks，审核新加的两个钩子') },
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
