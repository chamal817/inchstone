// Tests for scripts/server.mjs in --dry-run mode (no real Claude session is started).
// Run: node tests/server.test.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'inch-server-'));
fs.cpSync(path.join(root, 'tests/fixtures/sample-state'), path.join(proj, '.inchstone'), { recursive: true });

// a small git history: base commit, a merged task branch and an unmerged one
import { execFileSync } from 'node:child_process';
const g = (...a) => execFileSync('git', ['-c', 'user.name=Test Dev', '-c', 'user.email=dev@example.com', '-c', 'init.defaultBranch=main', ...a], { cwd: proj, stdio: 'pipe' }).toString();
g('init', '-q'); fs.writeFileSync(path.join(proj, '.gitignore'), '.inchstone/\n'); fs.writeFileSync(path.join(proj, 'app.ts'), 'export const a = 1;\n');
g('add', '.'); g('commit', '-qm', 'chore: initial commit');
g('switch', '-qc', 'feat/ab-task-m0-t01-scaffold'); fs.writeFileSync(path.join(proj, 'app.ts'), 'export const a = 2;\nexport const b = 3;\n');
g('commit', '-qam', 'feat(M0-T01): Scaffold Next.js project'); g('switch', '-q', 'main'); g('merge', '-q', '--no-ff', '-m', 'Merge M0-T01', 'feat/ab-task-m0-t01-scaffold');
g('switch', '-qc', 'feat/ab-task-m1-t01-user-model'); fs.writeFileSync(path.join(proj, 'user.ts'), 'export type User = { id: string };\n'); g('add', '.'); g('commit', '-qm', 'feat(M1-T01): Prisma user model');
g('switch', '-q', 'main');

