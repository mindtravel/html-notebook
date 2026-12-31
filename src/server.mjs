// The program in the background: it listens for the pages in a browser, on this computer only, and is there whenever somebody works with them.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { called, config, HERE, leading, NODE, programAt, quietly, setPort, writeConfig, zh } from './base.mjs';
import { atHome } from './place.mjs';
import { fileIn, typeOf } from './addresses.mjs';
import { BAR, findPages, LOOK, writeBars } from './pages.mjs';
import { check } from './check.mjs';
import { watch, wrote } from './keeper.mjs';
import { begin, body, handle, STALE } from './browser.mjs';

const LOGIN = ['HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'Packup'];
const reg = (what, ...words) => execFileSync('reg.exe', [what, ...LOGIN, ...words], { stdio: 'ignore', windowsHide: true });
/** [what] of this program as a command of its own on Windows, without a window. */
const command = (what) => `conhost.exe --headless "${NODE}" "${join(HERE, 'packup.mjs')}" ${what}`;
/** Has Windows start it too whenever the person logs in. Whoever takes it out there is not overruled. */
function login(root) {
  // Only the person's own pages: a copy to try something out is not started for ever.
  if (process.platform !== 'win32' || !atHome(root)) return;
  const entry = command('start'), now = config(root);
  if (now.login === entry) return;
  // This fails when it was taken out.
  if (now.login) reg('query');
  reg('add', '/t', 'REG_SZ', '/d', entry, '/f');
  writeConfig(root, { ...now, login: entry });
}
/** Which program this is: another one takes its place. */
const version = () => createHash('sha256').update([...readdirSync(HERE).filter((it) => /\.(m?js|html)$/.test(it)).sort(), 'katex/katex.cjs'].map((it) => readFileSync(join(HERE, it), 'utf8')).join('\0') + zh).digest('hex');

/** What the program in the background, or whoever else listens there, answers to [what] when it is told [more]. */
async function ask(root, what, more) {
  // Unlike one of `AbortSignal`, this timer keeps the command going until there is an answer: in Node 20 nothing else does where the other one hangs up at once.
  const { port, key } = config(root), late = new AbortController(), timer = setTimeout(() => late.abort(), 2000);
  try { return await (await fetch(programAt(port, 'page', { key, do: what }), { method: 'POST', body: more && JSON.stringify(more), signal: late.signal })).json(); } finally { clearTimeout(timer); }
}

/** Has the program run in the background, unless it does. One that does is told which pages an agent has [written]. */
export async function wake(root, written) {
  const there = await ask(root, 'who', written).catch((problem) => problem);
  // Not in the sandbox of an agent, where not even asking is possible: one that runs in there is of no use to the pages.
  if (there?.version === quietly(version) || ['EPERM', 'EACCES', 'ENETUNREACH'].includes(there?.cause?.code)) return;
  const how = { stdio: 'ignore', windowsHide: true, cwd: tmpdir() };
  // On Windows an agent may end all its commands have started. What the system is asked to start does not belong to them.
  if (process.platform === 'win32') try {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'exit (Invoke-CimMethod -ErrorAction Stop -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $env:RUN }).ReturnValue'],
      { ...how, timeout: 5000, env: { ...process.env, RUN: command('serve') } });
    return;
  } catch { /* Not allowed here: then as elsewhere. */ }
  quietly(() => spawn(NODE, [join(HERE, 'packup.mjs'), 'serve'], { ...how, detached: true }).on('error', () => {}).unref());
}

/** Has it run from now on, whoever asked first. */
export async function launch(root) { quietly(() => login(root)); await wake(root); }
export async function start(root) {
  // The bars say where it listens, and are of this version.
  quietly(() => check(root));
  await launch(root);
}
/** Ends it, and that it starts with Windows. */
export async function stop(root) {
  await ask(root, 'quit').catch(() => {});
  if (config(root).login) quietly(() => reg('delete', '/f'));
}

/** What a page that is written in is given: this program's own files that run in there. */
const SCRIPTS = ['/edit.js', '/html.mjs', '/names.mjs'];
/** Answers one request: of a page, which shows the key, or for what every page is written in with. */
async function respond(root, server, request, reply) {
  const { port, key } = config(root), url = new URL(request.url, 'http://here'), host = request.headers.host;
  // Whoever shows the key may read the answer, wherever that page comes from: one opened as a file has no address of its own to be known by.
  const say = (status, words, type = 'application/json; charset=utf-8') => reply.writeHead(status, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }).end(words);
  if (host !== `127.0.0.1:${port}`) return say(403, '{}');
  if (request.method === 'POST' && url.pathname === '/page') {
    // What a page sends is read as plain text, for which a browser does not ask first.
    if (url.searchParams.get('key') !== key) return say(403, JSON.stringify({ says: STALE }));
    const what = url.searchParams.get('do');
    if (what === 'who') {
      const { id, who, pages } = JSON.parse(await body(request) || '{}');
      if (pages) wrote(root, pages, id, who);
      return say(200, JSON.stringify({ version: server.version }));
    }
    if (what === 'quit') { say(200, '{}'); server.close(); server.closeAllConnections(); return; }
    let answer;
    try { answer = await handle(root, what, url.searchParams.get('page') ?? '', await body(request)); } catch (problem) { answer = { says: problem.message }; }
    return say(200, JSON.stringify(answer));
  }
  if (request.method === 'GET' && SCRIPTS.includes(url.pathname)) return say(200, readFileSync(join(HERE, url.pathname)), typeOf(url.pathname));
  // A page and what it shows, for an app that opens no files itself. The key is in the address, and with it in all the page leads to.
  const names = quietly(() => url.pathname.split('/').map(decodeURIComponent), []);
  if (request.method === 'GET' && names[1] === key) {
    const name = names.slice(leading(names, called(root))).join('/'), hidden = name.split(/[/\\]/).filter((it) => it.startsWith('.'));
    const file = hidden.every((it) => it === BAR || LOOK.test(it)) && fileIn(root, name);
    if (file) return say(200, readFileSync(file), typeOf(file));
  }
  say(404, '{}');
}

/** Listens until the computer is shut down, the program is gone, or another one takes its place. */
export async function serve(root) {
  const mine = version();
  begin(mine);
  let { port } = setPort(root);
  const server = createServer((request, reply) => { respond(root, server, request, reply).catch(() => { if (!reply.headersSent) reply.writeHead(500); reply.end(); }); });
  server.version = mine;
  const listen = (at) => new Promise((done) => server.once('error', () => done(false)).listen(at, '127.0.0.1', () => { server.removeAllListeners('error'); done(server.address().port); }));
  let at = await listen(port);
  for (let tries = 0; !at && tries < 20; tries++) {
    const other = await ask(root, 'who').catch(() => null);
    // Whoever else has the port keeps it.
    if (other?.version === undefined && tries > 2) break;
    if (other?.version === mine) return;
    if (other?.version) await ask(root, 'quit').catch(() => {});
    await new Promise((done) => setTimeout(done, 200));
    // One started at the same time may have gone elsewhere already.
    at = await listen(port = config(root).port ?? port);
  }
  at ||= await listen(0);
  // Not where it may not listen at all.
  if (!at) return;
  if (at !== port) { setPort(root, at); writeBars(root, findPages(root)); }
  watch(root);
  setInterval(() => {
    const gone = !existsSync(join(HERE, 'packup.mjs'));
    if (!gone && (config(root).port ?? at) === at) return;
    if (gone && process.platform === 'win32' && quietly(() => atHome(root))) quietly(() => reg('delete', '/f'));
    process.exit();
  }, 60_000).unref();
}
