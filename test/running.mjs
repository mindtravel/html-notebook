// Pages of their own in a temporary folder, with the program running beside them, for whatever is tried in a real browser.
import {execFileSync, spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const from = new URL('../src/', import.meta.url);

/** What the folder of all pages is called here: as somebody may call it who does not take ours. */
export const NAME = '我的 pages & 笔记';
/** Where the program that listens at [port] shows [file] to an app: by its whole path, as our plugin asks for it in DSH. */
export const shown = (port, key, file) => `http://127.0.0.1:${port}/${[key, ...file.split(path.sep)].filter(Boolean).map(encodeURIComponent).join('/')}`;

// Whatever ends these tests midway: a program that is left behind would keep whoever waits for their last word waiting for ever.
const servers = new Set();
process.on('exit', () => servers.forEach(it => it.kill()));

/** A folder of pages with the program beside them running, as it does in the background. */
export async function running(pages, env = {}) {
  const place = await fs.mkdtemp(path.join(os.tmpdir(), '页面 ')), root = path.join(place, NAME), program = path.join(root, '.program');
  const free = http.createServer();
  await new Promise(done => free.listen(0, '127.0.0.1', done));
  const {port} = free.address();
  await new Promise(done => free.close(done));
  await fs.cp(from, program, {recursive: true});
  await fs.writeFile(path.join(program, 'server.json'), JSON.stringify({port, key: 'k1'}));
  const file = name => path.join(root, name + '.html');
  const put = async (name, text) => { await fs.mkdir(path.dirname(file(name)), {recursive: true}); await fs.writeFile(file(name), '\uFEFF' + text + '\n<script src=".nav.js"></script>\n'); };
  for (const [name, text] of Object.entries(pages)) await put(name, text);
  let server;
  const serve = async () => {
    server = spawn(process.execPath, [path.join(program, 'packup.mjs'), 'serve'], {stdio: 'inherit', env: {...process.env, ...env}});
    servers.add(server);
    const listens = async () => fetch(`http://127.0.0.1:${JSON.parse(await fs.readFile(path.join(program, 'server.json'), 'utf8')).port}/edit.js`).then(async it => (await it.text()).includes('export'), () => false);
    for (let i = 0; i < 200 && !await listens(); i++) await new Promise(done => setTimeout(done, 25));
  };
  await serve();
  // Only now, or the check would start one itself.
  const check = () => execFileSync(process.execPath, [path.join(program, 'packup.mjs')]);
  check();
  return {
    check, root, port, serve, file, put, address: name => pathToFileURL(file(name)).href, shown: name => shown(port, 'k1', file(name)), says: async name => (await fs.readFile(file(name), 'utf8')).replace('\uFEFF', '').replace('\n<script src=".nav.js"></script>\n', '').replace(/ data-packup="\d+"/g, ''),
    stop: () => new Promise(done => { if (server.exitCode ?? server.signalCode) done(); else { server.once('exit', done); server.kill(); } }), async close() { await this.stop(); await fs.rm(place, {recursive: true, force: true}); },
  };
}
