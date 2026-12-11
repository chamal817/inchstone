// Inchstone team: members in .inchstone/team.md, who-am-I, and the deterministic
// task assigner (no LLM, no tokens). Read/write helpers only; no network.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parse as parseTasks, setField, recompute, sizePoints } from './tasksmd.mjs';

export const ROLES = ['lead', 'developer', 'frontend', 'backend', 'fullstack', 'qa', 'devops'];
export const SKILLS = ['frontend', 'backend', 'fullstack', 'data', 'devops', 'qa', 'mobile', 'design'];
const NONE = (v) => v == null || /^[—–-]*$/.test(String(v).trim());
const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');

export function gitUserName(cwd) {
  try { return execFileSync('git', ['config', 'user.name'], { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; }
}
const initials = (name) => (String(name).split(/\s+/).filter(Boolean).map((w) => w[0]).join('') || 'dev').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4) || 'dev';

// ---------- team.md ----------
export function readTeam(stateDir) {
  const file = path.join(stateDir, 'team.md');
  let md = null; try { md = fs.readFileSync(file, 'utf8'); } catch {}
  const team = { exists: !!md, sync: '', updated: '', members: [] };
  if (!md) return team;
  team.sync = (md.match(/^-\s*Sync:\s*(.+)$/m) || [])[1]?.trim() || '';
  team.updated = (md.match(/^-\s*Updated:\s*(.+)$/m) || [])[1]?.trim() || '';
  const sec = md.slice(md.search(/^## Members/m) >= 0 ? md.search(/^## Members/m) : md.length);
  const rows = sec.split(/\r?\n/).filter((l) => /^\|/.test(l) && !/^\|\s*-/.test(l)).slice(1);
  for (const r of rows) {
    const c = r.split('|').slice(1, -1).map((x) => x.trim());
    if (!c[0]) continue;
    team.members.push({ id: c[0], name: c[1] || c[0], gitName: NONE(c[2]) ? '' : c[2], role: c[3] || 'developer', skills: NONE(c[4]) ? [] : c[4].split(/\s*,\s*/).filter(Boolean), capacity: Math.max(1, Math.min(5, Number(c[5]) || 2)), status: (c[6] || 'ACTIVE').toUpperCase() });
  }
  return team;
}

export function writeTeam(stateDir, team) {
  const cell = (s) => String(s ?? '').replace(/[|\r\n]/g, ' ').trim() || '—';
  const md = `# Inchstone Team

- Sync: ${team.sync || 'local only'}
- Updated: ${now()}

## Members

| ID | Name | Git name | Role | Skills | Capacity | Status |
|---|---|---|---|---|---|---|
${team.members.map((m) => `| ${m.id} | ${cell(m.name)} | ${cell(m.gitName)} | ${cell(m.role)} | ${cell(m.skills.join(', '))} | ${m.capacity} | ${m.status} |`).join('\n')}
`;
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'team.md'), md);
}

// Who is running this? Team member matched by git user.name, else INCHSTONE_DEV, else initials.
export function whoami(stateDir, { gitName = gitUserName(path.dirname(stateDir)), env = process.env } = {}) {
  const team = readTeam(stateDir);
  if (env.INCHSTONE_DEV) {
    const id = env.INCHSTONE_DEV.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4) || 'dev';
    return { id, member: team.members.find((m) => m.id === id) || null, team: team.exists };
  }
  if (team.exists && gitName) {
    const m = team.members.find((x) => x.gitName && x.gitName.toLowerCase() === gitName.toLowerCase());
    if (m) return { id: m.id, member: m, team: true };
  }
  return { id: initials(gitName || env.USER || env.USERNAME || 'dev'), member: null, team: team.exists };
}

