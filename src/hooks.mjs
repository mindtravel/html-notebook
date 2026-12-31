// What an agent is told when a conversation begins, and after each command that has to do with the pages.
import { existsSync, readFileSync, statSync, utimesSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, posix } from 'node:path';
import { attempt, PROGRAM, quietly, remove, shortPath, t, writeNote } from './base.mjs';
import { findPages } from './pages.mjs';
import { recall } from './links.mjs';
import { first, news } from './keeper.mjs';
import { check } from './check.mjs';
import { AGENTS, answer } from './agents.mjs';
import { launch, wake } from './server.mjs';

const COMPACTED = t('This conversation was just compacted, and details may be lost. Before you go on, use the packup skill to find the pages about the current task and compare them with the summary. If the summary holds a conclusion worth keeping that is not in a page yet, add it. If there is nothing to do, just go on; no need to report.',
  '刚压缩过对话，细节可能丢了。继续之前，先用 packup 查和当前任务有关的页面，和摘要对一下。摘要里有值得长期记住、还没记下的结论，就补记进去。没有就直接继续，不用汇报。');

/** The first two levels of folders that hold pages: one line for each at the top. */
function folderList(root) {
  const folders = new Map();
  for (const place of findPages(root).pages.keys()) {
    const [top, next] = place.split('/').slice(0, -1);
    if (top) folders.set(top, (folders.get(top) ?? new Set()).add(next));
  }
  const lines = [...folders.keys()].sort().map((top) => [top, [...folders.get(top)].filter(Boolean).sort().join(', ')].filter(Boolean).join(': '));
  return lines.length ? t(`The user's pages are in ${shortPath(root)}/, and the packup skill says how to use them. Their folders now:`, `用户的网页在 ${shortPath(root)}/，用法见 packup。现在的文件夹：`) + '\n' + lines.join('\n') : '';
}
/** How the folders differ from what this conversation was told, except what its own command [said]; from now on it knows. */
function folderChanges(told, now, said) {
  const known = quietly(() => readFileSync(told, 'utf8'), '');
  writeNote(told, now);
  if (!known || known === now) return '';
  const folders = (words) => new Map(words.split('\n').slice(1).map((line) => [line.split(': ')[0], (line.split(': ')[1] ?? '').split(', ').filter(Boolean)]));
  const [old, fresh] = [folders(known), folders(now)];
  const change = (a, b) => [[t('gone: ', '少了 '), a.filter((it) => !b.includes(it))], [t('new: ', '多了 '), b.filter((it) => !a.includes(it))]].map(([says, names]) => [says, names.filter((it) => !said.includes(it))]).filter(([, names]) => names.length).map(([says, names]) => says + names.join(', ')).join('; ');
  const all = [['', change([...old.keys()], [...fresh.keys()])], ...[...fresh.keys()].filter((it) => old.has(it)).map((it) => [it + '/ ', change(old.get(it), fresh.get(it))])].filter(([, says]) => says);
  return all.length ? t('The folders have changed. ', '文件夹变了。') + all.map((it) => it.join('')).join('; ') : '';
}

/** The pages that a tool has written which was to do this [work]: of those written within the last minute the ones it names or, where it names no page, those in the folders it names. Whose all others are nobody knows here. */
function writtenBy(root, work) {
  const low = work.toLowerCase().replace(/\\+/g, '/'), names = (it) => low.includes(it.toLowerCase()), all = [...recall(root)].filter(([, it]) => it.text), own = all.filter(([place]) => names(posix.basename(place)));
  const folders = [...new Set(all.flatMap(([place]) => place.split('/').slice(0, -1).map((_, at, way) => way.slice(0, at + 1).join('/'))))].filter(names);
  // One that is only on the way to another is not meant itself.
  const meant = folders.filter((it) => !folders.some((one) => one.startsWith(it + '/')));
  return (own.length ? own : all.filter(([place]) => meant.length ? meant.some((it) => place.startsWith(it + '/')) : !place.includes('/'))).filter(([, it]) => Date.now() - it.wrote < 60_000).map(([place, it]) => [place, it.wrote]);
}
/** How the tools are called that only read. */
const READS = /^(read|view|list|ls|grep|glob|find|search(?!.?replace))/i;