const srv = spawn(process.execPath, [path.join(root, 'scripts/server.mjs'), '--state', path.join(proj, '.inchstone'), '--port', '0', '--dry-run', '--dev', 'ab'], { stdio: ['ignore', 'pipe', 'pipe'] });
const url = await new Promise((res, rej) => {
  let out = '';
  srv.stdout.on('data', (d) => { out += d; const m = out.match(/(http:\/\/127\.0\.0\.1:\d+)\/\?t=([\w-]+)/); if (m) res({ base: m[1], token: m[2] }); });
  srv.stderr.on('data', (d) => rej(new Error(String(d))));
  setTimeout(() => rej(new Error('server did not start')), 8000);
});
const H = { 'X-Inchstone-Token': url.token };
const get = (p, h = H) => fetch(url.base + p, { headers: h });
const post = (p, body, h = H) => fetch(url.base + p, { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

try {
  // auth
  assert.equal((await get('/')).status, 403, 'page without token');
  const page = await get('/?t=' + url.token, {});
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /"live":\{"token"/, 'live page carries the token');
  new Function(html.split('<script>')[1].split('</script>')[0]);
  assert.equal((await get('/api/state', {})).status, 401, 'api without token');
  assert.equal((await post('/api/jobs', { action: 'next' }, { ...H, Origin: 'http://evil.example' })).status, 403, 'cross-origin post');

  // state includes architecture, PRD and pipeline
  const st = await (await get('/api/state')).json();
  assert.equal(st.state.architecture.components.length, 5);
  assert.deepEqual(st.state.architecture.components[1].talksTo, ['C3', 'C4', 'C5']);
  assert.equal(st.state.prd.title, 'Corner Shop — online store');
  assert.equal(st.state.pipeline.awaitingHuman, 1);
  assert.equal(st.state.architecture.flows.length, 4);
  assert.deepEqual(st.state.architecture.flows[2].path, ['C1', 'C2', 'C4', 'C2', 'C3']);
  assert.equal(st.state.architecture.decisions.length, 3);
  assert.equal((await post('/api/jobs', { action: 'architect', path: '../../etc/passwd' })).status, 400, 'architect path validation');

  // file viewer is confined to .inchstone/*.md
  assert.equal((await get('/api/file?path=proposals/PROP-M1-T01.md')).status, 200);
  assert.equal((await get('/api/file?path=reviews/M0-T04.md')).status, 200, 'review record opens');
  assert.equal((await get('/api/file?path=../package.json')).status, 400);
  assert.equal((await get('/api/file?path=..%2F..%2Fsecret.md')).status, 400);

  // action validation
  assert.equal((await post('/api/jobs', { action: 'run', id: 'PROP-M1-T01; rm -rf /' })).status, 400, 'bad proposal id');
  assert.equal((await post('/api/jobs', { action: 'shell', id: 'x' })).status, 400, 'unknown action');

  // run a job (dry run) and read its events
  const r = await (await post('/api/jobs', { action: 'revise', id: 'PROP-M1-T01', text: 'Use a modal\nnot a page' })).json();
  assert.equal(r.job.prompt, '/inchstone:revise PROP-M1-T01 Use a modal not a page');
  assert.equal((await post('/api/jobs', { action: 'next' })).status, 409, 'one job at a time');
  const events = await (await get(`/api/jobs/${r.job.id}/events?t=${url.token}`, {})).text();
  assert.match(events, /Dry run of: \/inchstone:revise PROP-M1-T01 Use a modal not a page/);
  assert.match(events, /"kind":"end","ok":true/);

  // team API
  const team = (body) => post('/api/team', body);
  assert.deepEqual((await (await get('/api/state')).json()).sync, { mode: 'local' }, 'not shared yet');
  const add = await (await team({ op: 'add', name: 'Cara Diaz', role: 'backend', skills: ['backend'], capacity: 1 })).json();
  assert.equal(add.member.id, 'cd'); assert.deepEqual(add.member.skills, ['backend']);
  assert.equal((await team({ op: 'add', name: 'X', role: 'boss' })).status, 400, 'role validation');
  assert.equal((await team({ op: 'add', name: 'Y', skills: ['hacking'] })).status, 400, 'skill validation');
  assert.equal((await team({ op: 'add', name: '' })).status, 400, 'name required');
  assert.equal((await team({ op: 'give', task: 'M2-T02', member: 'cd' })).status, 200);
  let s2 = (await (await get('/api/state')).json()).state;
  assert.equal(s2.tasks.find((t) => t.id === 'M2-T02').assignee, 'cd');
  assert.ok(s2.team.members.find((m) => m.id === 'cd').assigned.includes('M2-T02'));
  assert.equal((await team({ op: 'give', task: 'M1-T03', member: 'ab' })).status, 400, 'a claimed task cannot move');
  assert.equal((await team({ op: 'give', task: 'M1-T01; rm -rf /', member: 'ab' })).status, 400, 'task id validation');
  assert.equal((await team({ op: 'give', task: 'M2-T02', member: 'nobody' })).status, 400, 'member must exist');
  const rm = await (await team({ op: 'remove', id: 'cd' })).json();
  assert.deepEqual(rm.released, ['M2-T02'], 'removing a member frees their unstarted tasks');
  const tasksBefore = fs.readFileSync(path.join(proj, '.inchstone/tasks.md'), 'utf8');
  const dry = await (await team({ op: 'assign', dryRun: true })).json();
  assert.ok(dry.changes.length > 0 && dry.dryRun); assert.equal(fs.readFileSync(path.join(proj, '.inchstone/tasks.md'), 'utf8'), tasksBefore, 'dry run changes nothing');
  assert.ok(dry.changes.every((c) => c.to === 'ab' || c.to === 'xy'), 'inactive members get nothing');
  await team({ op: 'assign' });
  s2 = (await (await get('/api/state')).json()).state;
  assert.deepEqual(s2.team.unassigned, [], 'every open task has an owner');
  assert.equal((await team({ op: 'sync' })).status, 400, 'sync needs sharing first');
  assert.equal((await team({ op: 'share' })).status, 400, 'no sharing in dry-run');
  assert.equal((await team({ op: 'eval' })).status, 400, 'unknown op');
  assert.equal((await get('/api/file?path=.git/config.md')).status, 400, 'nested git repo is not served');
  const tlog = fs.readFileSync(path.join(proj, '.inchstone/activity.log'), 'utf8');
  for (const e of ['TEAM_MEMBER_ADDED', 'TASK_ASSIGNED', 'TEAM_MEMBER_REMOVED', 'TASKS_ASSIGNED']) assert.match(tlog, new RegExp(e), e + ' is logged');

  // PRD: write + plan
  const w = await (await post('/api/prd', { name: 'Booking App!', text: '# Booking\n\nCustomers book appointments online with reminders.', mode: 'extend', plan: true })).json();
  assert.match(w.path, /^\.inchstone\/inbox\/\d{8}-\d{6}-booking-app\.md$/);
  assert.match(w.job.prompt, /^\/inchstone:start \.inchstone\/inbox\/.+\.md --extend$/);
  await (await get(`/api/jobs/${w.job.id}/events?t=${url.token}`, {})).text();

  // PRD: write + architecture only (after: 'architect')
  const wa = await (await post('/api/prd', { name: 'Arch', text: '# Arch only\n\nDraft the architecture for a small booking service.', mode: 'extend', after: 'architect' })).json();
  assert.match(wa.job.prompt, /^\/inchstone:architect \.inchstone\/inbox\/.+-arch\.md$/);
  await (await get(`/api/jobs/${wa.job.id}/events?t=${url.token}`, {})).text();
  const wn = await (await post('/api/prd', { name: 'Keep', text: '# Keep\n\nJust save this requirements document please.', after: 'none' })).json();
  assert.equal(wn.job, undefined, 'after: none starts no job');

  // prototype: build from a saved PRD, client feedback, the sandboxed route and client approval
  const wp = await (await post('/api/prd', { name: 'Demo', text: '# Demo\n\nA shop the client wants to see as a clickable demo first.', mode: 'extend', after: 'prototype' })).json();
  assert.match(wp.job.prompt, /^\/inchstone:prototype \.inchstone\/inbox\/.+-demo\.md$/, 'after: prototype builds the prototype');
  await (await get(`/api/jobs/${wp.job.id}/events?t=${url.token}`, {})).text();
  assert.equal((await post('/api/jobs', { action: 'prototype', path: '../../etc/passwd' })).status, 400, 'prototype path validation');
  const pf = await (await post('/api/jobs', { action: 'prototype', text: 'Bigger buttons\nand a dark theme' })).json();
  assert.equal(pf.job.prompt, '/inchstone:prototype feedback: Bigger buttons and a dark theme', 'feedback goes through as one line');
  await (await get(`/api/jobs/${pf.job.id}/events?t=${url.token}`, {})).text();
  const st0 = (await (await get('/api/state')).json()).state.prototype;
  assert.equal(st0.hasHtml, true); assert.equal(st0.status, 'DRAFT'); assert.equal(st0.screens.length, 4);
  assert.deepEqual(st0.flows[0].steps, ['S1', 'S2', 'S3', 'S4']); assert.equal(st0.feedback.length, 1);
  const livePage = await (await get('/?t=' + url.token, {})).text();
  const ptok = (livePage.match(/"proto":"([\w-]+)"/) || [])[1];
  assert.ok(ptok && ptok !== url.token, 'the prototype has its own token');
  assert.equal((await get('/prototype', {})).status, 403, 'prototype needs its token');
  assert.equal((await get('/prototype?p=' + url.token, {})).status, 403, 'the board token does not open it');
  const pr = await get('/prototype?p=' + ptok, {});
  assert.equal(pr.status, 200); assert.match(await pr.text(), /Corner Shop prototype/);
  const csp = pr.headers.get('content-security-policy') || '';
  assert.match(csp, /^sandbox allow-scripts allow-forms allow-modals;/, 'runs sandboxed'); assert.match(csp, /connect-src 'none'/, 'no network');
  assert.doesNotMatch(csp, /allow-same-origin|allow-popups|allow-top-navigation/);
  assert.equal(pr.headers.get('x-frame-options'), null, 'the board can frame it');
  assert.match((await get('/prototype?download=1&p=' + ptok, {})).headers.get('content-disposition') || '', /attachment; filename=".+-prototype\.html"/);
  assert.equal((await get('/api/file?path=prototype/prototype.md')).status, 200, 'prototype.md opens in the viewer');
  assert.equal((await post('/api/prototype', { op: 'delete' })).status, 400, 'unknown prototype op');
  const ap = await (await post('/api/prototype', { op: 'approve', note: 'Signed off by the client | on a call' })).json();
  assert.equal(ap.prototype.status, 'APPROVED');
  assert.equal(ap.prototype.feedback.length, 2); assert.match(ap.prototype.feedback[1].text, /^Approved: Signed off by the client \/ on a call$/);
  assert.equal(ap.prototype.screens.length, 4, 'the rest of prototype.md is kept');
  assert.match(fs.readFileSync(path.join(proj, '.inchstone/activity.log'), 'utf8'), /PROTOTYPE_APPROVED/);

  // PRD: upload a .docx (built here as a minimal zip)
  const docx = makeDocx('<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Booking</w:t></w:r></w:p><w:p><w:pPr><w:numPr/></w:pPr><w:r><w:t>Book a slot</w:t></w:r></w:p>');
  const u = await (await post('/api/prd', { file: { name: 'Spec.docx', base64: docx.toString('base64') }, plan: false })).json();
  const md = fs.readFileSync(path.join(proj, u.path), 'utf8');
  assert.match(md, /# Booking/); assert.match(md, /- Book a slot/);
  assert.equal((await post('/api/prd', { file: { name: 'evil.exe', base64: 'AAAA' } })).status, 400, 'extension whitelist');

  // git history
  const gi = await (await get('/api/git')).json();
  assert.equal(gi.available, true); assert.equal(gi.base, 'main'); assert.equal(gi.current, 'main');
  assert.equal(gi.commits.length, 4);
  const tb = gi.branches.find((b) => b.name === 'feat/ab-task-m1-t01-user-model');
  assert.equal(tb.task, 'M1-T01'); assert.equal(tb.ahead, 1); assert.equal(tb.merged, false);
  assert.equal(gi.branches.find((b) => b.name === 'feat/ab-task-m0-t01-scaffold').merged, true);
  const c = gi.commits.find((x) => x.subject === 'feat(M1-T01): Prisma user model');
  assert.equal(c.task, 'M1-T01');
  const merge = gi.commits.find((x) => x.subject === 'Merge M0-T01'); assert.equal(merge.parents.length, 2);
  const show = await (await get('/api/git/show?sha=' + c.sha)).json();
  assert.match(show.patch, /\+export type User/); assert.match(show.stat, /user\.ts/);
  assert.equal((await get('/api/git/show?sha=HEAD;rm')).status, 400, 'hash validation');
  assert.equal((await get('/api/git/show?sha=' + 'f'.repeat(40))).status, 404);

  const log = fs.readFileSync(path.join(proj, '.inchstone/activity.log'), 'utf8');
  assert.match(log, /BOARD_JOB_START/); assert.match(log, /BOARD_JOB_END/);
  assert.match(log, /BOARD_JOB_END.*tokens 1200 in \/ 300 out · \$0\.00/, 'token usage and cost are logged per run'); assert.match(log, /BOARD_PRD_SAVED/);

  // chat
  const idle = async () => { for (let i = 0; i < 100 && (await (await get('/api/jobs')).json()).running; i++) await new Promise((r) => setTimeout(r, 100)); };
  const jobText = async (id) => (await get(`/api/jobs/${id}/events?t=${url.token}`, {})).text();
  await idle();
  assert.equal((await post('/api/chat', { text: '   ' })).status, 400, 'empty message');
  let ch = await (await post('/api/chat', { text: 'Why is M2-T02 blocked?', mode: 'ask', context: 'Task M2-T02 — Product list page', contextLabel: 'M2-T02' })).json();
  assert.equal(ch.job.action, 'chat'); assert.equal(ch.job.prompt, 'Why is M2-T02 blocked?', 'the log shows only the message');
  let ev1 = await jobText(ch.job.id);
  assert.match(ev1, /You are the Inchstone assistant/, 'first turn carries the rules');
  assert.match(ev1, /Mode: ASK/); assert.match(ev1, /Context from the board:\\nTask M2-T02/);
  assert.match(ev1, /permission mode: plan/, 'ask mode is read-only');
  let cs = await (await get('/api/chat')).json();
  assert.equal(cs.session, 'dry-session-1', 'session kept for the next turn');
  assert.deepEqual(cs.messages.map((m) => m.role), ['user', 'assistant']);
  assert.equal(cs.messages[0].context, 'M2-T02'); assert.equal(cs.messages[1].text, 'Dry run finished.');
  ch = await (await post('/api/chat', { text: 'Fix it please', mode: 'fix' })).json();
  const ev2 = await jobText(ch.job.id);
  assert.doesNotMatch(ev2, /You are the Inchstone assistant/, 'later turns resume the session without repeating the rules');
  assert.match(ev2, /Mode: FIX/); assert.match(ev2, /permission mode: auto/);
  assert.equal((await (await get('/api/chat')).json()).messages.length, 4);
  assert.match(fs.readFileSync(path.join(proj, '.inchstone/activity.log'), 'utf8'), /BOARD_JOB_START.*Chat \(fix\): Fix it please/);
  const cleared = await (await post('/api/chat/new', {})).json();
  assert.deepEqual(cleared, { session: '', messages: [] }, 'new conversation');

  // run the project's app
  const wait = async (fn, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 200)); } };
  const appGet = async () => (await get('/api/app')).json();
  const appPost = (body) => post('/api/app', body);
  fs.writeFileSync(path.join(proj, 'package.json'), JSON.stringify({ scripts: { dev: 'node serve.mjs', build: 'x' } }));
  fs.writeFileSync(path.join(proj, 'serve.mjs'), "import http from 'node:http';\nconst s = http.createServer((q, r) => r.end('<h1>hello app</h1>')).listen(0, '127.0.0.1', () => console.log('ready at http://localhost:' + s.address().port + '/'));\n");
  let ai = await appGet();
  assert.deepEqual(ai.suggestions.map((x) => x.command), ['npm run dev'], 'detects the dev script');
  assert.equal(ai.status.state, 'stopped');
  assert.equal((await appPost({ op: 'start' })).status, 400, 'no command yet');
  assert.equal((await appPost({ op: 'save', command: 'node serve.mjs\nrm -rf /' })).status, 400, 'one-line command');
  assert.equal((await appPost({ op: 'save', command: 'node serve.mjs', cwd: '../other' })).status, 400, 'folder stays in the project');
  assert.equal((await appPost({ op: 'save', command: 'node serve.mjs', url: 'http://evil.example' })).status, 400, 'address must be local');
  ai = await (await appPost({ op: 'save', command: 'node serve.mjs' })).json();
  assert.equal(ai.config.command, 'node serve.mjs'); assert.equal(ai.approved, true, 'saving on this computer approves it');
  await appPost({ op: 'start' });
  assert.equal((await appPost({ op: 'start' })).status, 409, 'one app at a time');
  ai = await wait(async () => { const x = await appGet(); return x.status.state === 'running' && x.status.url ? x : null; });
  assert.match(ai.status.url, /^http:\/\/localhost:\d+\/$/, 'address found in the output');
  assert.match(await (await fetch(ai.status.url.replace('localhost', '127.0.0.1'))).text(), /hello app/, 'the app is reachable');
  assert.ok(ai.status.logs.some((l) => /ready at/.test(l.t)));
  const first = ai.status.startedAt;
  // a successful build restarts it, so a reload shows the new feature
  await wait(async () => !(await (await get('/api/jobs')).json()).running);
  const bj = await (await post('/api/jobs', { action: 'run', id: 'PROP-M1-T01' })).json();
  await get(`/api/jobs/${bj.job.id}/events?t=${url.token}`, {}).then((r) => r.text());
  ai = await wait(async () => { const x = await appGet(); return x.status.startedAt !== first && x.status.state === 'running' && x.status.url ? x : null; });
  assert.match(fs.readFileSync(path.join(proj, '.inchstone/activity.log'), 'utf8'), /APP_RESTARTED.*after build/);
  const appUrl = ai.status.url.replace('localhost', '127.0.0.1');
  await appPost({ op: 'stop' });
  ai = await appGet(); assert.equal(ai.status.state, 'stopped');
  await assert.rejects(fetch(appUrl), 'stopping kills the whole process tree'); assert.equal(ai.status.running, false);
  // a command saved by someone else needs approval on this computer
  fs.writeFileSync(path.join(proj, '.inchstone/app.json'), JSON.stringify({ command: 'node serve.mjs --teammate' }));
  assert.equal((await appGet()).approved, false);
  assert.equal((await appPost({ op: 'start' })).status, 428, 'unapproved command does not run');
  assert.equal((await appGet()).status.running, false);
  assert.equal((await appPost({ op: 'start', approve: true })).status, 200);
  await wait(async () => (await appGet()).status.url);
  await appPost({ op: 'stop' });
  const alog = fs.readFileSync(path.join(proj, '.inchstone/activity.log'), 'utf8');
  for (const e of ['APP_CONFIG_SAVED', 'APP_STARTED', 'APP_STOPPED', 'APP_COMMAND_APPROVED']) assert.match(alog, new RegExp(e), e + ' is logged');
  assert.match(await (await get('/?t=' + url.token, {})).text(), /frame-src http:\/\/localhost:\*/, 'live board may show the local app');

  console.log('server test passed');
} finally {
  srv.kill();
}

function makeDocx(bodyXml) {
  const name = Buffer.from('word/document.xml');
  const data = Buffer.from(`<?xml version="1.0"?><w:document><w:body>${bodyXml}</w:body></w:document>`);
  const comp = zlib.deflateRawSync(data);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(comp.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(0, 42);
  const cdOffset = 30 + name.length + comp.length;
  const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10); eocd.writeUInt32LE(46 + name.length, 12); eocd.writeUInt32LE(cdOffset, 16);
  return Buffer.concat([local, name, comp, central, name, eocd]);
}
