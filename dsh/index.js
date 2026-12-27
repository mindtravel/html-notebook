// What the hooks are to the other agents, for DSH, which has plugins instead: it asks the program kept with the pages and passes on what it says.
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

export const inject = ['agents'];

export function apply(ctx, { root = join(homedir(), 'html-notebook') } = {}) {
  const program = join(root, '.program', 'notebook.mjs'), begun = new WeakSet();

  /** What the notebook says to [event], as a message for [agent], or null. In a process of its own, so that DSH never waits for it. */
  const ask = (agent, event, form, more) => new Promise((done) => {
    const asked = JSON.stringify({ hook_event_name: event, session_id: String(agent.id), cwd: agent.session?.header?.cwd, ...more });
    if (!existsSync(program) || event === 'PostToolUse' && !asked.includes(basename(root))) return done(null);
    const child = execFile('node', [program, 'hook', 'dsh'], { timeout: 10_000, windowsHide: true }, (problem, said) => {
      if (problem) console.warn('[html-notebook] ' + problem.message);
      if (problem || !said) return done(null);
      const text = JSON.parse(said).hookSpecificOutput.additionalContext;
      done({ id: randomUUID(), role: 'user', content: [{ type: 'text', text }], source: { kind: 'html-notebook', form, summary: text.split('\n')[0].slice(0, 120) } });
    });
    child.stdin.on('error', () => {}).end(asked);
  });
  const begin = async (agent, source, form = 'catalog') => { const said = await ask(agent, 'SessionStart', form, { source }); if (said) agent.inject(said); };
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
