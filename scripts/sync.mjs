#!/usr/bin/env node
// Inchstone team state sync (deterministic, no LLM). Prints JSON; exit 0 = ok, 1 = not ok.
//   node sync.mjs init [--remote origin] [--adopt]   share .inchstone/ on <remote>/inchstone/state (or join it)
//   node sync.mjs pull                                get teammates' changes (commits yours locally first)
//   node sync.mjs push [-m "message"]                 publish your changes
//   node sync.mjs claim <task-id> --dev <id> [--take] claim a task atomically (first push wins)
//   node sync.mjs release <task-id> --dev <id>
//   node sync.mjs status
// Without team sync (no .inchstone/.git) pull/push are no-ops and claim edits tasks.md locally.
// Common flag: --root <project dir> (default: current directory)

import path from 'node:path';
import fs from 'node:fs';
import { init, pull, push, claim, release, status } from './lib/sync.mjs';
import { readTeam, writeTeam } from './lib/team.mjs';

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); if (i < 0) return undefined; const v = argv[i + 1]; argv.splice(i, v && !v.startsWith('-') ? 2 : 1); return v && !v.startsWith('-') ? v : true; };
const ROOT = path.resolve(flag('--root') || '.');
const STATE = path.join(ROOT, '.inchstone');
const [cmd, arg] = argv;
const log = (event, ref, msg) => {
  if (!fs.existsSync(STATE)) return;
  const ts = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  fs.appendFileSync(path.join(STATE, 'activity.log'), `${ts} | ${'sync'.padEnd(17)} | ${event.padEnd(18)} | ${String(ref).padEnd(10)} | ${String(msg).replace(/[\r\n|]+/g, ' ')}\n`);
};
const done = (r) => { console.log(JSON.stringify(r, null, 2)); process.exit(r.ok === false ? 1 : 0); };

try {
  switch (cmd) {
    case 'init': {
      const remote = flag('--remote') || 'origin';
      if (!/^[\w.-]+$/.test(remote)) done({ ok: false, reason: 'Invalid remote name' });
      const r = init(ROOT, { remote, adopt: !!flag('--adopt') });
      if (r.ok && r.created) {
        const team = readTeam(STATE); if (team.exists) { team.sync = `inchstone/state on ${remote}`; writeTeam(STATE, team); }
        log('TEAM_SYNC_STARTED', '-', `state shared on ${remote}/inchstone/state`); push(STATE, { message: 'team: sync started' });
      } else if (r.ok && r.joined) log('TEAM_SYNC_JOINED', '-', `joined ${remote}/inchstone/state${r.backup ? `; local copy in ${r.backup}` : ''}`);
      done(r);
      break;
    }
    case 'pull': done(pull(STATE));
    case 'push': done(push(STATE, { message: flag('-m') || 'state: update' }));
    case 'claim': case 'release': {
      const dev = flag('--dev'), take = !!flag('--take');
      if (!/^M\d+-T\d+$/.test(arg || '') || !/^[a-z0-9]{1,4}$/.test(dev || '')) done({ ok: false, reason: `Usage: ${cmd} <task-id> --dev <id>` });
      if (cmd === 'claim') { const r = claim(STATE, arg, dev, { take }); if (r.ok && !r.already) log('TASK_CLAIMED', arg, `claimed by ${dev}${take ? ' (taken over)' : ''}${r.mode === 'team' ? ' (pushed)' : ''}`); else if (!r.ok) log('CLAIM_REFUSED', arg, r.reason); done(r); }
      const r = release(STATE, arg, dev); if (r.ok) log('TASK_RELEASED', arg, `released by ${dev}`); done(r);
      break;
    }
    case 'status': done({ ok: true, ...status(STATE) });
    default: done({ ok: false, reason: 'Usage: sync.mjs init|pull|push|claim|release|status' });
  }
} catch (e) { done({ ok: false, reason: e.message }); }
