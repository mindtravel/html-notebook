// Who has changed what: what the program in the background commits, under whose name, and what an agent is told of it.
import assert from 'node:assert/strict';
import childProcess, { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { context, libraries, until, words } from './library.mjs';
import { NAME } from './running.mjs';

process.env.PACKUP_LANG = 'en';
const { changed } = await import('../src/changes.mjs'), { check } = await import('../src/check.mjs'), { first, keep, news, watch, wrote } = await import('../src/keeper.mjs');
const library = libraries(16000), { now } = Date, MINUTE = 60_000;
/** How far the clock is ahead. */
let ahead = 0;
Date.now = () => now() + ahead;
/** When something is written: never two at once. */
let last = 0;
const moment = () => last = Math.max(Date.now(), last + 1);

/** A folder with these [pages], whose history has begun, and what the person and agents do there. */
async function folder(t, pages = {}) {
  ahead = last = 0;
  const it = library(t, { bare: true }), from = Date.now(), { root } = it;
  Object.assign(it, {
    person(name, says) { it.put(name, says); wrote(root, [[name + '.html', moment()]]); },
    agent(id, name, says, who = 'Claude Code') { it.put(name, says); it.claim(id, [name], who); },
    /** The agent [who] says in the conversation [id] that it has written these pages, or moved them or taken them away. */
    claim: (id, names, who = 'Claude Code') => wrote(root, names.map((name) => [name + '.html', moment()]), id, who),
    remove: (name) => fs.unlinkSync(it.file(name + '.html')),
    add(name, says = name) { fs.mkdirSync(path.dirname(it.file(name)), { recursive: true }); fs.writeFileSync(it.file(name), says); },
    keep: () => keep(root),
    /** The entries, the last one first: who, and what it is called. */
    log: () => it.git('log', '--format=%an: %s').trim().split('\n'),
    /** What is in the last entry. */
    files: () => it.git('show', '--format=', '--name-status', '--no-renames').trim().split('\n').map((one) => one.replace('\t', ' ')),
    /** What is in none yet. */
    left: () => it.git('status', '--porcelain', '-uall').split('\n').map((one) => one.trim()).filter(Boolean),
    /** What the conversation [id] is told, which was here last [since] then. */
    told: (id, since = from, back = []) => news(root, id, since, back).split('\n').filter(Boolean),
  });
  // They were written a while ago: git goes by the second when it looks whether a file is another one.
  for (const [name, says] of Object.entries(pages)) { it.put(name, says); fs.utimesSync(it.file(name + '.html'), from / 1000 - 10, from / 1000 - 10); }
  check(root);
  assert.equal(await first(root), '');
  return it;
}

test('each who has written something has an entry with the pages it is about, and what the program changes itself goes along', async (t) => {
  const it = await folder(t, { Box: '<input type="checkbox" data-notebook="1">', 'Work/Week': '<p>Meet on Monday.</p>\n<p>Write on Tuesday.</p>', 'Work/Plan': '<p>One</p>', 'Books/List': `<p>${words('book')}</p>`, Index: '<p>All of it: <a href="Books/List.html">books</a></p>' });
  assert.deepEqual(it.log(), ['Packup: snapshot']);
  it.person('Work/Week', '<p>Meet on Friday.</p>\n<p>Write on Tuesday.</p>');
  it.person('Work/Plan', '<p>Two</p>');
  it.agent('a', 'Books/Notes', '<p>New</p>');
  it.move('Books/List', 'Old/List');
  it.claim('a', ['Books/List', 'Old/List']);
  check(it.root);
  await it.keep();
  assert.deepEqual(it.log().sort(), ['Claude Code: Books/Notes, Books/List → Old/List', 'Packup: snapshot', 'User: Work/Plan, Work/Week']);
  // The link to it leads there now, and nobody has said so.
  assert.match(it.git('show', 'HEAD:Index.html'), /Old\/List\.html/);
  assert.deepEqual(it.left(), []);
  assert.deepEqual(it.told('b').sort(), ['Claude Code moved Books/List to Old/List', 'Claude Code wrote a new page, Books/Notes', 'User changed Work/Plan: “One” → “Two”', 'User changed Work/Week: “Meet on Monday.” → “Meet on Friday.”']);
  assert.equal(it.git('log', '-1', '--format=%cn <%ce> %ae').trim(), 'Packup <packup@localhost> packup@localhost');

  // Alone that makes no entry, but waits for the next one.
  it.move('Old/List', 'Older/List');
  it.git('add', '-A');
  it.git('commit', '-qm', 'by hand');
  check(it.root);
  assert.match(it.says('Index'), /Older\/List\.html/);
  for (const name of ['.obsidian/app.json', '.obsidian/a.html', 'Work/.DS_Store']) it.add(name);
  fs.chmodSync(it.file('Books/Notes.html'), 0o755);
  ahead += 2 * MINUTE;
  await it.keep();
  assert.equal(it.log()[0], 'a: by hand');
  it.person('Work/Plan', '<p>Three</p>');
  await it.keep();
  assert.deepEqual([it.log()[0], it.files()], ['User: Work/Plan', ['A .obsidian/a.html', 'A .obsidian/app.json', 'M Index.html', 'A Work/.DS_Store', 'M Work/Plan.html']]);
  // Unless somebody says that it was they who changed it, and be it only where a link leads to.
  const since = Date.now();
  ahead += 1000;
  it.agent('a', 'Index', it.says('Index').replace('Older/List', 'Books/Notes'));
  await it.keep();
  assert.deepEqual([it.log()[0], it.told('b', since)], ['Claude Code: Index', []]);
  // But the numbers of controls are nobody else's, whatever they were called before.
  it.agent('b', 'Box', '<input type="checkbox" data-packup="2">');
  await it.keep();
  assert.equal(it.log()[0], 'Claude Code: Index');
});

test('the last entry goes on for half an hour, while it is the last one, the same one writes, nothing is deleted and there is no remote', async (t) => {
  const it = await folder(t, { A: '<p>1</p>', B: '<p>1</p>' });
  let many = 1;
  /** Whether what was done just now went into the last entry. */
  const went = async () => { await it.keep(); const was = many; many = it.log().length; return many === was; };
  it.person('A', '<p>2</p>');
  assert.equal(await went(), false);
  ahead += 20 * MINUTE;
  it.person('B', '<p>2</p>');
  assert.equal(await went(), true);
  assert.deepEqual([it.log()[0], it.files()], ['User: B, A', ['M A.html', 'M B.html']]);
  // That counts from when it began.
  ahead += 11 * MINUTE;
  it.person('A', '<p>3</p>');
  assert.equal(await went(), false);
  assert.equal(it.log()[0], 'User: A');
  // Two conversations with the same agent are two.
  it.agent('a', 'A', '<p>4</p>');
  assert.equal(await went(), false);
  it.agent('a', 'A', '<p>5</p>');
  assert.equal(await went(), true);
  it.agent('b', 'A', '<p>6</p>');
  assert.equal(await went(), false);
  it.agent('a', 'A', '<p>7</p>');
  assert.equal(await went(), false, 'the last one is that of the other');
  // Of several, the one that goes on with it comes first.
  it.agent('b', 'A', '<p>8</p>');
  it.agent('a', 'B', '<p>8</p>');
  await it.keep();
  assert.deepEqual(it.log().slice(0, 4), ['Claude Code: A', 'Claude Code: B, A', 'Claude Code: A', 'Claude Code: A']);
  many = it.log().length;
  // What is deleted is found in the entry before.
  it.agent('b', 'C', '<p>only here</p>');
  assert.equal(await went(), true);
  it.remove('C');
  it.claim('b', ['C']);
  assert.equal(await went(), false);
  assert.deepEqual([it.log()[0], it.files()], ['Claude Code: deleted C', ['D C.html']]);
  assert.match(it.git('show', 'HEAD~:C.html'), /only here/);
  it.agent('b', 'D', '<p>1</p>');
  it.add('D.png');
  assert.equal(await went(), true);
  assert.equal(it.log()[0], 'Claude Code: D, deleted C');
  // So is a picture that goes along with a page.
  fs.unlinkSync(it.file('D.png'));
  it.agent('b', 'D', '<p>1.</p>');
  assert.equal(await went(), false);
  // Where the folder has a remote, any of them may be on its way there.
  it.git('remote', 'add', 'origin', 'https://localhost/pages.git');
  for (const at of [2, 3]) { it.agent('b', 'D', `<p>${at}</p>`); assert.equal(await went(), false); }
  it.git('remote', 'remove', 'origin');
  it.agent('b', 'D', '<p>3.</p>');
  assert.equal(await went(), true);
  // So does what somebody has committed by hand.
  it.git('commit', '-q', '--allow-empty', '-m', 'mine');
  many++;
  it.agent('b', 'D', '<p>4</p>');
  assert.equal(await went(), false);
  assert.deepEqual(it.log().slice(0, 3), ['Claude Code: D', 'a: mine', 'Claude Code: D']);
  // Changed back within that time, it has nothing in it.
  it.agent('b', 'D', '<p>3.</p>');
  assert.equal(await went(), true);
  assert.deepEqual(it.files(), ['']);
  // Two together are the same two, whoever came first.
  it.agent('b', 'D', '<p>5</p>');
  it.person('D', '<p>6</p>');
  assert.equal(await went(), false);
  it.person('D', '<p>7</p>');
  it.agent('b', 'D', '<p>8</p>');
  assert.equal(await went(), true);
});

test('what somebody does in the very same moment stays as it is', async (t) => {
  const it = await folder(t, { A: '<p>1</p>', B: '<p>1</p>' }), { execFile } = childProcess, mine = () => it.git('commit', '-q', '--allow-empty', '-m', 'mine');
  /** What is done just before git is asked something, and just after. */
  let before = {}, after = {}, busy = 0, most = 0;
  const at = (all, words) => { for (const word of words) { const work = all[word]; delete all[word]; work?.(); } };
  t.after(() => { childProcess.execFile = execFile; syncBuiltinESMExports(); });
  childProcess.execFile = (file, words, how, done) => { most = Math.max(most, ++busy); at(before, words); return execFile(file, words, how, (...all) => { busy--; at(after, words); done(...all); }); };
  syncBuiltinESMExports();
  it.person('A', '<p>2</p>');
  await it.keep();
  // Just before the last entry would go on.
  before.add = mine;
  it.person('A', '<p>3</p>');
  await it.keep();
  assert.deepEqual(it.log(), ['User: A', 'a: mine', 'User: A', 'Packup: snapshot']);
  // And just after it did.
  after.commit = mine;
  it.person('B', '<p>2</p>');
  await it.keep();
  it.person('B', '<p>3</p>');
  await it.keep();
  assert.deepEqual(it.log().slice(0, 4), ['User: B', 'a: mine', 'User: B, A', 'a: mine']);
  // While it is found that it has to wait, somebody else goes on with the same page.
  it.put('B', '<p>4</p>');
  it.git('add', 'B.html');
  it.person('A', '<p>4</p>');
  before.status = () => it.agent('a', 'A', '<p>5</p>');
  await it.keep();
  it.git('commit', '-qm', 'mine');
  await Promise.all([it.keep(), it.keep(), it.keep()]);
  assert.equal(it.log()[0], 'User, Claude Code: A');
  assert.equal(most, 1, 'one at a time');
});

test('of two that begin the history in the same moment one does', async (t) => {
  const it = await folder(t, { A: '<p>1</p>' }), { execFile } = childProcess;
  fs.rmSync(it.file('.git'), { recursive: true, force: true, maxRetries: 20 });
  // The other one has, and its check has written in the page since.
  let other = () => { it.git('add', '-A'); it.git('commit', '-qm', 'other'); it.put('A', '<p>2</p>'); };
  t.after(() => { childProcess.execFile = execFile; syncBuiltinESMExports(); });
  childProcess.execFile = (file, words, ...more) => { if (words.includes('add')) { other?.(); other = null; } return execFile(file, words, ...more); };
  syncBuiltinESMExports();
  assert.equal(await first(it.root), '');
  assert.deepEqual([it.log(), it.left()], [['a: other'], ['M A.html']]);
});

test('a page that two have written has the names of both, and one of which nobody has told waits for a minute', async (t) => {
  const it = await folder(t, { 'Work/Week': '<p>one</p>\n<p>two</p>', 'Work/Plan': '<p>1</p>', Index: '<p>1</p>', Other: '<p>1</p>' });
  it.person('Work/Week', '<p>ONE</p>\n<p>two</p>');
  it.agent('a', 'Work/Week', '<p>ONE</p>\n<p>TWO</p>');
  it.agent('b', 'Work/Plan', '<p>2</p>', 'Codex');
  it.agent('a', 'Work/Plan', '<p>3</p>');
  it.agent('c', 'Work/Plan', '<p>4</p>');
  it.person('Index', '<p>2</p>');
  it.put('Other', '<p>2</p>');
  for (const name of ['Work/maps/a.png', 'Work/Plan.files/a/b.png', 'Work/Plan.files/app.html', 'Index.files/c.png', 'data/table.csv', 'top.txt']) it.add(name);
  await Promise.all([it.keep(), it.keep(), it.keep()]);
  assert.deepEqual(it.log().sort(), ['Codex, Claude Code: Work/Plan', 'Packup: snapshot', 'User, Claude Code: Work/Week', 'User: Index']);
  // What lies beside a page that somebody has written, or below it, goes along with that.
  assert.deepEqual(it.left(), ['M Other.html', '?? data/table.csv']);
  assert.match(it.git('log', '-1', '--author=^Codex', '--format=', '--name-only'), /^Work\/Plan\.files\/a\/b\.png$/m);
  ahead += MINUTE / 2;
  await it.keep();
  assert.equal(it.log().length, 4);
  ahead += MINUTE / 2 + 2000;
  await Promise.all([it.keep(), it.keep(), it.keep()]);
  assert.deepEqual([it.log()[0], it.files()], ['Others: Other, data/table.csv', ['M Other.html', 'A data/table.csv']]);
  // Nor had anybody checked it.
  assert.match(fs.readFileSync(it.file('Other.html'), 'utf8'), /\.nav\.js/);
  assert.deepEqual(it.told('d').sort(), ['Codex, Claude Code changed Work/Plan: “1” → “4”', 'Others changed Other: “1” → “2”', 'User changed Index: “1” → “2”', 'User, Claude Code changed Work/Week: “one two” → “ONE TWO”']);
  // What was put there only now is new, however old it is.
  for (const [name, seconds] of [['old.txt', 1000], ['future.txt', 4e9]]) { it.add(name); fs.utimesSync(it.file(name), seconds, seconds); }
  ahead = 0;
  await it.keep();
  assert.deepEqual([it.log()[0], it.left().at(-1)], ['Others: future.txt, Other, data/table.csv', '?? old.txt']);
  // Whose it is counts for more than that it lies beside a page of which nobody has told.
  it.put('Work/An other', '<p>1</p>');
  it.put('Work/Yet another', '<p>1</p>');
  it.add('Work/picture.png');
  ahead += 2 * MINUTE;
  it.agent('a', 'Work/Plan', '<p>5</p>');
  await it.keep();
  assert.deepEqual(it.log().slice(0, 2).sort(), ['Claude Code: Work/Plan', 'Others: Work/An other, Work/Yet another, old.txt, future.txt, Other and more, 6 in all']);
  assert.ok(it.files().includes('A Work/picture.png'), it.files().join());
});

test('an agent that only comes upon a page has not written it', async (t) => {
  const it = await folder(t, { A: '<p>1</p>' }), at = Date.now();
  it.put('A', '<p>2</p>');
  wrote(it.root, [['A.html', at]]);
  wrote(it.root, [['A.html', at]], 'a', 'Claude Code');
  await it.keep();
  assert.equal(it.log()[0], 'User: A');
  // Nor when it does so later, and the person goes on.
  wrote(it.root, [['A.html', at]], 'a', 'Claude Code');
  it.person('A', '<p>3</p>');
  await it.keep();
  assert.deepEqual(it.log(), ['User: A', 'Packup: snapshot']);
  it.put('A', '<p>4</p>');
  const then = Date.now() + MINUTE;
  wrote(it.root, [['A.html', then]], 'a', 'Claude Code');
  wrote(it.root, [['A.html', then]], 'b', 'Codex');
  await it.keep();
  assert.equal(it.log()[0], 'Claude Code: A');
  // The person knows, whatever the clock says.
  it.person('A', '<p>5</p>');
  await it.keep();
  assert.equal(it.log()[0], 'User: A');
});

test('an entry is called by the first five in it, and says what was moved', async (t) => {
  const it = await folder(t, Object.fromEntries([1, 2, 3, 4, 5, 6].map((at) => [`P/${at}`, `<p>${words(`p${at}n`)}</p>`]))), all = [1, 2, 3, 4, 5, 6];
  const called = async () => { check(it.root); await it.keep(); return it.log()[0]; };
  for (const at of all.slice(1)) it.person(`P/${at}`, `<p>${words(`q${at}n`)}</p>`);
  assert.equal(await called(), 'User: P/2, P/3, P/4, P/5, P/6');
  for (const at of all) it.agent('a', `P/${at}`, `<p>${words(`r${at}n`)}</p>`);
  assert.equal(await called(), 'Claude Code: P/1, P/2, P/3, P/4, P/5 and more, 6 in all');
  // A whole folder.
  fs.renameSync(it.file('P'), it.file('Q'));
  it.claim('b', all.flatMap((at) => [`P/${at}`, `Q/${at}`]));
  assert.equal(await called(), 'Claude Code: P/1 → Q/1, P/2 → Q/2, P/3 → Q/3, P/4 → Q/4, P/5 → Q/5 and more, 6 in all');
  assert.equal(it.git('show', '--format=', '--name-status', '-M').match(/^R100/gm).length, 6);
  // One that is moved and written in, and one that was made just before.
  it.move('Q/1', 'R/1');
  it.put('R/1', it.says('R/1').replace('r1n39', 'other'));
  it.agent('b', 'New', `<p>${words('new')}</p>`);
  it.claim('b', ['Q/1', 'R/1']);
  const since = Date.now();
  assert.match(await called(), /^Claude Code: New, Q\/1 → R\/1, P\/2 → Q\/2/);
  assert.deepEqual(it.told('c', since).map((one) => one.replace(/…[^”]*r1n/g, '… r1n')), ['Claude Code wrote a new page, New', 'Claude Code moved Q/1 to R/1', 'Claude Code changed R/1: “… r1n39” → “… r1n38 other”']);
  it.move('New', 'R/New');
  it.claim('b', ['New', 'R/New']);
  assert.match(await called(), /^Claude Code: New → R\/New, Q\/1 → R\/1, P\/2 → Q\/2/);
  // By hand, and nobody has looked since.
  ahead += 40 * MINUTE;
  it.move('Q/2', 'S/2');
  ahead += 2 * MINUTE;
  await it.keep();
  assert.deepEqual([it.log()[0], it.told('c', since + 40 * MINUTE)], ['Others: Q/2 → S/2', ['Others moved Q/2 to S/2']]);
  // Files that are no pages, and names that git would read as something else.
  ahead += 2 * MINUTE;
  for (const name of ['[a] 1.txt', ':(top)b.txt', ...all.map((at) => `files/${at}.bin`)]) if (process.platform !== 'win32' || !name.includes(':')) it.add(name);
  await it.keep();
  assert.match(it.log()[0], process.platform === 'win32' ? /^Others: \[a\] 1\.txt, files\/1\.bin, .* and more, 8 in all$/ : /^Others: :\(top\)b\.txt, \[a\] 1\.txt, files\/1\.bin, files\/2\.bin, files\/3\.bin and more, 9 in all$/);
  assert.deepEqual(it.left(), []);
  fs.unlinkSync(it.file('files/1.bin'));
  await it.keep();
  assert.equal(it.log()[0], 'Others: deleted files/1.bin');
});

test('whoever commits something by hand is let finish it, but not for ever', async (t) => {
  const it = await folder(t, { A: '<p>1</p>', B: '<p>1</p>' }), kept = async () => { const was = it.log().length; await it.keep(); return it.log().length - was; };
  it.put('A', '<p>2</p>');
  it.git('add', 'A.html');
  it.person('B', '<p>2</p>');
  assert.equal(await kept(), 0);
  it.git('commit', '-qm', 'mine');
  assert.equal(await kept(), 1);
  assert.deepEqual([it.log().slice(0, 2), it.files()], [['User: B', 'a: mine'], ['M B.html']], 'and who has written the other is not forgotten');
  // What nobody goes on with stays as it is.
  it.put('A', '<p>3</p>');
  it.git('add', 'A.html');
  it.agent('a', 'B', '<p>3</p>');
  ahead += 20 * MINUTE;
  assert.equal(await kept(), 0);
  it.put('A', '<p>1</p>');
  it.git('add', 'A.html');
  ahead += 31 * MINUTE;
  assert.equal(await kept(), 1);
  assert.deepEqual([it.log()[0], it.files(), it.git('diff', '--cached', '--name-only').trim()], ['Claude Code: B', ['M B.html'], 'A.html']);
  it.git('commit', '-qm', 'mine');
  // In the middle of a merge, or somewhere back in the history.
  it.git('checkout', '-q', '-b', 'other');
  it.git('commit', '-q', '--allow-empty', '-m', 'theirs');
  it.git('checkout', '-q', '-');
  it.git('merge', '-q', '--no-ff', '--no-commit', '-s', 'ours', 'other');
  it.person('B', '<p>4</p>');
  assert.equal(await kept(), 0);
  it.git('merge', '--abort');
  for (const name of ['CHERRY_PICK_HEAD', 'REVERT_HEAD']) {
    fs.writeFileSync(it.file('.git/' + name), it.git('rev-parse', 'HEAD'));
    assert.equal(await kept(), 0, name);
    fs.unlinkSync(it.file('.git/' + name));
  }
  // Two that do not fit together, and git says no more than that.
  it.put('A', '<p>5</p>');
  it.git('stash', 'push', '-q', '--', 'A.html');
  it.put('A', '<p>6</p>');
  it.git('commit', '-qm', 'mine', '--', 'A.html');
  assert.throws(() => it.git('stash', 'pop', '-q'));
  assert.equal(await kept(), 0);
  it.git('checkout', '-q', 'HEAD', '--', 'A.html');
  it.git('checkout', '-q', '--detach');
  assert.equal(await kept(), 0);
  it.git('checkout', '-q', '-');
  assert.equal(await kept(), 1);
  assert.equal(it.log()[0], 'User: B');
  // While git is at it, or was ended midway.
  const lock = it.file('.git/index.lock'), since = (minutes) => fs.utimesSync(lock, (Date.now() - minutes * MINUTE) / 1000, (Date.now() - minutes * MINUTE) / 1000);
  fs.writeFileSync(lock, '');
  since(1);
  it.person('B', '<p>5</p>');
  assert.equal(await kept(), 0);
  since(31);
  await it.keep();
  assert.deepEqual([it.log()[0], it.left(), it.told('b')], ['User: B', [], ['Claude Code changed B: “2” → “3”', 'User changed B: “1” → “2”', 'User changed B: “3” → “5”']]);
});

test('what is big, has a git of its own or cannot be read is left out, and all else is kept', async (t) => {
  ahead = 0;
  const it = library(t, { bare: true }), add = (name, says = name) => { fs.mkdirSync(path.dirname(it.file(name)), { recursive: true }); fs.writeFileSync(it.file(name), says); }, kept = () => it.git('ls-files').trim().split('\n');
  const own = (name) => { fs.mkdirSync(it.file(name), { recursive: true }); execFileSync('git', ['-C', it.file(name), 'init', '-q']); add(name + '/x.txt'); execFileSync('git', ['-C', it.file(name), '-c', 'user.name=a', '-c', 'user.email=a@localhost', 'commit', '-q', '--allow-empty', '-m', 'x']); };
  const sealed = process.platform !== 'win32' && process.getuid();
  it.put('A', '<p>1</p>');
  add('A.files/film [1].mp4', Buffer.alloc(11 * 1024 * 1024));
  add('A.files/small.png');
  own('tool');
  if (sealed) { add('closed.txt'); fs.chmodSync(it.file('closed.txt'), 0); }
  // Ended midway when it was to begin.
  it.git('init', '-q');
  const lock = it.file('.git/index.lock');
  fs.writeFileSync(lock, '');
  assert.equal(await first(it.root), '');
  assert.deepEqual(kept(), [''], 'somebody may be at it');
  fs.utimesSync(lock, Date.now() / 1000 - 3600, Date.now() / 1000 - 3600);
  assert.equal(await first(it.root), '');
  assert.deepEqual(kept(), ['.gitignore', 'A.files/small.png', 'A.html']);

  fs.appendFileSync(it.file('A.files/film [1].mp4'), 'x');
  add('B.files/film 2.mp4', Buffer.alloc(11 * 1024 * 1024));
  add('B.files/~$letter.docx');
  add('B.files/letter.docx');
  own('tools/other');
  it.git('-c', 'advice.addEmbeddedRepo=false', 'add', 'tools/other');
  it.git('commit', '-qm', 'mine');
  it.put('B', '<p>1</p>');
  if (sealed) it.put('closed', '<p>1</p>');
  if (sealed) fs.chmodSync(it.file('closed.html'), 0);
  wrote(it.root, [['B.html', Date.now()], ['closed.html', Date.now()]]);
  ahead += 2 * MINUTE;
  await keep(it.root);
  assert.deepEqual(kept(), ['.gitignore', 'A.files/small.png', 'A.html', 'B.files/letter.docx', 'B.html', 'tools/other']);
  assert.equal(it.git('log', '-1', '--format=%an: %s').trim(), 'User: B');
  await keep(it.root);
  assert.equal(news(it.root, 'a', 0, []), 'User wrote a new page, B');
  if (!sealed) return;
  // What is in a folder that cannot be read is not gone.
  add('C/d.txt');
  add('C/e.txt');
  await keep(it.root);
  ahead += 4 * MINUTE;
  await keep(it.root);
  const many = kept().length, since = Date.now();
  fs.chmodSync(it.file('C'), 0);
  try { ahead += 2 * MINUTE; await keep(it.root); await keep(it.root); } finally { fs.chmodSync(it.file('C'), 0o755); }
  assert.deepEqual([kept().length, news(it.root, 'a', since, [])], [many, '']);
});

test('where git fails, that is said the second time and only once, and who has written what is known when it goes again', async (t) => {
  const it = await folder(t, { A: '<p>1</p>', B: '<p>1</p>' }), head = it.file('.git/HEAD');
  it.git('config', 'commit.gpgSign', 'true');
  fs.renameSync(head, head + '.away');
  it.agent('a', 'A', '<p>2</p>');
  await it.keep();
  assert.deepEqual(it.told('b'), []);
  it.person('A', '<p>3</p>');
  await it.keep();
  await it.keep();
  assert.match(it.told('b').join('\n'), /^Packup could not keep the history of the pages: fatal: not a git repository[^\n]*\. Please tell the user\.$/);
  fs.renameSync(head + '.away', head);
  await it.keep();
  assert.deepEqual([it.log()[0], it.told('b').slice(1)], ['Claude Code, User: A', ['Claude Code, User changed A: “1” → “3”']]);
  // Where the whole history is gone, another one begins.
  fs.renameSync(it.file('.git'), it.file('.program/git'));
  for (const empty of [false, true]) {
    // Somebody else may be at it in this moment.
    if (empty) { fs.renameSync(it.file('.git'), it.file('.program/another')); it.git('init', '-q'); fs.writeFileSync(it.file('.git/index.lock'), ''); setTimeout(() => fs.unlinkSync(it.file('.git/index.lock')), 300); }
    it.person('B', '<p>2</p>');
    await it.keep();
    assert.deepEqual([it.log(), it.files()], [['Packup: snapshot'], ['A .gitignore', 'A A.html', 'A B.html']]);
  }
});

test('it is kept ten seconds after the last word, or a minute after the first, and what nobody tells of is looked for every minute', async (t) => {
  const it = await folder(t, { A: '<p>1</p>' }), { setTimeout, setInterval, clearTimeout } = globalThis, waits = [], keeps = [], left = new Set();
  let look;
  t.after(() => Object.assign(globalThis, { setTimeout, setInterval, clearTimeout }));
  // Neither of them has the program go on when it is to end.
  const timer = () => { const one = { unref() { left.add(one); return one; } }; return one; };
  globalThis.setTimeout = (work, ms) => { waits.push(Math.round(ms / 1000)); keeps.push(work); return timer(); };
  globalThis.setInterval = (work, ms) => { assert.equal(ms, MINUTE); look = work; return timer(); };
  globalThis.clearTimeout = (one) => left.delete(one);
  watch(it.root);
  for (const seconds of [0, 8, 9, 9, 9, 9, 9, 6]) { ahead += seconds * 1000; it.person('A', `<p>${ahead}</p>`); }
  assert.deepEqual(waits, [10, 10, 10, 10, 10, 10, 7, 1]);
  assert.equal(left.size, 2);
  // One that has written nothing does not put it off.
  wrote(it.root, [], 'a', 'Claude Code');
  assert.equal(waits.length, 8);
  // Meanwhile a look does nothing: who knows what is only half written.
  await look();
  assert.equal(it.log().length, 1);
  await keeps.at(-1)();
  assert.equal(it.log()[0], 'User: A');
  ahead += 5000;
  it.person('A', '<p>2</p>');
  assert.equal(waits.at(-1), 10, 'and then it counts anew');
  await keeps.at(-1)();
  it.put('A', '<p>3</p>');
  ahead += 62_000;
  await look();
  assert.equal(it.log()[0], 'Others: A');

  // Where that takes long, it is not done as often.
  it.put('A', '<p>4</p>');
  const slow = Date.now;
  let asked = 0;
  Date.now = () => slow() + 700 * asked++;
  t.after(() => { Date.now = slow; });
  ahead += 62_000;
  await look();
  Date.now = slow;
  const many = it.log().length;
  it.put('A', '<p>5</p>');
  ahead += 62_000;
  await look();
  assert.equal(it.log().length, many);
  ahead += 60 * MINUTE;
  await look();
  assert.equal(it.log().length, many + 1);
});

test('nobody who writes in a page waits for git', { skip: process.platform === 'win32' }, async (t) => {
  const it = await folder(t, { A: '<p>1</p>' }), bin = fs.mkdtempSync(path.join(os.tmpdir(), 'slow ')), before = process.env.PATH, real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  t.after(() => { process.env.PATH = before; fs.rmSync(bin, { recursive: true, force: true }); });
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\nsleep 0.2\nexec '${real}' "$@"\n`, { mode: 0o755 });
  process.env.PATH = bin + path.delimiter + before;
  /** The longest time in which nothing else was done while [work] went on, and how long that took. */
  const held = async (work) => {
    const from = performance.now();
    let last = from, most = 0;
    const timer = setInterval(() => { most = Math.max(most, performance.now() - last); last = performance.now(); }, 5);
    await work();
    clearInterval(timer);
    return [Math.max(most, performance.now() - last), performance.now() - from];
  };
  it.person('A', '<p>2</p>');
  it.put('B', '<p>1</p>');
  for (let i = 0; i < 2; i++) {
    const [most, whole] = await held(it.keep);
    assert.ok(whole > 800 && most < 150, `${most} of ${whole}`);
    // The first entry, too.
    if (!i) fs.renameSync(it.file('.git'), it.file('.program/git'));
  }
  assert.deepEqual(it.log(), ['Packup: snapshot']);
});

test('what has become of a page is told in words, each place for itself, and with the tags only where nothing else is new', () => {
  const page = '<h2>To do</h2>\n<ul>\n<li><label><input type="checkbox" data-packup="1"> Rent</label></li>\n<li><label><input type="checkbox" data-packup="2"> Milk</label></li>\n</ul>\n<p>第一句。第二句。第三句。</p>\n<p>See the <a href="../Books/List.html">list</a>.</p>\n';
  const became = (...pairs) => changed(page, pairs.reduce((now, [from, to]) => { assert.ok(now.includes(from), from); return now.replace(from, to); }, page));
  assert.deepEqual(became(['第二句', '另一句']), [['第二句。', '另一句。']]);
  assert.deepEqual(became(['第三句。', '第三句。第四句。'], ['Rent', 'Pay rent']), [['Rent', 'Pay rent'], ['', '第四句。']].map((pair, at) => at ? pair : pair.map((it) => `<input type="checkbox"> ${it}`)));
  assert.deepEqual(became(['第一句。', '']), [['第一句。', '']]);
  assert.deepEqual(became(['第一句。第二句。第三句。', '全都换了。']), [['第一句。第二句。第三句。', '全都换了。']]);
  // A box that is ticked, a line put in or taken out, and several of them, with a space between what stands in two lines.
  assert.deepEqual(became(['"1">', '"1" checked>']), [['<input type="checkbox"> Rent', '<input type="checkbox" checked> Rent']]);
  assert.deepEqual(became(['</ul>', '<li>Bread</li>\n<li>So<b>ap</b></li>\n</ul>']), [['', 'Bread Soap']]);
  assert.deepEqual(became(['<ul>\n', '<ul>\n<li>Bread</li>\n']), [['', 'Bread']]);
  assert.deepEqual(became(['<li><label><input type="checkbox" data-packup="2"> Milk</label></li>\n', '']), [['<input type="checkbox"> Milk', '']]);
  // Where links lead to and the numbers of controls are the program's own, and nobody sees another space.
  assert.deepEqual(became(['../Books', '../Old'], ['"2"', '"7"'], ['\n<ul>\n', '\n\n<ul>\n\n']), []);
  assert.deepEqual(changed(page.replaceAll('data-packup', 'data-notebook'), page.replace('"1"', '"1" checked')), [['<input type="checkbox"> Rent', '<input type="checkbox" checked> Rent']]);
  assert.deepEqual(became(['../Books', '../Old'], ['>list<', '>books<']), [['See the list', 'See the books']]);
  // Where only the tags are others, these are said.
  assert.deepEqual(became(['第一句。', '<b>第一句。</b>']), [['<p>第一句。', '<p><b>第一句。</b>']]);
  assert.deepEqual(became(['<h2>To do</h2>', '<h3>To do</h3>']), [['<h2>To do</h2>', '<h3>To do</h3>']]);
  assert.deepEqual(became(['<h2>', '<style>h1 { color: red; }</style>\n<h2>']), [['', 'h1 { color: red; }']]);
});

test('an agent is told what the others have changed since it was here, in a few lines', async (t) => {
  const it = await folder(t, { 'Work/Todo': '<ul>\n<li>Call Ann</li>\n<li>Pay rent</li>\n</ul>', Long: `<p>${words('long', 60)}</p>` }), says = (name, from, to) => { assert.ok(it.says(name).includes(from), from); return it.says(name).replace(from, to); };
  const entry = async (work) => { const since = Date.now(); ahead += 1000; work(); await it.keep(); ahead += 1000; return since; };
  const one = await entry(() => it.agent('a', 'Work/Todo', says('Work/Todo', 'Ann', 'Bob')));
  assert.deepEqual([it.told('a', one), it.told('b', one)], [[], ['Claude Code changed Work/Todo: “Call Ann” → “Call Bob”']]);
  const two = await entry(() => it.person('Work/Todo', says('Work/Todo', 'Bob', 'Eve')));
  assert.deepEqual([it.told('b', two), it.told('a', two), it.told('b', Date.now())], [['User changed Work/Todo: “Call Bob” → “Call Eve”'], ['User changed Work/Todo: “Call Bob” → “Call Eve”'], []]);
  // Changed several times by the same one: only from what to what. And what is as it was is nothing.
  const three = await entry(() => it.person('Work/Todo', says('Work/Todo', 'Eve', 'Joe')));
  assert.deepEqual(it.told('b', two), ['User changed Work/Todo: “Call Bob” → “Call Joe”']);
  await entry(() => it.person('Work/Todo', says('Work/Todo', 'Joe', 'Eve')));
  assert.deepEqual([it.told('b', three), it.told('b', two)], [[], ['User changed Work/Todo: “Call Bob” → “Call Eve”']]);
  // All of it, when it is short, and else from where it differs on.
  await entry(() => it.person('Work/Todo', says('Work/Todo', 'Call Eve', 'Call Eve about the rent of this month')));
  const short = await entry(() => it.person('Work/Todo', says('Work/Todo', 'this month', 'next month')));
  assert.deepEqual(it.told('b', short), ['User changed Work/Todo: “Call Eve about the rent of this month” → “Call Eve about the rent of next month”']);
  await entry(() => it.person('Work/Todo', says('Work/Todo', 'Call Eve about the rent of next month', 'Call Eve')));
  // What was only put in or taken out.
  const four = await entry(() => { it.person('Work/Todo', says('Work/Todo', '<li>Pay rent</li>', '<li>Pay rent</li>\n<li>Buy <b>milk</b></li>\n<li>Sleep</li>')); it.agent('b', 'Long', says('Long', `${words('long', 60)}</p>`, `${words('long', 59)} \u{1F600}${'x'.repeat(300)}</p>`), 'Codex'); });
  assert.deepEqual(it.told('a', four), ['Codex changed Long: “…57 long58 long59” → “…57 long58 \u{1F600}' + 'x'.repeat(67) + '…”', 'User added to Work/Todo: “Buy milk Sleep”']);
  const five = await entry(() => { it.person('Work/Todo', says('Work/Todo', '<li>Call Eve</li>\n', '')); it.agent('a', 'More', '<p>1</p>'); });
  assert.deepEqual(it.told('b', five).sort(), ['Claude Code wrote a new page, More', 'User took out of Work/Todo: “Call Eve”']);
  await entry(() => { it.remove('More'); it.claim('a', ['More']); });
  assert.equal(it.told('b', five).at(-2), 'Claude Code deleted More');
  // At most five: those of the person first, then the last ones.
  assert.deepEqual(it.told('c', one).map((line) => line.replace(/“.*/, '“')), ['Codex changed Long: “', 'Claude Code wrote a new page, More', 'Claude Code deleted More', 'User took out of Work/Todo: “', 'User added to Work/Todo: “', '1 more: git log -p']);
  // Where something of the person's is gone from a page, that is said, and not once more what it was.
  assert.deepEqual(it.told('b', five, ['Work/Todo.html']), ['Claude Code wrote a new page, More', 'Claude Code deleted More']);
  assert.deepEqual(it.told('b', five, ['Long.html']).length, 3);
  // Many pages at once.
  const seven = await entry(() => { for (let at = 10; at < 40; at++) it.agent('a', `New/${at}`, '<p>1</p>'); });
  assert.deepEqual(it.told('b', seven), [...[35, 36, 37, 38, 39].map((at) => `Claude Code wrote a new page, New/${at}`), '25 more: git log -p']);
  // Many places on one page.
  it.put('Many', Array.from({ length: 24 }, (_, at) => `<p>line ${at}</p>`).join('\n'));
  await entry(() => it.claim('a', ['Many']));
  const six = await entry(() => it.person('Many', it.says('Many').replace(/line (\d*[02468])\b/g, 'row $1')));
  assert.deepEqual([it.told('b', six).length, it.told('b', six)[0], it.told('b', six).at(-1)], [6, 'User changed Many: “line 0” → “row 0”', '7 more: git log -p']);
});

test('ten seconds after somebody has written a page it is in the history under that name, and the next hook of all others says so', async (t) => {
  ahead = 0;
  const it = library(t, { language: 'zh' }), long = `<p>${words('搬')}</p>`, change = (name) => it.put('工作/' + name, '<p>乙</p>\n'), old = (name) => fs.utimesSync(it.file(`工作/${name}.html`), Date.now() / 1000 - 120, Date.now() / 1000 - 120);
  for (const name of ['周报', '计划', '读过', '列出', '旧的', '合写', '目录/一', '目录/二', '目录/三', '搬走', '并行', '代写a', '代写B', '按钮', '多余', '../总览']) { it.put('工作/' + name, name === '搬走' ? long : '<p>甲</p>\n<p>完</p>\n'); old(name); }
  /** What the agent [who] is told in the conversation [id] after a tool that was to do this [work]. */
  const tool = (who, id, work, more) => { const said = it.hook(who, 'PostToolUse', id, work, more); return said ? context(said).split('\n') : []; };
  const save = async (name, from, to, meanwhile) => { const { source } = await it.page('open', '工作/' + name); if (meanwhile) meanwhile(source); assert.equal((await it.page('save', '工作/' + name, JSON.stringify({ before: source, text: source.replace(from, to) }))).says, undefined); };
  for (const [who, id] of [['claude', 'a'], ['codex', 'b'], ['gemini', 'c']]) it.hook(who, 'SessionStart', id);
  assert.ok(await until(() => it.page('who').catch(() => null)));
  assert.equal(it.git('log', '--format=%an: %s'), 'Packup: 快照\n');

  // Nobody has told of these: an agent has only read the first, the second is in what a tool has answered, and the third was written long ago.
  for (const name of ['读过', '列出', '旧的']) change(name);
  old('旧的');
  tool('codex', 'b', { path: `~/${NAME}/工作/读过.html` }, { tool_name: 'read_file' });
  tool('codex', 'b', `ls ~/${NAME}`, { tool_response: '工作/列出.html' });
  tool('codex', 'b', `cat ~/${NAME}/工作/旧的.html`);
  // The person, whose page an agent reads then; and where both write at once, both.
  await save('周报', '甲', '丙');
  tool('claude', 'a', `cat ~/${NAME}/工作/周报.html`);
  await save('合写', '甲', '丙', (source) => it.put('工作/合写', source.replace('完', '没完')));
  tool('claude', 'a', `cat >> ~/${NAME}/工作/合写.html`);
  // The page that is named, and no other in its folder. Somebody else may have looked first.
  change('计划');
  change('并行');
  tool('codex', 'b', `cat > ~/${NAME}/工作/并行.html`);
  tool('claude', 'a', { file_path: it.file('工作/计划.html') }, { tool_name: 'Write' });
  // Where none is, those in the folder that is.
  for (const name of ['目录/一', '目录/二', '目录/三']) change(name);
  tool('claude', 'a', { command: `python build.py --out "D:\\我的\\${NAME}\\工作\\目录"` });
  // Or, where no folder is either, those beside them all.
  change('../总览');
  tool('codex', 'b', { command: 'python all.py', cwd: it.root });
  // What a script makes of the page on which the person has run it.
  fs.writeFileSync(it.file('工作/换.mjs'), `import fs from 'node:fs'; fs.writeFileSync('按钮.html', fs.readFileSync('按钮.html', 'utf8').replace('甲', '乙'));`);
  assert.equal((await it.page('run', '工作/按钮', ['工作', '换.mjs'].map(encodeURIComponent).join('/'))).says, '换.mjs 运行完了');
  tool('claude', 'a', `cat ~/${NAME}/工作/按钮.html`);
  // This one speaks only before its next turn, of all it has done since.
  for (const [name, called] of [['代写a', '代写A'], ['代写B', '代写b']]) {
    change(name);
    assert.deepEqual(it.hook('gemini', 'PostToolUse', 'c', `cat > ~/${NAME}/工作/${called}.html`), {});
  }
  assert.deepEqual(it.hook('gemini', 'PreInvocation', 'c', ''), {});
  it.move('工作/搬走', '归档/搬走');
  tool('claude', 'd', { path: `~/${NAME}/工作` }, { tool_name: 'list_directory' });
  tool('codex', 'b', `mv ~/${NAME}/工作/搬走.html ~/${NAME}/归档/`);
  fs.unlinkSync(it.file('工作/多余.html'));
  tool('codex', 'b', `rm ~/${NAME}/工作/多余.html`);
  assert.equal(it.git('rev-list', '--count', 'HEAD'), '1\n');
  const entries = () => it.git('log', '--format=%an: %s').trim().split('\n').slice(0, -1).sort();
  await until(() => entries().length > 4, 30);
  assert.deepEqual(entries(), ['Antigravity: 工作/代写B、工作/代写a', 'Claude Code: 工作/目录/一、工作/目录/三、工作/目录/二、工作/计划', 'Codex: 删掉 工作/多余、工作/并行、总览、工作/搬走 → 归档/搬走', '用户: 工作/周报、工作/按钮', '用户、Claude Code: 工作/合写']);
  assert.deepEqual(it.git('status', '--porcelain', '-uall').trim().split('\n').map((one) => one.trim()), ['M 工作/列出.html', 'M 工作/旧的.html', 'M 工作/读过.html']);
  await until(() => JSON.parse(fs.readFileSync(it.file('.program/news.json'), 'utf8')).length > 4);

  // What has become of two pages of the person's and of six others, but not of those this agent has written alone.
  const told = tool('claude', 'a', `ls ~/${NAME}`);
  assert.deepEqual([told.length, told[0], ...told.slice(-3)], [7, '文件夹变了。多了 归档', '用户 改了 工作/周报：“甲”→“丙”', '用户 改了 工作/按钮：“甲”→“乙”', '还有 4 处，用 git log -p 看']);
  assert.deepEqual(tool('claude', 'a', `ls ~/${NAME}`), []);
  assert.deepEqual(tool('codex', 'b', `ls /elsewhere`), []);
  // What the person has changed there and is gone now: that is said once, and as what to do.
  it.put('工作/周报', it.says('工作/周报').replace('丙', '甲'));
  const back = tool('codex', 'b', `cat > ~/${NAME}/工作/周报.html`);
  assert.deepEqual(back.slice(0, 2), ['工作/周报.html:1  用户改成了“<p>丙</p>”，又被写回了“<p>甲</p>”', '把用户改的放回去，除非这就是用户要的。']);
  assert.ok(back.includes('用户 改了 工作/按钮：“甲”→“乙”') && !back.some((line) => line.startsWith('用户 改了 工作/周报')), back.join('\n'));

  const page = (page, how, more) => ({ page, how, spots: [], many: 0, ...more });
  fs.writeFileSync(it.file('.program/news.json'), JSON.stringify([{ at: Date.now() + 1, ids: ['x'], who: 'DSH', pages: [page('甲', '', { spots: [['', '有'], ['无', '']], many: 2 }), page('乙', 'new'), page('丙', 'gone'), page('丁', 'moved', { from: '戊' })] }]));
  assert.deepEqual(tool('claude', 'a', `ls ~/${NAME}`), ['DSH 在 甲 加了“有”', 'DSH 在 甲 删了“无”', 'DSH 新写了 乙', 'DSH 删掉了 丙', 'DSH 把 戊 移到了 丁']);
});

test('the program in the background keeps by and by also what nobody tells of', async (t) => {
  ahead = 0;
  // Its clock is ahead, so that this was written long ago, and it looks not every minute but every second.
  const it = library(t), quick = 'const { now } = Date, { setInterval } = globalThis; Date.now = () => now() + 120_000; globalThis.setInterval = (work, ms) => setInterval(work, ms / 60);', count = () => it.git('rev-list', '--count', 'HEAD').trim();
  it.put('A', '<p>1</p>');
  assert.equal(await first(it.root), '');
  it.put('A', '<p>2</p>');
  it.begun = true;
  spawn(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(quick), it.file('.program/packup.mjs'), 'serve'], { stdio: 'ignore' });
  assert.ok(await until(() => count() === '2', 10));
  assert.equal(it.git('log', '-1', '--format=%an: %s'), 'Others: A\n');
});

test('who comes back to a conversation is told what was changed meanwhile, and who begins one is not', (t) => {
  ahead = 0;
  const it = library(t), said = (id) => it.run(['hook', 'claude'], JSON.stringify({ hook_event_name: 'PostToolUse', session_id: id, tool_input: `ls ~/${NAME}` }));
  it.put('A', '<p>1</p>');
  for (const id of ['a', 'b']) it.hook('claude', 'SessionStart', id);
  // A sign that is cut in two would spoil all that is said, for some.
  fs.writeFileSync(it.file('.program/news.json'), JSON.stringify([{ at: Date.now() + 1, ids: [''], who: 'User', pages: [{ page: 'A', how: '', spots: [['1', 'x'.repeat(79) + '\u{1F600}']], many: 1 }] }]));
  for (const id of ['a', 'c']) it.hook('claude', 'SessionStart', id);
  assert.equal(said('a'), JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: `User changed A: “1” → “${'x'.repeat(79)}\ufffd…”` } }).replace(/[\u0080-\uffff]/g, (it) => '\\u' + it.charCodeAt(0).toString(16)));
  assert.deepEqual([said('a'), said('c')], ['', '']);
  assert.match(said('b'), /User changed A/);
});