/** What some call the same two events. */
const EVENTS = { sessionStart: 'SessionStart', postToolUse: 'PostToolUse', AfterTool: 'PostToolUse' };
/** What the hook of the agent [id] is answered, in that program's own form; empty when there is nothing to say. */
export async function hookReply(root, id, raw) {
  // Trimmed also of the mark PowerShell may put before it. Some write all but plain letters as `\uXXXX`, which is not how a folder is called, so what it says is read anew.
  const asked = quietly(() => JSON.parse(raw.trim()), {}), said = JSON.stringify(asked), called = asked.hook_event_name || asked.hookEventName || '', event = EVENTS[called] ?? called;
  // Cursor may run the hooks of Claude Code too; where it has its own, those speak.
  if (id !== 'cursor' && asked.cursor_version && quietly(() => readFileSync(join(homedir(), '.cursor', 'hooks.json'), 'utf8').includes('hook cursor'), false)) return '';
  const { waits, name: who = t('Others', '其他'), answer: own = answer } = AGENTS.find((it) => it.id === (asked.cursor_version ? 'cursor' : id)) ?? {};
  const name = String(asked.conversationId || asked.session_id || asked.conversation_id || id).replace(/[^\p{L}\p{N}]/gu, '-').slice(-80);
  const worked = join(root, PROGRAM, 'worked', name), told = join(root, PROGRAM, 'told', name), touched = said.toLowerCase().includes(basename(root).toLowerCase());
  const checked = (how) => attempt(root, 'check', t('check the pages', '检查页面'), () => check(root, how)), since = quietly(() => statSync(told).mtimeMs);
  // What a tool was to do, without what came of that: a list of pages, say.
  const work = READS.test(asked.tool_name ?? asked.toolCall?.name) ? '' : JSON.stringify(asked, (key, it) => /^tool_(response|output|result)$/.test(key) ? undefined : it);
  /** What there is to say after a tool that did this [work] and has [said] that. */
  const now = (work, said) => {
    const back = [], says = [checked({ told: true, back })];
    // An agent may be allowed to read here, but not to write.
    quietly(() => says.push(folderChanges(told, folderList(root), said), news(root, name, since, back)));
    wake(root, { id: name, who, pages: quietly(() => writtenBy(root, work), []) });
    return says;
  };
  let says = [];
  if (event === 'SessionStart') {
    // What is there when the history begins may stay as it is.
    says = [asked.source === 'compact' && COMPACTED, !existsSync(join(root, '.git', 'HEAD')) && await first(root), checked(), quietly(() => folderList(root), '')];
    launch(root);
    // What the others have changed since it was here last is still to be told.
    quietly(() => { writeNote(told, says.at(-1)); if (since) utimesSync(told, since / 1000, since / 1000); });
  } else if (waits && event === 'PostToolUse') { if (touched) quietly(() => writeNote(worked, quietly(() => readFileSync(worked, 'utf8'), '') + work)); }
  else if (waits && event === 'PreInvocation') { const given = quietly(() => readFileSync(worked, 'utf8')); if (given !== undefined) { remove(worked); says = now(given, given); } }
  else if (event === 'PostToolUse' && touched) says = now(work, said);
  const all = says.filter(Boolean).join(event === 'SessionStart' ? '\n\n' : '\n');
  // Only plain letters, for PowerShell, through which some run it, may spoil the others.
  return all || waits ? JSON.stringify(own(all.toWellFormed(), called)).replace(/[\u0080-\uffff]/g, (it) => '\\u' + it.charCodeAt(0).toString(16).padStart(4, '0')) : '';
}
