// The git of the folder: what it is asked, and how its history begins. keeper.mjs goes on with that.
import { execFile, execFileSync } from 'node:child_process';
import { closeSync, existsSync, fstatSync, openSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROGRAM, quietly, remove, t } from './base.mjs';
import { BAR, ENTRY } from './pages.mjs';

export const HALF = 30 * 60_000, NAME = ['-c', 'user.name=Packup', '-c', 'user.email=packup@localhost', '-c', 'commit.gpgSign=false'];
const GIT = ['-c', 'safe.directory=*', '-c', 'core.quotePath=false', '-c', 'core.autocrlf=false'], how = { maxBuffer: 1 << 28, windowsHide: true };
/** Why git has not done it: the first line of what it [said], unless that only warns. */
const why = (said) => `${said ?? ''}`.split('\n').find((it) => it.trim() && !/^(warning|hint):/.test(it))?.trim();
export function git(root, words, input = '') {
  try { return execFileSync('git', [...GIT, '-C', root, ...words], { ...how, input, stdio: 'pipe' }); } catch (problem) { throw Error(why(problem.stderr) ?? problem.message); }
}
/** The same, while all else goes on. */
export const run = (root, words, input = '') => new Promise((done, fail) => {
  execFile('git', [...GIT, '-c', 'core.fileMode=false', '-c', 'core.longPaths=true', '-C', root, ...words], { ...how, encoding: 'buffer', env: { ...process.env, LC_ALL: 'C' } },
    (problem, said, wrong) => problem ? fail(Error(why(wrong) ?? problem.message)) : done(said)).stdin.on('error', () => {}).end(input);
});
/** Each of the files that `cat-file --batch` has [said] one after the other. */
export function contents(said) {
  const all = [];
  for (let at = 0; at < said.length;) {
    const from = said.indexOf(10, at) + 1, end = from + +said.toString('latin1', at, from).split(' ')[2];
    all.push(said.subarray(from, end));
    at = end + 1;
  }
  return all;
}

/** Whether what lies at [place] is not kept: a video would be, anew and as a whole, each time it changes, and with one that nobody else may read now nothing would. */
export function leftOut(root, place) {
  let file;
  try { return fstatSync(file = openSync(join(root, place))).size > 10 * 1024 * 1024; } catch { return existsSync(join(root, place)); } finally { quietly(() => closeSync(file)); }
}
/** One that was ended midway has left it behind, and with it there git would never write again. Whether somebody is at it still. */
export function locked(root) {
  const lock = join(root, '.git', 'index.lock'), since = quietly(() => statSync(lock).mtimeMs);
  if (Date.now() - since > HALF) remove(lock);
  return existsSync(lock);
}
/** Begins the history with everything that is there, unless it has begun. */
export async function begin(root) {
  const ignored = join(root, '.gitignore'), begun = () => run(root, ['rev-parse', '-q', '--verify', 'HEAD']).then(() => true, () => false);
  if (!existsSync(ignored)) writeFileSync(ignored, [BAR, `/${ENTRY}`, '.*.tmp', `/${PROGRAM}/`, ''].join('\n'));
  for (let tries = 0; ; tries++) try {
    if (!existsSync(join(root, '.git', 'HEAD'))) await run(root, ['init', '-q']);
    if (await begun()) return;
    locked(root);
    // Nor what has a git of its own.
    const left = (await run(root, ['ls-files', '-z', '-o', '--exclude-standard'])).toString().split('\0').filter((it) => it.endsWith('/') || it && leftOut(root, it));
    await run(root, ['add', '-A', '--pathspec-from-file=-', '--pathspec-file-nul'], ['.', ...left.map((it) => ':(exclude,literal)' + it)].join('\0'));
    // Another conversation has begun it by now, and may have checked the pages since: what that has changed belongs to the next entry.
    if (await begun()) return void await run(root, ['reset', '-q']);
    await run(root, [...NAME, 'commit', '-q', '-m', t('snapshot', '快照')]);
    return;
  } catch (problem) {
    // Another conversation that began at the same moment may be at it, or have done it: a little later there is nothing left to do.
    if (tries < 5) await new Promise((done) => setTimeout(done, 200));
    else if (locked(root)) return;
    else throw problem;
  }
}
