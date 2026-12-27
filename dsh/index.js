// DSH host plugin for HTML Notebook. The notebook program already knows how to
// check pages and answer hooks; this only connects its hook protocol to DSH.
import { randomUUID } from 'node:crypto';
import { basename, join } from 'node:path';
import { homedir } from 'node:os';
import { statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const DEFAULT_ROOT = join(homedir(), 'html-notebook');
export const inject = ['agents'];
const engines = new Map();

/** Load the installed notebook program, refreshing the module if it was updated. */
async function notebookFor(root) {
  const program = join(root, '.program', 'notebook.mjs');
  const config = join(root, '.program', 'server.json');
  const stamp = [program, config].map((file) => {
    try { const stat = statSync(file); return `${stat.mtimeMs}:${stat.size}`; }
    catch { return 'missing'; }
  }).join('/');
  const cached = engines.get(root);
  if (cached?.stamp === stamp) return cached.module;
  const module = await import(`${pathToFileURL(program).href}?v=${encodeURIComponent(stamp)}`);
  engines.set(root, { stamp, module });
  return module;
}

/** A durable user-role context message, using the public Agent.inject() shape. */
function contextMessage(text, form, summary) {
  return {
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text }],
    source: { kind: 'html-notebook', ...(form ? { form } : {}), ...(summary ? { summary: summary.slice(0, 120) } : {}) },
  };
}

/** The additional context from one notebook hook reply, or an empty string. */
function additionalContext(reply) {
  if (!reply) return '';
  return JSON.parse(reply)?.hookSpecificOutput?.additionalContext ?? '';
}

/**
 * Wire notebook lifecycle hooks into DSH.
 *
 * The bridge deliberately uses only the public DSH service (`ctx.agents`) and
 * public Cordis events. No DSH package needs to be a runtime dependency.
 */
export function apply(ctx, config = {}) {
  const root = config.root || DEFAULT_ROOT;
  const starts = new WeakMap();

  async function run(event, agent, source, toolName, toolInput) {
    const module = await notebookFor(root);
    const payload = {
      hook_event_name: event,
      session_id: String(agent.id),
      ...(source ? { source } : {}),
      ...(toolName ? { tool_name: toolName, tool_input: toolInput } : {}),
    };
    return additionalContext(module.hookReply(root, 'dsh', JSON.stringify(payload)));
  }

  function initialize(agent, source) {
    let pending = starts.get(agent);
    if (pending) return pending;
    pending = (async () => {
      try {
        const said = await run('SessionStart', agent, source);
        if (said) agent.inject(contextMessage(said, 'catalog'));
      } catch (problem) {
        console.warn(`[html-notebook] could not start for ${agent.id}: ${problem?.message ?? problem}`);
      }
    })();
    starts.set(agent, pending);
    return pending;
  }

  // New and resumed sessions receive the notebook folder list before their
  // first admitted step. This is the DSH counterpart of SessionStart.
  ctx.on('agent/created', ({ agent, source }) => initialize(agent, source));

  // Installing or enabling the plugin while sessions are already open should
  // bring those sessions in too. agent.inject() is logged and waits for the
  // next admitted step.
  for (const agent of ctx.agents.list()) void initialize(agent, 'resume');

  // After a tool call that names the notebook, check changed pages and attach
  // the diagnostics as additional context for the next model request. This is
  // awaited by the tools waterfall, so unlike tools/result it cannot race the
  // next model step.
  ctx.on('tools/post-execute', async (exec, result, next) => {
    const decision = await next();
    const agent = exec.agent;
    if (!agent) return decision;
    let searchable;
    try { searchable = JSON.stringify([exec.name, exec.arguments, exec.host?.cwd, agent.session?.header?.cwd]); }
    catch { return decision; }
    if (!String(searchable).toLowerCase().includes(basename(root).toLowerCase())) return decision;
    try {
      const said = await run('PostToolUse', agent, undefined, exec.name, exec.arguments);
      if (!said) return decision;
      return {
        ...decision,
        additionalContexts: [...(decision.additionalContexts ?? []), contextMessage(said, 'notice', said.split('\n')[0])],
      };
    } catch (problem) {
      console.warn(`[html-notebook] could not check a page: ${problem?.message ?? problem}`);
      return decision;
    }
  });

  // DSH compacts in place (a compaction/end session event), not by creating a
  // new Agent. Put the reminder and the current folder list back afterwards.
  ctx.on('session/event', async (session, event) => {
    if (event.type !== 'compaction/end' || event.data?.error) return;
    const agent = ctx.agents.get(session.id);
    if (!agent) return;
    try {
      const said = await run('SessionStart', agent, 'compact');
      if (said) agent.inject(contextMessage(said, 'notice', 'HTML Notebook context restored after compaction'));
    } catch (problem) {
      console.warn(`[html-notebook] could not restore context after compaction: ${problem?.message ?? problem}`);
    }
  });
}
