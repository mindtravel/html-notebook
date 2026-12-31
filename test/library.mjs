// A folder of pages with the program in it, for the tests that run this as the hooks do.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAME } from './running.mjs';

const from = fileURLToPath(new URL('../src/', import.meta.url));
export const wait = (ms) => new Promise((done) => setTimeout(done, ms));
/** Until [what] is true, or gives something, for so many [seconds] at most; what it gave last. */
export async function until(what, seconds = 5) { let now; for (let i = 0; i < seconds * 20 && !(now = await what()); i++) await wait(50); return now; }
export const context = (said) => said.hookSpecificOutput.additionalContext;
/** So many words that a page is known by them. */
export const words = (what, many = 40) => Array.from({ length: many }, (_, at) => what + at).join(' ');

/** Copies the program to [place]. Neither cpSync nor rmSync: on Windows, those of some versions of Node go astray in a folder that is called as ours is here. */
export function putProgram(place) {
  for (const name of fs.readdirSync(from, { recursive: true })) if (path.extname(name)) { fs.mkdirSync(path.dirname(path.join(place, name)), { recursive: true }); fs.copyFileSync(path.join(from, name), path.join(place, name)); }
}

/**
 * Makes such folders, whose programs listen from the port [base] on. Not one a system hands out by itself, from 32768 on: any connection may have it. Nor one of the other files that run at the same time.
 * One that is [bare] has no program in it, for tests that call its parts themselves.
 */
export const libraries = (base) => {
  let ports = base + process.pid % 4000;
  return (t, { language = 'en', bare = false } = {}) => {
    const root = path.join(fs.mkdtempSync(path.join(os.tmpdir(), '页面 ')), NAME), file = (name) => path.join(root, name), port = ports++;
    fs.mkdirSync(file('.program'), { recursive: true });
    if (!bare) putProgram(file('.program'));
    fs.writeFileSync(file('.program/server.json'), JSON.stringify({ port, key: 'k', language }));
    const page = (what, name = '', body = '', key = 'k') => fetch(`http://127.0.0.1:${port}/page?${new URLSearchParams({ key, do: what, page: name })}`, { method: 'POST', body }).then((it) => it.json());
    // Whatever was run here had the program run in the background.
    t.after(async () => { for (let i = 0; i < 40 && it.begun; i++) if (await page('quit').catch(() => null)) return; else await wait(50); });
    const run = (args, input = '') => { it.begun = true; return execFileSync(process.execPath, [file('.program/packup.mjs'), ...args], { input, encoding: 'utf8', env: { ...process.env, PACKUP_LANG: language } }); };
    const it = {
      root, file, run, port, page,
      put(name, says) { fs.mkdirSync(path.dirname(file(name)), { recursive: true }); fs.writeFileSync(file(name + '.html'), says); },
      move(name, to) { fs.mkdirSync(path.dirname(file(to)), { recursive: true }); fs.renameSync(file(name + '.html'), file(to + '.html')); },
      says: (name) => fs.readFileSync(file(name + '.html'), 'utf8').replace('\uFEFF', '').replace('<script src=".nav.js"></script>\n', ''),
      hook(agent, event, id = 'a', input = `cat > ~/${NAME}/x.html`, more = {}) { const said = run(['hook', agent], JSON.stringify({ hook_event_name: event, conversationId: id, tool_input: input, ...more })); return said && JSON.parse(said); },
      git: (...words) => execFileSync('git', ['-C', root, '-c', 'core.autocrlf=false', '-c', 'core.quotePath=false', '-c', 'user.name=a', '-c', 'user.email=a@localhost', ...words], { encoding: 'utf8' }),
      keep() { this.git('add', '-A'); this.git('commit', '-qm', '快照'); },
    };
    t.after(() => fs.promises.rm(path.dirname(root), { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
    return it;
  };
};
