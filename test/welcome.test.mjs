// The welcome page as somebody gets it who installs this, in either language, in a real browser.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, {after, before} from 'node:test';
import {fileURLToPath, pathToFileURL} from 'node:url';
import * as playwright from 'playwright';

const cli = fileURLToPath(new URL('../bin/packup.mjs', import.meta.url)), BAR = '<script src=".nav.js"></script>\n';
let browser;
before(async () => { browser = await playwright[process.env.BROWSER ?? 'chromium'].launch({executablePath: process.env.CHROME}); });
after(() => browser.close());

const LANGUAGES = {
  English: {code: 'en', title: 'Let’s get started', edit: 'Edit', done: 'Done', fine: /^No problems/, sentences: [
    'Organize my projects, memories, and habits into Packup — one folder per project. Show me the plan first and wait for my approval before writing. Do not touch my original files.',
    'Back up my Packup to a private GitHub repository.',
  ]},
  Chinese: {code: 'zh', title: '现在开始吧', edit: '编辑', done: '完成', fine: /^没有问题/, sentences: [
    '用 Packup 把我的项目、记忆和习惯整理进来，一个项目一个文件夹。先列清单给我看，我同意后再写，原件不动。',
    '把我的 Packup 备份到 GitHub 私有仓库。',
  ]},
};

/** Installs it in a home made up for it: the page lies there with its bar, and the program runs beside it. */
async function installed(language) {
  const home = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), '张三 '))), folder = path.join(home, 'packup'), env = {...process.env, HOME: home, USERPROFILE: home, PACKUP_LANG: language};
  const run = (...what) => execFileSync(process.execPath, [cli, ...what], {env, encoding: 'utf8'});
  const free = http.createServer();
  await new Promise(done => free.listen(0, '127.0.0.1', done));
  const {port} = free.address();
  await new Promise(done => free.close(done));
  // A port of its own, so that the one on this computer is not disturbed.
  await fs.mkdir(path.join(folder, '.program'), {recursive: true});
  await fs.writeFile(path.join(folder, '.program/server.json'), JSON.stringify({port, key: 'k'}));
  const address = run('install').trim().split(/\s+/).at(-1), file = fileURLToPath(address);
  return {address, file, port, check: () => run('check'), says: () => fs.readFile(file, 'utf8'), async close() { run('uninstall'); await fs.rm(home, {recursive: true, force: true, maxRetries: 20, retryDelay: 100}); }};
}

/** Goes from the first screen to the last as a person does, by the button that comes at the end of each, and presses the two buttons there. */
async function through(address, {width, still = false, old = false}, host) {
  const context = await browser.newContext({viewport: {width, height: 827}, reducedMotion: still ? 'reduce' : 'no-preference'}), page = await context.newPage(), wrong = [];
  page.on('pageerror', failure => wrong.push(failure.message));
  page.on('console', message => { if (message.type() === 'error') wrong.push(message.text()); });
  page.on('request', request => { const to = new URL(request.url()); if (!['file:', 'data:'].includes(to.protocol) && to.host !== host) wrong.push('asks for ' + to); });
  // What is copied is only written down here. A browser without the newer way takes the older one.
  await page.addInitScript(old => {
    window.took = [];
    Object.defineProperty(navigator, 'clipboard', {value: old ? undefined : {writeText: async text => { window.took.push(text); }}});
    document.execCommand = () => window.took.push(document.activeElement.value);
  }, old);
  // The time goes by as fast as it can be drawn.
  await page.clock.install({time: 0});
  await page.goto(address);
  await page.clock.pauseAt(60_000);
  const look = () => page.evaluate(() => {
    const screen = document.querySelector('.screen.on'), seen = it => it.checkVisibility({opacityProperty: true, visibilityProperty: true}), next = screen.querySelector('.next');
    const outside = [...screen.querySelectorAll('.say, .quote, .copy, .tool')].filter(it => seen(it) && (it.getBoundingClientRect().left < 0 || it.getBoundingClientRect().right > innerWidth)).map(it => it.textContent);
    return {number: Number(document.documentElement.dataset.step), wide: document.documentElement.scrollWidth, outside, ready: next ? seen(next) : seen(screen.querySelector('.more'))};
  });
  for (let number = 1; number <= 8; number++) {
    let now;
    for (let second = 0; !(now = await look()).ready; second++) {
      assert.deepEqual([now.number, now.wide, now.outside], [number, width, []]);
      assert.ok(second < 40, `screen ${number} comes to its end`);
      await page.clock.runFor(1000);
    }
    assert.deepEqual([now.number, now.wide, now.outside], [number, width, []]);
    if (number < 8) await page.locator('.screen.on .next button').click();
  }
  await page.locator('.screen.on .copy').click();
  await page.locator('.screen.on .tool').click();
  const took = await page.evaluate(() => window.took);
  await context.close();
  return {took, wrong};
}

for (const [language, {code, title, edit, done, fine, sentences}] of Object.entries(LANGUAGES)) {
  test(`the welcome page in ${language} plays to its end and gives the two sentences to copy`, async () => {
    const it = await installed(code);
    try {
      const all = {took: sentences, wrong: []}, host = '127.0.0.1:' + it.port;
      assert.deepEqual(await Promise.all([876, 388].map(width => through(it.address, {width}, host))), [all, all]);
      // Somebody who got only the file has no bar.
      const alone = path.join(path.dirname(it.file), '.alone.html');
      await fs.writeFile(alone, (await it.says()).replace(BAR, ''));
      assert.deepEqual(await through(pathToFileURL(alone).href, {width: 876, still: true, old: true}), all, 'also where nothing may move and there is no bar');
    } finally { await it.close(); }
  });

  test(`what is typed in the welcome page in ${language} is all that is new in it`, async () => {
    const it = await installed(code);
    try {
      const was = await it.says(), page = await browser.newPage({viewport: {width: 876, height: 827}});
      assert.equal(was.split(title + '</b>').length, 2);
      await page.goto(it.address + '#s8');
      await page.getByRole('button', {name: edit, exact: true}).click();
      await page.frameLocator('iframe').locator('.say b', {hasText: title}).click();
      await page.keyboard.press('End');
      await page.keyboard.type(' now');
      const loaded = page.waitForEvent('load');
      await page.getByRole('button', {name: done, exact: true}).click();
      await loaded;
      assert.equal(await it.says(), was.replace(title + '</b>', title + ' now</b>'));
      await page.locator('.screen.on .copy').waitFor();
      assert.match(it.check(), fine);
      await page.close();
    } finally { await it.close(); }
  });
}
