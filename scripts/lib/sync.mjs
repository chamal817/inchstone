// Team sync for .inchstone/: the folder is its own small git repository whose only branch,
// `inchstone/state`, lives on the project's remote next to the code branches. Every member
// pulls before reading and pushes after changing. Claims use git's atomic push as a lock:
// commit the claim, push; if someone else pushed first the push is rejected, so pull,
// re-check and try again. tasks.md merges field by field (scripts/merge-tasks.mjs);
// activity.log merges as a union.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse as parseTasks, setField, recompute } from './tasksmd.mjs';

export const BRANCH = 'inchstone/state';
const MERGE_DRIVER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'merge-tasks.mjs');
const NONE = (v) => v == null || /^[—–-]*$/.test(String(v).trim());
const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');

function git(cwd, args, { ok = false } = {}) {
  try { return { ok: true, out: execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).toString().trim() }; }
  catch (e) { if (ok) return { ok: false, out: (e.stdout || '').toString().trim(), err: (e.stderr || e.message || '').toString().trim() }; throw new Error((e.stderr || e.message || '').toString().trim()); }
}
const tryGit = (cwd, args) => git(cwd, args, { ok: true });

export const enabled = (stateDir) => fs.existsSync(path.join(stateDir, '.git'));

function identity(root) {
  // the nested repo does not inherit the project's local git config; reuse the member's identity
  const name = tryGit(root, ['config', 'user.name']).out, email = tryGit(root, ['config', 'user.email']).out;
  return [...(name ? ['-c', `user.name=${name}`] : []), ...(email ? ['-c', `user.email=${email}`] : [])];
}

function configure(stateDir) {
  git(stateDir, ['config', 'merge.inchstone-tasks.name', 'Inchstone tasks.md field merge']);
  git(stateDir, ['config', 'merge.inchstone-tasks.driver', `node "${MERGE_DRIVER.split(path.sep).join('/')}" %O %A %B`]);
  git(stateDir, ['config', 'pull.rebase', 'true']);
  const ga = path.join(stateDir, '.gitattributes');
  if (!fs.existsSync(ga)) fs.writeFileSync(ga, 'tasks.md merge=inchstone-tasks\nactivity.log merge=union\n');
  const gi = path.join(stateDir, '.gitignore');
  if (!fs.existsSync(gi)) fs.writeFileSync(gi, 'board.html\njobs/\ninbox/\n*.lock\n');
}

function excludeFromProject(root) {
  const p = tryGit(root, ['rev-parse', '--git-path', 'info/exclude']);
  if (!p.ok) return;
  const file = path.resolve(root, p.out);
  const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const add = ['.inchstone/', '.inchstone.backup-*/'].filter((l) => !cur.split(/\r?\n/).includes(l));
  if (add.length) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.appendFileSync(file, (cur && !cur.endsWith('\n') ? '\n' : '') + add.join('\n') + '\n'); }
}

const hasLocalState = (stateDir) => fs.existsSync(stateDir) && fs.readdirSync(stateDir).some((f) => !['board.html', 'jobs', 'inbox', '.git', '.gitignore', '.gitattributes'].includes(f));

export function init(root, { remote = 'origin', adopt = false } = {}) {
  const stateDir = path.join(root, '.inchstone');
  excludeFromProject(root);
  if (enabled(stateDir)) { configure(stateDir); return { ok: true, created: false, joined: false, already: true, ...status(stateDir) }; }
  const url = tryGit(root, ['remote', 'get-url', remote]);
  if (!url.ok) return { ok: false, reason: `The project has no "${remote}" remote. Add one (git remote add ${remote} <url>) so the team can share Inchstone state.` };
  const remoteHas = tryGit(root, ['ls-remote', '--heads', url.out, BRANCH]);
  if (!remoteHas.ok) return { ok: false, reason: `Cannot reach ${remote}: ${remoteHas.err}` };
  const exists = !!remoteHas.out;
  let backup = '';
  if (exists && hasLocalState(stateDir)) {
    if (!adopt) return { ok: false, reason: `The team already shares Inchstone state on ${remote}/${BRANCH}, and this clone has its own .inchstone/. Run again with --adopt to use the team's state (your local copy is kept in .inchstone.backup-<time>/).` };
    backup = path.join(root, `.inchstone.backup-${now().replace(/[-:]/g, '')}`);
    fs.renameSync(stateDir, backup);
  }
  fs.mkdirSync(stateDir, { recursive: true });
  git(stateDir, ['init', '-q']);
  git(stateDir, ['remote', 'add', 'origin', url.out]);
  const id = identity(root);
  if (exists) {
    git(stateDir, ['fetch', '-q', 'origin', BRANCH]);
    git(stateDir, ['checkout', '-q', '-b', BRANCH, '--track', `origin/${BRANCH}`]);
    configure(stateDir);
  } else {
    configure(stateDir);
    git(stateDir, ['checkout', '-q', '-b', BRANCH]);
    git(stateDir, ['add', '-A']);
    git(stateDir, [...id, 'commit', '-q', '--allow-empty', '-m', 'Inchstone state: start team sync']);
    git(stateDir, ['push', '-q', '-u', 'origin', BRANCH]);
  }
  mark(stateDir);
  return { ok: true, created: !exists, joined: exists, backup: backup ? path.basename(backup) : '', ...status(stateDir) };
}

