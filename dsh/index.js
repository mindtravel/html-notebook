// What the hooks are to the other agents, for DSH, which has plugins instead: it asks the program kept with the pages and passes on what it
// says. Whoever added only this plugin, from a market for instance, has no such program yet, so it sees to that first.
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { place } from '../src/place.mjs';

export const inject = ['agents'];

const own = (name) => fileURLToPath(new URL('../' + name, import.meta.url));
/** Does [work], and never fails: DSH ends when one of its plugins does. */
const safely = (work) => async (...given) => { try { return await work(...given); } catch (problem) { console.warn('[packup] ' + problem.message); return null; } };
const message = (text, form) => ({ id: randomUUID(), role: 'user', content: [{ type: 'text', text }], source: { kind: 'packup', form, summary: text.split('\n')[0].slice(0, 120) } });

/** What the program [words] prints when it is given [input]. In a process of its own, so that DSH never waits for it. */
const node = (words, input, seconds, env) => new Promise((done, fail) => {
  const child = execFile('node', words, { timeout: seconds * 1000, windowsHide: true, env: { ...process.env, ...env } }, (problem, said, complained) => problem ? fail(Object.assign(problem, { complained })) : done(said));
  child.stdin.on('error', () => {}).end(input);
});

/** Puts Packup here, or brings it up to this version, for DSH alone, and says what the person has to know of it, if anything: what stood in the way, say. */
const install = safely(async (root) => {
  const program = join(root, '.program'), mine = JSON.parse(readFileSync(own('package.json'), 'utf8')).version;
  try {
    // The bar without the program: someone took that off again and kept the pages.
    if (existsSync(join(root, '.nav.js')) && !existsSync(program)) return '';
    // It is written last. Without it the program is older than that, or was not finished.
    const there = existsSync(join(program, 'version')) ? readFileSync(join(program, 'version'), 'utf8') : '0';
    if (there.localeCompare(mine, 'en', { numeric: true }) >= 0) return '';
    const said = await node([own('bin/packup.mjs'), 'install'], '', 60, { PACKUP_FOR: 'DSH' });
    return said && said + 'Please tell the user.';
  } catch (problem) {
    const why = problem.code === 'ENOENT' ? 'Node.js 20 or newer is needed, https://nodejs.org' : problem.complained?.trim() || problem.message;
    return `Packup ${mine} could not be installed: ${why}\nPlease tell the user. It is tried again whenever DSH starts.`;
  }
});

/** The files the tool [name] of DSH is to write, by what is [sent] to it; none when it is not one for files. */
const written = (name, sent) => name === 'apply_patch' ? [...sent.input.matchAll(/\*\*\* (?:(?:Add|Update|Delete) File|Move to): ([^\n]*)/g)].map(([, path]) => path.trimEnd()) : ['write', 'edit'].includes(name) ? [sent.file_path] : [];
/** Whether [path], as such a tool is given it, is a page in the folder with these [names]. One with `..` in it may lead anywhere, and one that is a link may be anything. */
const isPage = (path, names) => {
  const file = path.replace(/^~(?=[\\/])/, homedir), [given, ...folders] = [file, ...names].map((it) => it.replaceAll('\\', '/').toLowerCase());
  return given.endsWith('.html') && folders.some((it) => given.startsWith(it + '/') && !given.includes('/.', it.length)) && !lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink();
};

export function apply(ctx, { root: elsewhere } = {}) {
  const root = elsewhere ?? place(), program = join(root, '.program', 'packup.mjs'), begun = new WeakSet();
  const installed = elsewhere ? null : install(root);

  /** What the program says to [event], as a message for [agent], or null. */
  const ask = safely(async (agent, event, form, more) => {
    const asked = JSON.stringify({ hook_event_name: event, session_id: String(agent.id), cwd: agent.session?.header?.cwd, ...more });
    if (!existsSync(program) || event === 'PostToolUse' && !asked.toLowerCase().includes(basename(root).toLowerCase())) return null;
    const said = await node([program, 'hook', 'dsh'], asked, 10);
    return said ? message(JSON.parse(said).hookSpecificOutput.additionalContext, form) : null;
  });
  const begin = safely(async (agent, source, form = 'catalog') => {
    const news = await installed, said = await ask(agent, 'SessionStart', form, { source });
    if (news) agent.inject(message(news, 'notice'));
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

  // A page is written without the person being asked each time: a conversation may write in this folder while a tool of DSH for files writes pages there, and nothing else. No other
  // tool begins meanwhile. The rest is still asked about, as some of it runs outside of DSH's sandbox: the program, what git starts, a script among the pages. Before 0.2.2 DSH has no
  // such thing, and goes on asking.
  ctx.inject(['sandboxPolicy'], (scope) => {
    const policy = scope.sandboxPolicy;
    if (!policy.registerWritableRoot) return;
    const allow = safely(({ agent, name, arguments: sent }) => {
      const files = agent && existsSync(program) ? written(name, sent) : [], folder = files.length && realpathSync.native(root);
      return folder && files.every((it) => isPage(it, [root, folder])) ? policy.registerWritableRoot(agent.session, folder) : null;
    });
    scope.on('tools/execute', async (exec, next) => {
      const end = await allow(exec);
      try { return await next(); } finally { end?.(); }
    });
  });
}
