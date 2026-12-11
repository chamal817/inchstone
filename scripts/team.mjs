#!/usr/bin/env node
// Inchstone team CLI (deterministic, no LLM).
//   node team.mjs whoami [--json]
//   node team.mjs list
//   node team.mjs add --name "Ann Lee" [--git-name "Ann Lee"] [--role developer] [--skills frontend,backend] [--capacity 2]
//   node team.mjs remove <id>
//   node team.mjs assign [--rebalance] [--dry-run]
//   node team.mjs set-assignee <task-id> <member-id|->
// Common flags: --state <dir> (default ./.inchstone), --sync (push the team state afterwards)

import fs from 'node:fs';
import path from 'node:path';
import { readTeam, whoami, addMember, removeMember, planAssignments, applyAssignments, setAssignee, ROLES, SKILLS } from './lib/team.mjs';
import { listTasks } from './lib/tasksmd.mjs';
import { push } from './lib/sync.mjs';

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); if (i < 0) return undefined; const v = argv[i + 1]; argv.splice(i, v && !v.startsWith('--') ? 2 : 1); return v && !v.startsWith('--') ? v : true; };
const STATE = path.resolve(flag('--state') || '.inchstone');
const SYNC = !!flag('--sync'), JSON_OUT = !!flag('--json');
const [cmd, ...rest] = argv;
const out = (o) => console.log(JSON.stringify(o, null, 2));
const fail = (msg, code = 1) => { console.error(msg); process.exit(code); };
const log = (event, ref, msg) => {
  const ts = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  fs.mkdirSync(STATE, { recursive: true });
  fs.appendFileSync(path.join(STATE, 'activity.log'), `${ts} | ${'team'.padEnd(17)} | ${event.padEnd(18)} | ${String(ref).padEnd(10)} | ${String(msg).replace(/[\r\n|]+/g, ' ')}\n`);
};
const finish = (result, message) => {
  if (SYNC) { const s = push(STATE, { message }); if (!s.ok) { result.sync = s; out(result); process.exit(1); } result.sync = s; }
  out(result);
};

try {
  switch (cmd) {
    case 'whoami': {
      const w = whoami(STATE);
      if (JSON_OUT) { out(w); break; }
      if (w.team && !w.member) fail(`You are not a member of this Inchstone team (git user.name does not match anyone in .inchstone/team.md). Ask a team member to run: /inchstone:team add "<your name>"`, 3);
      console.log(w.id);
      break;
    }
    case 'list': {
      const team = readTeam(STATE);
      let tasks = []; try { tasks = listTasks(fs.readFileSync(path.join(STATE, 'tasks.md'), 'utf8')); } catch {}
      out({ ...team, members: team.members.map((m) => {
        const mine = tasks.filter((t) => t.fields.Assignee === m.id);
        return { ...m, assigned: mine.filter((t) => !t.done).length, done: mine.filter((t) => t.done).length, working: tasks.filter((t) => !t.done && (t.fields['Claimed by'] || '').startsWith(m.id + ' ')).map((t) => t.id) };
      }), unassigned: tasks.filter((t) => !t.done && !t.fields.Assignee).map((t) => t.id), roles: ROLES, skills: SKILLS });
      break;
    }
    case 'add': {
      const m = addMember(STATE, { name: flag('--name'), gitName: flag('--git-name'), role: flag('--role') || 'developer', skills: flag('--skills') || [], capacity: flag('--capacity') || 2, id: flag('--id') });
      log('TEAM_MEMBER_ADDED', m.id, `${m.name} (${m.role}; ${m.skills.join(', ') || 'no skills listed'}; capacity ${m.capacity})`);
      finish({ ok: true, member: m }, `team: add ${m.id}`);
      break;
    }
    case 'remove': {
      if (!rest[0]) fail('Usage: remove <member-id>');
      const r = removeMember(STATE, rest[0]);
      log('TEAM_MEMBER_REMOVED', r.member.id, `${r.member.name} set INACTIVE; unassigned ${r.released.join(', ') || 'nothing'}`);
      finish({ ok: true, ...r }, `team: remove ${r.member.id}`);
      break;
    }
    case 'assign': {
      const rebalance = !!flag('--rebalance'), dry = !!flag('--dry-run');
      const text = fs.readFileSync(path.join(STATE, 'tasks.md'), 'utf8');
      const plan = planAssignments(text, readTeam(STATE).members, { rebalance });
      if (!dry && plan.changes.length) { applyAssignments(STATE, plan.changes); log('TASKS_ASSIGNED', '-', `${plan.changes.length} task(s)${rebalance ? ' (rebalanced)' : ''}: ${plan.changes.map((c) => `${c.task}→${c.to}`).join(', ')}`); }
      if (dry) out({ ok: true, dryRun: true, ...plan }); else finish({ ok: true, ...plan }, `team: assign ${plan.changes.length} task(s)`);
      break;
    }
    case 'set-assignee': {
      const [task, who] = rest;
      if (!/^M\d+-T\d+$/.test(task || '') || !who) fail('Usage: set-assignee <task-id> <member-id|->');
      setAssignee(STATE, task, who === '-' ? '' : who);
      log('TASK_ASSIGNED', task, who === '-' ? 'unassigned' : `assigned to ${who}`);
      finish({ ok: true, task, assignee: who === '-' ? '' : who }, `team: ${task} → ${who}`);
      break;
    }
    default:
      fail('Usage: team.mjs whoami|list|add|remove|assign|set-assignee  (see the header of this file)');
  }
} catch (e) { fail(e.message); }
