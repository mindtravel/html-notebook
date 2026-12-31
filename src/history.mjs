// What was there before: a snapshot of everything now and then.
import { execFileSync } from 'node:child_process';
import { existsSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROGRAM, quietly, remove, t } from './base.mjs';
import { BAR, ENTRY } from './pages.mjs';

const EVERY = 30 * 60_000, BIG = 10 * 1024 * 1024;
export function git(root, words, input = '') {
  try { return execFileSync('git', ['-c', 'safe.directory=*', '-c', 'core.quotePath=false', '-c', 'core.autocrlf=false', '-C', root, ...words], { input, maxBuffer: 1 << 28, stdio: 'pipe', windowsHide: true }); }
  // The first line of what git says to it is why, unless that only warns.
  catch (problem) { throw Error(`${problem.stderr ?? ''}`.split('\n').find((it) => it.trim() && !/^(warning|hint):/.test(it)) ?? problem.message); }
}

/** Keeps everything as it is now, so that all can be brought back, except what is [BIG]: a video would be kept anew as a whole each time it changes, and a hook is given only some seconds. */
export function snapshot(root) {
  const ignored = join(root, '.gitignore'), lock = join(root, '.git', 'index.lock'), due = () => Date.now() - quietly(() => git(root, ['log', '-1', '--format=%ct']), 0) * 1000 >= EVERY;
  if (!existsSync(ignored)) writeFileSync(ignored, [BAR, `/${ENTRY}`, '.*.tmp', `/${PROGRAM}/`, ''].join('\n'));
  for (let tries = 0; ; tries++) try {
    if (!existsSync(join(root, '.git'))) git(root, ['init', '-q']);
    if (!due()) return;
    // One that was ended midway has left it behind, and with it there git would never write again.
    if (quietly(() => Date.now() - statSync(lock).mtimeMs > EVERY)) remove(lock);
    const changed = git(root, ['status', '--porcelain', '-z', '-uall', '--no-renames']).toString().split('\0').filter(Boolean).map((it) => it.slice(3)), big = changed.filter((it) => quietly(() => statSync(join(root, it)).size > BIG));
    if (changed.length === big.length) return;
    git(root, ['add', '-A', '--pathspec-from-file=-', '--pathspec-file-nul'], ['.', ...big.map((it) => ':(exclude,literal)' + it)].join('\0'));
    // Another conversation that began at the same moment may have made it meanwhile.
    if (!due()) return;
    git(root, ['-c', 'user.name=HTML Notebook', '-c', 'user.email=html-notebook@localhost', 'commit', '-q', '-m', t('snapshot', '快照')]);
    return;
  } catch (problem) {
    // Another conversation that began at the same moment may be at it: a little later there is nothing left to do.
    if (tries < 5) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
    else if (existsSync(lock)) return;
    else throw problem;
  }
}
