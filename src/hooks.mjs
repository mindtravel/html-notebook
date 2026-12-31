// What an agent is told when a conversation begins, and after each command that has to do with the pages.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { attempt, PROGRAM, quietly, remove, t, writeNote } from './base.mjs';
import { findPages, inTrash } from './pages.mjs';
import { snapshot } from './history.mjs';
import { check } from './check.mjs';
import { AGENTS, answer } from './agents.mjs';
import { launch, wake } from './server.mjs';

const COMPACTED = t('This conversation was just compacted, and details may be lost. Before you go on, use the html-notebook skill to find the pages about the current task and compare them with the summary. If the summary holds a conclusion worth keeping that is not in a page yet, add it. If there is nothing to do, just go on; no need to report.',
  '刚压缩过对话，细节可能丢了。继续之前，先用 html-notebook 查和当前任务有关的页面，和摘要对一下。摘要里有值得长期记住、还没记下的结论，就补记进去。没有就直接继续，不用汇报。');

/** Where [root] is, as short as a shell takes it. */
const shortPath = (root) => dirname(root) === homedir() ? '~/' + basename(root) : root.replaceAll('\\', '/');
/** The first two levels of folders that hold pages: one line for each at the top. */
function folderList(root) {
  const folders = new Map();
  for (const place of findPages(root).pages.keys()) {
    const [top, next] = place.split('/').slice(0, -1);
    if (top && !inTrash(place)) folders.set(top, (folders.get(top) ?? new Set()).add(next));
  }
  const lines = [...folders.keys()].sort().map((top) => [top, [...folders.get(top)].filter(Boolean).sort().join(', ')].filter(Boolean).join(': '));
  return lines.length ? t(`The user's notebook is in ${shortPath(root)}/, and the html-notebook skill says how to use it. Its folders now:`, `用户的笔记本在 ${shortPath(root)}/，用法见 html-notebook。现在的文件夹：`) + '\n' + lines.join('\n') : '';
}
/** How the folders differ from what this conversation was told, except what its own command [raw] names; from now on it knows. */
function folderChanges(told, now, raw) {
  const known = quietly(() => readFileSync(told, 'utf8'), '');
  if (known === now) return '';
  writeNote(told, now);
  if (!known) return '';
  const folders = (words) => new Map(words.split('\n').slice(1).map((line) => [line.split(': ')[0], (line.split(': ')[1] ?? '').split(', ').filter(Boolean)]));
  const [old, fresh] = [folders(known), folders(now)];
  const change = (a, b) => [[t('gone: ', '少了 '), a.filter((it) => !b.includes(it))], [t('new: ', '多了 '), b.filter((it) => !a.includes(it))]].map(([says, names]) => [says, names.filter((it) => !raw.includes(it))]).filter(([, names]) => names.length).map(([says, names]) => says + names.join(', ')).join('; ');
  const all = [['', change([...old.keys()], [...fresh.keys()])], ...[...fresh.keys()].filter((it) => old.has(it)).map((it) => [it + '/ ', change(old.get(it), fresh.get(it))])].filter(([, says]) => says);
  return all.length ? t('The folders have changed. ', '文件夹变了。') + all.map((it) => it.join('')).join('; ') : '';
}

/** What some call the same two events. */
const EVENTS = { sessionStart: 'SessionStart', postToolUse: 'PostToolUse', AfterTool: 'PostToolUse' };
/** What the hook of the agent [id] is answered, in that program's own form; empty when there is nothing to say. */
export function hookReply(root, id, raw) {
  // Trimmed also of the mark PowerShell may put before it.
  const asked = quietly(() => JSON.parse(raw.trim()), {}), called = asked.hook_event_name || asked.hookEventName || '', event = EVENTS[called] ?? called;
  // Cursor may run the hooks of Claude Code too; where it has its own, those speak.
  if (id !== 'cursor' && asked.cursor_version && quietly(() => readFileSync(join(homedir(), '.cursor', 'hooks.json'), 'utf8').includes('hook cursor'), false)) return '';
  const { waits, answer: own = answer } = AGENTS.find((it) => it.id === (asked.cursor_version ? 'cursor' : id)) ?? {};
  const name = String(asked.conversationId || asked.session_id || asked.conversation_id || id).replace(/[^\p{L}\p{N}]/gu, '-').slice(-80);
  const worked = join(root, PROGRAM, 'worked', name), told = join(root, PROGRAM, 'told', name), touched = raw.includes(basename(root));
  const checked = (how) => attempt(root, 'check', t('check the pages', '检查页面'), () => check(root, how)), kept = () => attempt(root, 'snapshot', t('keep a snapshot of the pages', '给页面存快照'), () => snapshot(root));
  // An agent may be allowed to read here, but not to write.
  const now = () => { const says = [checked({ told: true }), quietly(() => folderChanges(told, folderList(root), raw))]; wake(root); return says; };
  let says = [];
  if (event === 'SessionStart') {
    // What is there before the first snapshot may stay as it is.
    says = [asked.source === 'compact' && COMPACTED, !existsSync(join(root, '.git')) && kept(), checked(), kept(), quietly(() => folderList(root), '')];
    launch(root);
    quietly(() => writeNote(told, says.at(-1)));
  } else if (waits && event === 'PostToolUse') { if (touched) quietly(() => writeNote(worked, '')); }
  else if (waits && event === 'PreInvocation') { if (existsSync(worked)) { remove(worked); says = now(); } }
  else if (event === 'PostToolUse' && touched) says = now();
  const all = says.filter(Boolean).join(event === 'SessionStart' ? '\n\n' : '\n');
  // Only plain letters, for PowerShell, through which some run it, may spoil the others.
  return all || waits ? JSON.stringify(own(all, called)).replace(/[\u0080-\uffff]/g, (it) => '\\u' + it.charCodeAt(0).toString(16).padStart(4, '0')) : '';
}
