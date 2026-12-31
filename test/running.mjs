// A notebook of its own in a temporary folder, with the program running beside its pages, for whatever is tried in a real browser.
import {execFileSync, spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const from = new URL('../src/', import.meta.url);

/** A folder of pages with the program beside them running, as it does in the background. */
export async function running(pages, env = {}) {
  const place = await fs.mkdtemp(path.join(os.tmpdir(), '页面 ')), root = path.join(place, 'html-notebook'), program = path.join(root, '.program');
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
    server = spawn(process.execPath, [path.join(program, 'notebook.mjs'), 'serve'], {stdio: 'inherit', env: {...process.env, ...env}});
    const listens = async () => fetch(`http://127.0.0.1:${JSON.parse(await fs.readFile(path.join(program, 'server.json'), 'utf8')).port}/edit.js`).then(async it => (await it.text()).includes('export'), () => false);
    for (let i = 0; i < 200 && !await listens(); i++) await new Promise(done => setTimeout(done, 25));
  };
  await serve();
  // Only now, or the check would start one itself.
  const check = () => execFileSync(process.execPath, [path.join(program, 'notebook.mjs')]);
  check();
  return {
    check, root, port, serve, file, put, address: name => pathToFileURL(file(name)).href, says: async name => (await fs.readFile(file(name), 'utf8')).replace('\uFEFF', '').replace('\n<script src=".nav.js"></script>\n', '').replace(/ data-notebook="\d+"/g, ''),
    stop: () => new Promise(done => { if (server.exitCode ?? server.signalCode) done(); else { server.once('exit', done); server.kill(); } }), async close() { await this.stop(); await fs.rm(place, {recursive: true, force: true}); },
  };
}
