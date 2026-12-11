// Team mode, end to end with real git: a bare "remote", two member clones (Ann and Bob),
// shared state on inchstone/state, auto-assignment, a simultaneous claim race, and
// field-level merging of tasks.md. Run: node tests/team.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { merge3, getTask } from '../scripts/lib/tasksmd.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEAM = path.join(root, 'scripts/team.mjs'), SYNC = path.join(root, 'scripts/sync.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'inch-team-'));
const git = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const run = (cwd, script, ...a) => { try { return { code: 0, out: execFileSync(process.execPath, [script, ...a], { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString() }; } catch (e) { return { code: e.status, out: String(e.stdout), err: String(e.stderr) }; } };
const runAsync = (cwd, script, ...a) => new Promise((res) => { const p = spawn(process.execPath, [script, ...a], { cwd }); let o = ''; p.stdout.on('data', (d) => { o += d; }); p.on('close', (code) => res({ code, json: JSON.parse(o) })); });
const tasks = (dir) => fs.readFileSync(path.join(dir, '.inchstone/tasks.md'), 'utf8');

// remote + Ann's clone with code on main and the sample plan in .inchstone/
const remote = path.join(tmp, 'remote.git'); git(tmp, 'init', '-q', '--bare', remote);
const A = path.join(tmp, 'ann'), B = path.join(tmp, 'bob'), Z = path.join(tmp, 'zed');
git(tmp, 'clone', '-q', remote, A);
git(A, 'config', 'user.name', 'Ann Lee'); git(A, 'config', 'user.email', 'ann@example.test'); git(A, 'checkout', '-q', '-b', 'main');
fs.writeFileSync(path.join(A, 'README.md'), '# shop\n'); git(A, 'add', '.'); git(A, 'commit', '-q', '-m', 'init'); git(A, 'push', '-q', '-u', 'origin', 'main');
fs.cpSync(path.join(root, 'tests/fixtures/sample-state'), path.join(A, '.inchstone'), { recursive: true });
fs.rmSync(path.join(A, '.inchstone/team.md')); // start without the fixture's sample team and its assignees
fs.writeFileSync(path.join(A, '.inchstone/tasks.md'), fs.readFileSync(path.join(A, '.inchstone/tasks.md'), 'utf8').replace(/^\s+- Assignee: .*\r?\n/gm, ''));

// team members (Ann adds both)
assert.equal(run(A, TEAM, 'add', '--name', 'Ann Lee', '--role', 'lead', '--skills', 'fullstack', '--capacity', '2').code, 0);
assert.equal(run(A, TEAM, 'add', '--name', 'Bob Ray', '--role', 'frontend', '--skills', 'frontend', '--capacity', '2').code, 0);
assert.equal(run(A, TEAM, 'add', '--name', 'Bad|Name', '--role', 'boss').code, 1, 'role is validated');
assert.equal(run(A, TEAM, 'whoami').out.trim(), 'al');

// Ann starts sharing; the project ignores .inchstone/ so code branches never carry it
let r = JSON.parse(run(A, SYNC, 'init').out); assert.equal(r.ok, true); assert.equal(r.created, true);
assert.match(fs.readFileSync(path.join(A, '.git/info/exclude'), 'utf8'), /^\.inchstone\/$/m);
assert.match(git(A, 'ls-remote', '--heads', 'origin'), /refs\/heads\/inchstone\/state/);
assert.equal(git(A, 'status', '--porcelain'), '', 'the code repo does not see .inchstone/');

// Bob joins from his own clone
git(tmp, 'clone', '-q', remote, B); git(B, 'config', 'user.name', 'Bob Ray'); git(B, 'config', 'user.email', 'bob@example.test');
r = JSON.parse(run(B, SYNC, 'init').out); assert.equal(r.joined, true);
assert.equal(run(B, TEAM, 'whoami').out.trim(), 'br');
assert.ok(fs.existsSync(path.join(B, '.inchstone/tasks.md')), 'Bob has the plan');

// a stranger is told to ask for an invite
git(tmp, 'clone', '-q', remote, Z); git(Z, 'config', 'user.name', 'Zed Q'); run(Z, SYNC, 'init');
assert.equal(run(Z, TEAM, 'whoami').code, 3, 'non-members are stopped');

// Ann auto-assigns; work is balanced and every open, unclaimed task gets an owner
r = JSON.parse(run(A, TEAM, 'assign', '--sync').out);
assert.ok(r.changes.length >= 5, 'tasks assigned'); assert.equal(r.sync.pushed, true);
assert.ok(Math.abs(r.load.al / 2 - r.load.br / 2) <= 2, `balanced load ${JSON.stringify(r.load)}`);
assert.equal(getTask(tasks(A), 'M1-T02').fields.Assignee, getTask(tasks(A), 'M1-T01').fields.Assignee || 'al', 'a task goes to whoever owns its dependency when possible');
assert.equal(JSON.parse(run(B, SYNC, 'pull').out).ok, true);
assert.equal(getTask(tasks(B), 'M2-T01').fields.Assignee, getTask(tasks(A), 'M2-T01').fields.Assignee, 'Bob sees the assignment');

// claiming someone else's task is refused unless taken over
const owner = getTask(tasks(A), 'M2-T01').fields.Assignee, other = owner === 'al' ? B : A, otherId = owner === 'al' ? 'br' : 'al';
r = run(other, SYNC, 'claim', 'M2-T01', '--dev', otherId); assert.equal(r.code, 1); assert.match(JSON.parse(r.out).reason, /assigned to/);

// race: both claim the same unassigned task at the same moment — exactly one wins
assert.equal(run(A, TEAM, 'set-assignee', 'M2-T01', '-', '--sync').code, 0);
run(B, SYNC, 'pull');
const [ca, cb] = await Promise.all([runAsync(A, SYNC, 'claim', 'M2-T01', '--dev', 'al'), runAsync(B, SYNC, 'claim', 'M2-T01', '--dev', 'br')]);
assert.equal([ca, cb].filter((x) => x.json.ok).length, 1, `exactly one claim wins: ${JSON.stringify([ca.json, cb.json])}`);
const winner = ca.json.ok ? 'al' : 'br';
run(A, SYNC, 'pull'); run(B, SYNC, 'pull');
assert.match(getTask(tasks(A), 'M2-T01').fields['Claimed by'], new RegExp(`^${winner} @`));
assert.equal(getTask(tasks(A), 'M2-T01').fields['Claimed by'], getTask(tasks(B), 'M2-T01').fields['Claimed by'], 'both clones agree');

// parallel edits to different tasks merge without conflicts (field-level driver; log is a union)
const edit = (dir, id, field, value) => { const f = path.join(dir, '.inchstone/tasks.md'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(new RegExp(`(\\*\\*${id}\\*\\*[\\s\\S]*?- ${field}: )[^\\n]*`), `$1${value}`)); };
edit(A, 'M0-T04', 'Notes', 'Ann: waiting on CORS answer');
fs.appendFileSync(path.join(A, '.inchstone/activity.log'), '2026-12-09T10:00:00Z | run | ANN_EVENT | - | a\n');
edit(B, 'M2-T03', 'Notes', 'Bob: design ready');
fs.appendFileSync(path.join(B, '.inchstone/activity.log'), '2026-12-09T10:00:01Z | run | BOB_EVENT | - | b\n');
assert.equal(JSON.parse(run(A, SYNC, 'push', '-m', 'ann notes').out).ok, true);
r = JSON.parse(run(B, SYNC, 'push', '-m', 'bob notes').out); assert.equal(r.ok, true, JSON.stringify(r));
run(A, SYNC, 'pull');
for (const dir of [A, B]) {
  assert.match(getTask(tasks(dir), 'M0-T04').fields.Notes, /Ann: waiting/);
  assert.match(getTask(tasks(dir), 'M2-T03').fields.Notes, /Bob: design ready/);
  const log = fs.readFileSync(path.join(dir, '.inchstone/activity.log'), 'utf8');
  assert.match(log, /ANN_EVENT/); assert.match(log, /BOB_EVENT/);
}

// adjacent fields of the same task (a plain git merge would conflict here): only the field driver merges this
edit(A, 'M3-T02', 'Branch', 'feat/al-task-m3-t02-pay');
edit(B, 'M3-T02', 'Claimed by', 'br @ 2026-12-09T11:00:00Z');
assert.equal(JSON.parse(run(A, SYNC, 'push').out).ok, true);
r = JSON.parse(run(B, SYNC, 'push').out); assert.equal(r.ok, true, 'adjacent edits merge: ' + JSON.stringify(r));
run(A, SYNC, 'pull');
assert.equal(getTask(tasks(A), 'M3-T02').fields.Branch, 'feat/al-task-m3-t02-pay');
assert.match(getTask(tasks(A), 'M3-T02').fields['Claimed by'], /^br @/);

// merge3 rules: earlier claim wins, a finished task stays finished, Module Index recomputed
const base = tasks(A);
const o = base.replace(/(\*\*M2-T02\*\*[\s\S]*?- Claimed by: )[^\n]*/, '$1al @ 2026-12-09T10:00:05Z');
const t = base.replace(/(\*\*M2-T02\*\*[\s\S]*?- Claimed by: )[^\n]*/, '$1br @ 2026-12-09T10:00:01Z').replace('- [ ] **M0-T04**', '- [x] **M0-T04**');
const m = merge3(base, o, t);
assert.equal(m.ok, true); assert.match(getTask(m.text, 'M2-T02').fields['Claimed by'], /^br @/);
assert.equal(getTask(m.text, 'M0-T04').done, true); assert.match(m.text, /\| M0 \| Common \| — \| 4\/4 \| \[COMPLETED\] \|/);

// solo mode still works without sync
const S = path.join(tmp, 'solo'); fs.mkdirSync(S); fs.cpSync(path.join(root, 'tests/fixtures/sample-state'), path.join(S, '.inchstone'), { recursive: true });
r = JSON.parse(run(S, SYNC, 'claim', 'M2-T01', '--dev', 'ab').out); assert.equal(r.ok, true); assert.equal(r.mode, 'local');
assert.equal(JSON.parse(run(S, SYNC, 'pull').out).mode, 'local');

fs.rmSync(tmp, { recursive: true, force: true });
console.log('team test passed');
