// What the hooks are to the other agents, for DSH, which has plugins instead: it asks the program kept with the pages and passes on what it
// says. Whoever added only this plugin, from a market for instance, has no such program yet, so it sees to that first.
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const inject = ['agents'];

const own = (name) => fileURLToPath(new URL('../' + name, import.meta.url));
/** Does [work], and never fails: DSH ends when one of its plugins does. */
const safely = (work) => async (...given) => { try { return await work(...given); } catch (problem) { console.warn('[html-notebook] ' + problem.message); return null; } };
const message = (text, form) => ({ id: randomUUID(), role: 'user', content: [{ type: 'text', text }], source: { kind: 'html-notebook', form, summary: text.split('\n')[0].slice(0, 120) } });

/** What the program [words] prints when it is given [input]. In a process of its own, so that DSH never waits for it. */
const node = (words, input, seconds, env) => new Promise((done, fail) => {
  const child = execFile('node', words, { timeout: seconds * 1000, windowsHide: true, env: { ...process.env, ...env } }, (problem, said, complained) => problem ? fail(Object.assign(problem, { complained })) : done(said));
  child.stdin.on('error', () => {}).end(input);
});

/** Puts the notebook here, or brings it up to this version, for DSH alone, and says what stood in the way, if anything did. */
const install = safely(async (root) => {
  const program = join(root, '.program'), mine = JSON.parse(readFileSync(own('package.json'), 'utf8')).version;
  try {
    // Pages without the program: someone took it off again and kept them.
    if (existsSync(root) && !existsSync(program)) return '';
    // It is written last. Without it the program is older than that, or was not finished.
    const there = existsSync(join(program, 'version')) ? readFileSync(join(program, 'version'), 'utf8') : '0';
    if (there.localeCompare(mine, 'en', { numeric: true }) < 0) await node([own('bin/html-notebook.mjs'), 'install'], '', 60, { HTML_NOTEBOOK_FOR: 'DSH' });
    return '';
  } catch (problem) {
    const why = problem.code === 'ENOENT' ? 'Node.js 20 or newer is needed, https://nodejs.org' : problem.complained?.trim() || problem.message;
    return `HTML Notebook ${mine} could not be installed: ${why}\nPlease tell the user. It is tried again whenever DSH starts.`;
  }
});

export function apply(ctx, { root: elsewhere } = {}) {
  const root = elsewhere ?? join(homedir(), 'html-notebook'), program = join(root, '.program', 'notebook.mjs'), begun = new WeakSet();
  const installed = elsewhere ? null : install(root);

  /** What the notebook says to [event], as a message for [agent], or null. */
  const ask = safely(async (agent, event, form, more) => {
    const asked = JSON.stringify({ hook_event_name: event, session_id: String(agent.id), cwd: agent.session?.header?.cwd, ...more });
    if (!existsSync(program) || event === 'PostToolUse' && !asked.includes(basename(root))) return null;
    const said = await node([program, 'hook', 'dsh'], asked, 10);
    return said ? message(JSON.parse(said).hookSpecificOutput.additionalContext, form) : null;
  });
  const begin = safely(async (agent, source, form = 'catalog') => {
    const problem = await installed, said = await ask(agent, 'SessionStart', form, { source });
    if (problem) agent.inject(message(problem, 'notice'));
    if (said) agent.inject(said);
  });
  const once = (agent, source) => { if (begun.has(agent)) return; begun.add(agent); return begin(agent, source); };

  ctx.on('agent/created', ({ agent, source }) => once(agent, source));
  // Those that were open before the plugin was.
  for (const agent of ctx.agents.list()) once(agent, 'resume');
  ctx.on('session/event', (session, event) => {
    const agent = event.type === 'compaction/end' && !event.data?.error && ctx.agents.get(session.id);
    if (agent) return begin(agent, 'compact', 'notice');
  });
  ctx.on('tools/post-execute', async (exec, result, next) => {
    const decision = await next();
    const said = exec.agent && await ask(exec.agent, 'PostToolUse', 'notice', { cwd: exec.host?.cwd ?? exec.agent.session?.header?.cwd, tool_name: exec.name, tool_input: exec.arguments });
    return said ? { ...decision, additionalContexts: [...decision.additionalContexts ?? [], said] } : decision;
  });
}
