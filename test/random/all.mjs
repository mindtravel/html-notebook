// All random tests side by side, about a minute long. Whatever is wrong is shown with the command that does the very same again.
//   npm run test:random [seed]
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const seed = Number(process.argv[2] ?? Date.now() % 1e6);
/** Each test, how many of it, every one with a seed of its own, and what else it is told. */
const PLAN = [['editor', 4], ['controls', 5], ['stale', 4], ['merge', 2], ['html', 2], ['links', 150, 30], ['links', 20, 20, 'hard']];
const jobs = PLAN.flatMap(([name, many, ...more]) => Array.from({ length: many }, (_, at) => [name, seed + at * 10_000, ...more])), sums = new Map(PLAN.map(([name]) => [name, { runs: 0 }]));
let failed = 0;
console.log(`seed ${seed}`);
const run = ([name, ...words]) => new Promise((done) => {
  const file = fileURLToPath(new URL(name + '.mjs', import.meta.url)), it = spawn(process.execPath, [file, ...words], { timeout: 180_000 });
  let said = '';
  for (const out of [it.stdout, it.stderr]) out.on('data', (some) => { said += some; });
  it.on('close', (code) => {
    const sum = sums.get(name), last = said.trimEnd().split('\n').at(-1);
    sum.runs++;
    if (code !== 0) { failed++; console.log(`\n==== node ${relative('', file)} ${words.join(' ')}\n${said.slice(0, 6000)}`); }
    if (last.startsWith('{')) for (const [what, many] of Object.entries(JSON.parse(last))) if (what !== 'seed') sum[what] = (sum[what] ?? 0) + (Array.isArray(many) ? many.length : Number(many));
    done();
  });
});
await Promise.all(Array.from({ length: availableParallelism() }, async () => { while (jobs.length) await run(jobs.shift()); }));
for (const [name, sum] of sums) console.log(`${name}: ${Object.entries(sum).map(([what, many]) => `${many} ${what}`).join(', ')}`);
console.log(failed ? `${failed} failed` : 'nothing wrong');
process.exitCode = failed ? 1 : 0;