const cleanName = (s) => String(s || '').replace(/[^\p{L}\p{N} .'_-]/gu, '').trim().slice(0, 60);

export function addMember(stateDir, { name, gitName, role = 'developer', skills = [], capacity = 2, id } = {}) {
  const team = readTeam(stateDir);
  name = cleanName(name); gitName = cleanName(gitName || name);
  if (!name) throw new Error('A member needs a name');
  if (!ROLES.includes(role)) throw new Error(`Role must be one of: ${ROLES.join(', ')}`);
  skills = [].concat(skills).flatMap((s) => String(s).split(/\s*,\s*/)).map((s) => s.toLowerCase().trim()).filter(Boolean);
  const bad = skills.filter((s) => !SKILLS.includes(s)); if (bad.length) throw new Error(`Unknown skill(s): ${bad.join(', ')}. Use: ${SKILLS.join(', ')}`);
  capacity = Math.max(1, Math.min(5, Math.round(Number(capacity) || 2)));
  const existing = team.members.find((m) => m.gitName.toLowerCase() === gitName.toLowerCase());
  if (existing) { Object.assign(existing, { name, role, skills, capacity, status: 'ACTIVE' }); writeTeam(stateDir, team); return existing; }
  let base = (id || initials(name)).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4) || 'dev', uid = base, n = 2;
  while (team.members.some((m) => m.id === uid)) uid = base.slice(0, 3) + n++;
  const m = { id: uid, name, gitName, role, skills, capacity, status: 'ACTIVE' };
  team.members.push(m); writeTeam(stateDir, team);
  return m;
}

// Deactivate a member (kept for history) and unassign their tasks that are not started.
export function removeMember(stateDir, id) {
  const team = readTeam(stateDir);
  const m = team.members.find((x) => x.id === id); if (!m) throw new Error(`No member ${id}`);
  m.status = 'INACTIVE'; writeTeam(stateDir, team);
  const file = path.join(stateDir, 'tasks.md');
  let text; try { text = fs.readFileSync(file, 'utf8'); } catch { return { member: m, released: [] }; }
  const released = [];
  for (const t of parseTasks(text).tasks.values()) {
    const a = t.fields.get('Assignee')?.value, c = t.fields.get('Claimed by')?.value;
    if (!t.done && a === id && NONE(c)) { text = setField(text, t.id, 'Assignee', ''); released.push(t.id); }
  }
  fs.writeFileSync(file, recompute(text));
  return { member: m, released };
}

// ---------- assignment ----------
const FRONT = /\b(ui|component|components|page|pages|layout|screen|form|style|styles|css|tailwind|theme|tokens|view|frontend|client|app\/|\.tsx|\.jsx|\.vue|\.svelte)\b/i;
const BACK = /\b(api|server|route|routes|endpoint|db|database|schema|model|prisma|migration|auth|session|service|backend|worker|queue|\.sql|controller)\b/i;
function taskSkill(t) {
  const s = `${t.title} ${t.fields.get('Files')?.value || ''}`;
  const f = FRONT.test(s), b = BACK.test(s);
  return f && !b ? 'frontend' : b && !f ? 'backend' : '';
}
const fits = (m, skill) => !skill || m.skills.includes(skill) || m.skills.includes('fullstack') || m.role === 'fullstack' || m.role === skill;

// Assign open tasks to active members, balancing load by size and capacity, preferring the
// member who has the task's dependency (fewer hand-offs) and a matching skill.
export function planAssignments(tasksText, members, { rebalance = false } = {}) {
  const active = members.filter((m) => m.status === 'ACTIVE');
  if (!active.length) throw new Error('No active team members. Add members first.');
  const p = parseTasks(tasksText);
  const ids = new Set(active.map((m) => m.id));
  const val = (t, k) => { const v = t.fields.get(k)?.value; return NONE(v) ? '' : v; };
  const load = Object.fromEntries(active.map((m) => [m.id, 0]));
  const owner = {};
  const open = [...p.tasks.values()].filter((t) => !t.done);
  const movable = (t) => !val(t, 'Claimed by') && /^(TODO|BLOCKED)?$/.test(val(t, 'State') || 'TODO');
  for (const t of p.tasks.values()) {
    const a = val(t, 'Assignee') || (val(t, 'Claimed by').split(/\s*@\s*/)[0] || '').trim();
    const keep = a && ids.has(a) && (!rebalance || !movable(t) || t.done);
    if (keep) { owner[t.id] = a; if (!t.done) load[a] += sizePoints(val(t, 'Size')); }
  }
  const changes = [];
  for (const t of open) {
    if (owner[t.id] || !movable(t)) continue;
    const skill = taskSkill(t);
    const deps = (val(t, 'Depends on').match(/\bM\d+-T\d+\b/g) || []);
    let best = null, bestScore = Infinity;
    active.forEach((m, order) => {
      const cont = deps.some((d) => owner[d] === m.id) ? 1 : 0;
      const score = load[m.id] / m.capacity - 1.5 * cont - (skill && fits(m, skill) ? 1 : 0) + order * 1e-6;
      if (score < bestScore) { bestScore = score; best = m; }
    });
    owner[t.id] = best.id; load[best.id] += sizePoints(val(t, 'Size'));
    if (val(t, 'Assignee') !== best.id) changes.push({ task: t.id, from: val(t, 'Assignee'), to: best.id });
  }
  return { changes, load };
}

export function applyAssignments(stateDir, changes) {
  const file = path.join(stateDir, 'tasks.md');
  let text = fs.readFileSync(file, 'utf8');
  for (const c of changes) text = setField(text, c.task, 'Assignee', c.to);
  fs.writeFileSync(file, text);
}

export function setAssignee(stateDir, taskId, memberId) {
  const team = readTeam(stateDir);
  if (memberId && !team.members.some((m) => m.id === memberId && m.status === 'ACTIVE')) throw new Error(`${memberId} is not an active team member`);
  const file = path.join(stateDir, 'tasks.md');
  const text = fs.readFileSync(file, 'utf8');
  const t = parseTasks(text).tasks.get(taskId); if (!t) throw new Error(`No task ${taskId}`);
  const claim = t.fields.get('Claimed by')?.value;
  if (!NONE(claim) && !t.done) throw new Error(`${taskId} is already being worked on (${claim}); release it first`);
  fs.writeFileSync(file, setField(text, taskId, 'Assignee', memberId || ''));
}