function mark(stateDir) {
  fs.mkdirSync(path.join(stateDir, 'jobs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'jobs', 'sync.json'), JSON.stringify({ lastSync: now() }));
}

function commitAll(stateDir, msg) {
  git(stateDir, ['add', '-A']);
  if (tryGit(stateDir, ['diff', '--cached', '--quiet']).ok) return false;
  git(stateDir, [...identity(path.dirname(stateDir)), 'commit', '-q', '-m', msg]);
  return true;
}

export function pull(stateDir, { message = 'state: local changes' } = {}) {
  if (!enabled(stateDir)) return { ok: true, mode: 'local' };
  configure(stateDir);
  commitAll(stateDir, message);
  const f = tryGit(stateDir, ['fetch', '-q', 'origin', BRANCH]);
  if (!f.ok) return { ok: false, reason: `Could not fetch ${BRANCH}: ${f.err}` };
  const r = tryGit(stateDir, [...identity(path.dirname(stateDir)), 'rebase', '-q', `origin/${BRANCH}`]);
  if (!r.ok) {
    const files = tryGit(stateDir, ['diff', '--name-only', '--diff-filter=U']).out.split(/\r?\n/).filter(Boolean);
    tryGit(stateDir, ['rebase', '--abort']);
    return { ok: false, reason: `Team state changed in the same place on both sides (${files.join(', ') || 'unknown files'}). Your changes are kept locally; resolve them in .inchstone/ and run sync again.`, conflicts: files };
  }
  mark(stateDir);
  return { ok: true, mode: 'team' };
}

export function push(stateDir, { message = 'state: update' } = {}) {
  if (!enabled(stateDir)) return { ok: true, mode: 'local' };
  for (let i = 0; i < 4; i++) {
    const p = pull(stateDir, { message });
    if (!p.ok) return p;
    if (!tryGit(stateDir, ['rev-list', '--count', `origin/${BRANCH}..HEAD`]).out.match(/^[1-9]/)) return { ok: true, mode: 'team', pushed: false };
    if (tryGit(stateDir, ['push', '-q', 'origin', `HEAD:${BRANCH}`]).ok) { mark(stateDir); return { ok: true, mode: 'team', pushed: true }; }
  }
  return { ok: false, reason: 'The team state kept changing while pushing; try again.' };
}

// Atomic claim of one task for `dev` (pull → check → commit → push; retry if someone pushed first).
export function claim(stateDir, taskId, dev, { take = false } = {}) {
  const file = path.join(stateDir, 'tasks.md');
  for (let i = 0; i < 6; i++) {
    if (enabled(stateDir)) { const p = pull(stateDir); if (!p.ok) return p; }
    let text; try { text = fs.readFileSync(file, 'utf8'); } catch { return { ok: false, reason: 'There is no plan (tasks.md) yet.' }; }
    const t = parseTasks(text).tasks.get(taskId);
    if (!t) return { ok: false, reason: `${taskId} is not in the plan.` };
    const v = (k) => { const x = t.fields.get(k)?.value; return NONE(x) ? '' : x; };
    const claimedBy = (v('Claimed by').split(/\s*@\s*/)[0] || '').trim(), assignee = v('Assignee');
    if (t.done) return { ok: false, reason: `${taskId} is already done.` };
    if (claimedBy && claimedBy !== dev) return { ok: false, reason: `${taskId} is already claimed by ${v('Claimed by')}.`, claimedBy };
    if (claimedBy === dev) return { ok: true, already: true, task: taskId };
    if (assignee && assignee !== dev && !take) return { ok: false, reason: `${taskId} is assigned to ${assignee}. Use take to move it to you (they lose it), or pick your own task.`, assignee };
    text = setField(text, taskId, 'Claimed by', `${dev} @ ${now()}`);
    if (!assignee || take) text = setField(text, taskId, 'Assignee', dev);
    fs.writeFileSync(file, recompute(text));
    if (!enabled(stateDir)) return { ok: true, mode: 'local', task: taskId };
    commitAll(stateDir, `claim ${taskId} by ${dev}`);
    if (tryGit(stateDir, ['push', '-q', 'origin', `HEAD:${BRANCH}`]).ok) { mark(stateDir); return { ok: true, mode: 'team', task: taskId }; }
    git(stateDir, ['reset', '-q', '--hard', 'HEAD~1']); // someone pushed first: drop our claim commit, pull and check again
  }
  return { ok: false, reason: 'Could not claim: the team state kept changing. Try again.' };
}

export function release(stateDir, taskId, dev) {
  if (enabled(stateDir)) { const p = pull(stateDir); if (!p.ok) return p; }
  const file = path.join(stateDir, 'tasks.md');
  let text = fs.readFileSync(file, 'utf8');
  const t = parseTasks(text).tasks.get(taskId);
  if (!t) return { ok: false, reason: `${taskId} is not in the plan.` };
  const c = t.fields.get('Claimed by')?.value || '';
  if (NONE(c)) return { ok: true, already: true };
  if (c.split(/\s*@\s*/)[0].trim() !== dev) return { ok: false, reason: `${taskId} is claimed by ${c}, not you.` };
  text = setField(text, taskId, 'Claimed by', '');
  if (/^(PROPOSED|NEEDS_HUMAN)$/.test(t.fields.get('State')?.value || '')) text = setField(text, taskId, 'State', 'TODO');
  fs.writeFileSync(file, recompute(text));
  return push(stateDir, { message: `release ${taskId} by ${dev}` });
}

export function status(stateDir) {
  if (!enabled(stateDir)) return { mode: 'local' };
  const lr = tryGit(stateDir, ['rev-list', '--left-right', '--count', `HEAD...origin/${BRANCH}`]).out.split(/\s+/);
  const dirty = !!tryGit(stateDir, ['status', '--porcelain']).out;
  let lastSync = ''; try { lastSync = JSON.parse(fs.readFileSync(path.join(stateDir, 'jobs', 'sync.json'), 'utf8')).lastSync; } catch {}
  return { mode: 'team', branch: BRANCH, ahead: Number(lr[0]) || 0, behind: Number(lr[1]) || 0, dirty, lastSync };
}
