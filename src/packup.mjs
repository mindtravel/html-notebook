// Packup: every page is an HTML file in one folder. This says what is wrong with a page as a compiler would, keeps the bar of
// folders at the top of each, puts the looks of a template beside the pages that name it, and has links follow whatever was moved.
// The hooks of every agent on this computer run the one copy in `.program` of that folder. It needs Node and git and nothing else; what
// a page said before is what git has of it.
// In the background (`start`) it does for a page in the browser what only a program can. A page's address is that of its file. `.open.html#<page>`
// leads to one in Orca, whose browser lets a file lead only to those in its own folder and below.
// This file is the command; what it does lies beside it: check.mjs, hooks.mjs for the agents, server.mjs and browser.mjs for the pages.
import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { HERE, quietly, t } from './base.mjs';
import { check } from './check.mjs';
import { hookReply } from './hooks.mjs';
import { copyOf } from './browser.mjs';
import { serve, start, stop, wake } from './server.mjs';

const [what, agent] = process.argv.slice(2), root = dirname(HERE);
if (what === 'serve') await serve(root);
else if (what === 'start') await start(root);
else if (what === 'stop') await stop(root);
else if (what === 'copy') {
  // Named as it is seen from where the command runs, or from the root.
  const name = agent ?? '', page = [resolve(name.replace(/^~(?=[\\/])/, () => homedir())), join(root, name), join(root, name + '.html')].find((it) => quietly(() => statSync(it).isFile()));
  if (page) console.log(copyOf(page)); else { console.error(t(`There is no page ${name}`, `没有这个页面：${name}`)); process.exitCode = 1; }
} else if (what === 'hook') {
  // One that fails would stand in the way of the agent's own work.
  process.stdout.write(await hookReply(root, agent, quietly(() => readFileSync(0, 'utf8'), '')).catch(() => ''));
} else {
  let says;
  try { says = check(root, { every: what === 'all', told: true }) || t('No problems.', '没有问题。'); } catch (problem) { says = t('Could not check: ', '没能检查：') + problem.message; }
  process.stdout.write(says);
  // Whoever checks has written a page, and someone is about to read it.
  await wake(root);
}
