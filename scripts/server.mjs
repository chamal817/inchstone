#!/usr/bin/env node
// Inchstone live board server.
// Serves the board on http://127.0.0.1 only, protected by a random token, and lets
// the developer run Inchstone commands (headless `claude -p`), review files and add
// PRDs from the browser. One job at a time. No dependencies.
//
//   node server.mjs [--state .inchstone] [--port 4477] [--open]
//                   [--permission-mode auto] [--plugin-dir <path> | --no-plugin-dir]
//                   [--dev <id>] [--dry-run]

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildState } from './lib/state.mjs';
import { renderPage } from './lib/page.mjs';
import { docxToMarkdown } from './lib/docx.mjs';
import { gitInfo, gitShow } from './lib/git.mjs';
import { addMember, removeMember, planAssignments, applyAssignments, setAssignee, readTeam } from './lib/team.mjs';
import * as sync from './lib/sync.mjs';
import { AppRunner, detect as detectApp, readConfig as readAppConfig, validate as validateApp, saveConfig as saveAppConfig, isApproved as appApproved, approve as approveApp } from './lib/app.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const flag = (n) => args.includes(`--${n}`);

const STATE = path.resolve(opt('state', '.inchstone'));
const ROOT = path.dirname(STATE);
const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODES = ['auto', 'acceptEdits', 'manual', 'default', 'plan'];
const MODE = opt('permission-mode', 'auto');
if (!MODES.includes(MODE)) { console.error(`--permission-mode must be one of ${MODES.join(', ')} (bypassPermissions is not allowed from the board)`); process.exit(2); }
const DRY = flag('dry-run');
const DEV = opt('dev');
const installedPlugins = path.join(os.homedir(), '.claude', 'plugins');
const PLUGIN_DIR = flag('no-plugin-dir') ? null : opt('plugin-dir', path.resolve(PLUGIN_ROOT).toLowerCase().startsWith(installedPlugins.toLowerCase()) ? null : PLUGIN_ROOT);
const TOKEN = crypto.randomBytes(24).toString('base64url');
// Separate token that only opens the prototype, so a link to it (or a prototype that reads its own URL) never carries the board token.
const PROTO_TOKEN = crypto.randomBytes(18).toString('base64url');
const PROTO_DIR = path.join(STATE, 'prototype');
const JOBS_DIR = path.join(STATE, 'jobs');
const INBOX = path.join(STATE, 'inbox');
const MAX_BODY = 15 * 1024 * 1024;

if (!fs.existsSync(STATE)) fs.mkdirSync(STATE, { recursive: true });

// ---------- helpers ----------
const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
function logActivity(event, ref, msg) {
  const line = `${now()} | ${'board'.padEnd(17)} | ${event.padEnd(18)} | ${String(ref).padEnd(10)} | ${String(msg).replace(/[\r\n]+/g, ' ')}\n`;
  try { fs.appendFileSync(path.join(STATE, 'activity.log'), line); } catch {}
}
function send(res, code, obj, headers = {}) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(obj));
}
const safeEq = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('Request too large'), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(Object.assign(new Error('Invalid JSON'), { code: 400 })); } });
    req.on('error', reject);
  });
}
const clean = (s, max) => String(s || '').replace(/[\r\n\t]+/g, ' ').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
const slug = (s) => String(s || 'prd').toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'prd';
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');

// ---------- jobs ----------
let job = null; // the running job
const jobs = new Map();
const PROP = /^PROP-M\d+-T\d+$/, TASK = /^M\d+(-T\d+)?$/;

function promptFor(b) {
  switch (b.action) {
    case 'plan': {
      if (!/^\.inchstone\/inbox\/[\w.-]+\.(md|txt|pdf)$/.test(b.path || '')) throw new Error('Invalid PRD path');
      const mode = ['new', 'extend', 'replace'].includes(b.mode) ? b.mode : 'new';
      return { title: 'Plan the PRD', prompt: `/inchstone:start ${b.path}${mode === 'new' ? '' : ` --${mode}`}` };
    }
    case 'next': return { title: 'Prepare the next proposal', prompt: '/inchstone:start' };
    case 'architect': {
      if (b.path && !/^\.inchstone\/inbox\/[\w.-]+\.(md|txt|pdf)$/.test(b.path)) throw new Error('Invalid PRD path');
      return { title: 'Draft the architecture', prompt: `/inchstone:architect${b.path ? ` ${b.path}` : ''}` };
    }
    case 'prototype': {
      if (b.path && !/^\.inchstone\/inbox\/[\w.-]+\.(md|txt|pdf)$/.test(b.path)) throw new Error('Invalid PRD path');
      const fb = clean(b.text, 4000);
      if (fb) {
        if (!fs.existsSync(path.join(PROTO_DIR, 'index.html'))) throw new Error('Build the prototype first, then give feedback on it');
        return { title: 'Apply client feedback to the prototype', prompt: `/inchstone:prototype feedback: ${fb}` };
      }
      return { title: 'Build the prototype', prompt: `/inchstone:prototype${b.path ? ` ${b.path}` : ''}` };
    }
    case 'stack': {
      const o = String(b.option || 'A').toUpperCase();
      if (!['A', 'B', 'C'].includes(o)) throw new Error('Unknown stack option');
      return { title: `Approve stack option ${o}`, prompt: o === 'A' ? '/inchstone:start approve' : `/inchstone:start approve ${o}` };
    }
    case 'stackcustom': {
      const t = clean(b.text, 500); if (!t) throw new Error('Name your technologies');
      return { title: 'Use my own stack', prompt: `/inchstone:start stack: ${t}` };
    }
    case 'run': if (!PROP.test(b.id || '')) throw new Error('Invalid proposal ID'); return { title: `Approve & build ${b.id}`, prompt: `/inchstone:run ${b.id}` };
    case 'revise': {
      if (!PROP.test(b.id || '')) throw new Error('Invalid proposal ID');
      let t = clean(b.text, 4000); if (!t) throw new Error('Feedback is required');
      if (/^drop\b/i.test(t)) t = `Feedback: ${t}`;
      return { title: `Request changes to ${b.id}`, prompt: `/inchstone:revise ${b.id} ${t}` };
    }
    case 'drop': if (!PROP.test(b.id || '')) throw new Error('Invalid proposal ID'); return { title: `Drop ${b.id}`, prompt: `/inchstone:revise ${b.id} drop ${clean(b.text, 300) || 'dropped from the board'}` };
    case 'urgent': if (!TASK.test(b.id || '')) throw new Error('Invalid task or module ID'); return { title: `Make ${b.id} urgent`, prompt: `/inchstone:urgent ${b.id} ${clean(b.text, 300)}`.trim() };
    case 'chat': {
      const t = String(b.text || '').replace(/\r/g, '').trim().slice(0, 8000); if (!t) throw new Error('Type a message');
      const mode = b.mode === 'fix' ? 'fix' : 'ask';
      const session = b.session ? String(b.session) : '';
      if (session && !/^[\w-]{6,80}$/.test(session)) throw new Error('Invalid chat session');
      const ctx = String(b.context || '').replace(/\r/g, '').trim().slice(0, 6000);
      const rules = session ? '' : CHAT_RULES + '\n\n';
      const modeLine = mode === 'fix'
        ? '[Mode: FIX — you may change files and run commands to resolve the issue, following the rules.]'
        : '[Mode: ASK — read-only. Explain the cause and the exact fix; to apply it, the developer switches to Fix mode.]';
      return { title: `Chat (${mode})`, prompt: `${rules}${modeLine}\n${ctx ? `\nContext from the board:\n${ctx}\n` : ''}\nDeveloper: ${t}`, display: t.replace(/\s+/g, ' ').slice(0, 200), chat: { mode, session } };
    }
    default: throw new Error('Unknown action');
  }
}

const CHAT_RULES = [
  'You are the Inchstone assistant, chatting with the developer from the Inchstone board inside their project.',
  'Inchstone state is in .inchstone/: tasks.md (plan, states, claims, assignees), prd.md, stack.md, architecture.md, proposals/, checks/, reviews/<task-id>.md (build review comments), team.md, app.json, activity.log.',
  'Help the developer understand and resolve problems: blocked or NEEDS_HUMAN tasks, rejected checks or proposals, open review comments, failing tests, git or team-sync problems, an app that does not start.',
  'Rules:',
  '- Answer briefly and practically: the cause, then the fix as steps. Read only the files you need.',
  '- Never push to the base/main branch, never force-push, never merge pull requests, never delete branches.',
  '- Never build a task whose proposal the developer has not approved; for that, tell them to use Approve & build (/inchstone:run).',
  '- Change .inchstone/ files only when it is needed for the fix, keep their format, and add a line to .inchstone/activity.log with actor "chat" for each change.',
  '- Never print secrets, tokens or the contents of .env files.',
  '- If a fix needs a decision from the developer, ask one short question instead of guessing.',
].join('\n');

const LOCK = path.join(JOBS_DIR, 'running.lock');
function alive(pid) { try { process.kill(pid, 0); return true; } catch { return false; } }
function otherLock() {
  try { const l = JSON.parse(fs.readFileSync(LOCK, 'utf8')); if (l.server !== process.pid && alive(l.server)) return l; } catch {}
  return null;
}

function summarizeTool(name, input = {}) {
  const v = input.command || input.file_path || input.path || input.pattern || (input.subagent_type ? `${input.subagent_type}: ${input.description || ''}` : '') || input.description || input.url || '';
  return `▶ ${name}${v ? `: ${String(v).replace(/\s+/g, ' ').slice(0, 200)}` : ''}`;
}

function startJob(body) {
  if (job) throw Object.assign(new Error(`A job is already running: ${job.title}`), { code: 409 });
  const lock = otherLock(); if (lock) throw Object.assign(new Error(`Another Inchstone board is running a job (${lock.title})`), { code: 409 });
  const { title, prompt, display, chat } = promptFor(body);
  fs.mkdirSync(JOBS_DIR, { recursive: true });
  const id = `${now().replace(/[-:TZ]/g, '').slice(0, 14)}-${crypto.randomBytes(3).toString('hex')}`;
  const j = { id, title, prompt: display || prompt, action: body.action, chat: chat || null, texts: [], tools: 0, session: chat?.session || '', startedAt: now(), endedAt: null, ok: null, events: [], listeners: new Set(), child: null };
  jobs.set(id, j); job = j;
  fs.writeFileSync(LOCK, JSON.stringify({ server: process.pid, id, title }));
  const file = path.join(JOBS_DIR, `${id}.jsonl`);
  const emit = (ev) => {
    if (j.events.length < 5000) j.events.push(ev);
    try { fs.appendFileSync(file, JSON.stringify({ t: now(), ...ev }) + '\n'); } catch {}
    for (const l of j.listeners) l(ev);
  };
  j.emit = emit;
  const mode = chat ? (chat.mode === 'fix' ? MODE : 'plan') : MODE;
  logActivity('BOARD_JOB_START', id, `${title}: ${display || prompt}`);
  emit({ kind: 'info', text: `$ claude -p "${display || prompt}"  (permission mode: ${mode}${PLUGIN_DIR ? `, plugin dir: ${PLUGIN_DIR}` : ''})` });

  let cmd, argv, shell = false;
  if (DRY) {
    cmd = process.execPath;
    argv = ['-e', "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const o=x=>console.log(JSON.stringify(x));o({type:'system',subtype:'init',model:'dry-run',session_id:'dry-session-1'});o({type:'assistant',message:{content:[{type:'text',text:'Dry run of: '+s.trim()},{type:'tool_use',name:'Read',input:{file_path:'.inchstone/tasks.md'}}]}});setTimeout(()=>o({type:'result',subtype:'success',is_error:false,duration_ms:5,total_cost_usd:0,usage:{input_tokens:1200,output_tokens:300},result:'Dry run finished.'}),200)})"];
  } else {
    cmd = 'claude';
    argv = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', mode];
    if (chat?.session) argv.push('--resume', chat.session);
    if (PLUGIN_DIR) argv.push('--plugin-dir', PLUGIN_DIR);
    if (process.platform === 'win32') { shell = true; argv = argv.map((a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '')}"` : a)); }
  }
  // Fixed arguments only; the prompt (which may contain user text) goes through stdin.
  const child = spawn(cmd, argv, { cwd: ROOT, shell, env: { ...process.env, INCHSTONE_BOARD: '1' }, windowsHide: true });
  j.child = child;
  child.stdin.end(prompt + '\n');
  let buf = '';
  child.stdout.on('data', (d) => {
    buf += d.toString('utf8');
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const lineTxt = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!lineTxt) continue;
      let m; try { m = JSON.parse(lineTxt); } catch { emit({ kind: 'info', text: lineTxt }); continue; }
      if (m.session_id && !j.session) { j.session = m.session_id; emit({ kind: 'session', id: m.session_id }); }
      if (m.type === 'system' && m.subtype === 'init') emit({ kind: 'info', text: `Session started${m.model ? ` (${m.model})` : ''}` });
      else if (m.type === 'assistant') for (const c of m.message?.content || []) {
        if (c.type === 'text' && c.text.trim()) { j.texts.push(c.text.trim()); emit({ kind: 'text', text: c.text.trim() }); }
        else if (c.type === 'tool_use') { j.tools++; emit({ kind: 'tool', text: summarizeTool(c.name, c.input) }); }
      }
      else if (m.type === 'user') for (const c of m.message?.content || []) {
        if (c.type === 'tool_result' && c.is_error) emit({ kind: 'error', text: `✖ ${String(Array.isArray(c.content) ? c.content.map((x) => x.text || '').join(' ') : c.content).slice(0, 400)}` });
      }
      else if (m.type === 'result') {
        j.ok = !m.is_error && m.subtype === 'success'; if (m.result) j.final = String(m.result).trim();
        const u = m.usage || {};
        j.usage = { input: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0), output: u.output_tokens || 0, cost: m.total_cost_usd ?? null, ms: m.duration_ms || 0 };
        emit({ kind: 'result', text: `${j.ok ? '✔ Finished' : '✖ Ended'} in ${Math.round((m.duration_ms || 0) / 1000)} s · ${fmtTok(j.usage.input)} in / ${fmtTok(j.usage.output)} out tokens${m.total_cost_usd != null ? ` · $${Number(m.total_cost_usd).toFixed(2)}` : ''}${m.result ? `\n${m.result}` : ''}` });
      }
    }
  });
  child.stderr.on('data', (d) => emit({ kind: 'stderr', text: d.toString('utf8').trim() }));
  child.on('error', (e) => emit({ kind: 'error', text: e.code === 'ENOENT' ? 'The claude command was not found on PATH.' : e.message }));
  child.on('close', (code) => {
    if (j.ok === null) j.ok = code === 0;
    j.endedAt = now();
    const ev = { kind: 'end', ok: j.ok, text: j.stopped ? 'stopped by you' : code === 0 ? '' : `exit code ${code}` };
    emit(ev);
    logActivity('BOARD_JOB_END', id, `${j.ok ? 'OK' : 'FAILED'}${j.stopped ? ' (stopped)' : ''}: ${title}${j.usage ? ` · tokens ${j.usage.input} in / ${j.usage.output} out${j.usage.cost != null ? ` · $${Number(j.usage.cost).toFixed(2)}` : ''}` : ''}`);
    try { fs.unlinkSync(LOCK); } catch {}
    job = null; j.child = null;
    if (j.chat) chatAnswer(j, code);
    setImmediate(() => autoSync('push', `board job ${id} ended`));
    if (j.ok && j.action === 'run' && app.child) { const cfg = readAppConfig(STATE); if (cfg.restartAfterBuild && cfg.command && appApproved(STATE, cfg)) app.restart(cfg, `after build ${title}`).catch((e) => logActivity('APP_EXITED', '-', e.message)); }
  });
  return j;
}

// ---------- chat ----------
const CHAT_FILE = path.join(JOBS_DIR, 'chat.json');
function readChat() { try { const c = JSON.parse(fs.readFileSync(CHAT_FILE, 'utf8')); return { session: c.session || '', messages: Array.isArray(c.messages) ? c.messages : [] }; } catch { return { session: '', messages: [] }; } }
function writeChat(c) { fs.mkdirSync(JOBS_DIR, { recursive: true }); c.messages = c.messages.slice(-200); fs.writeFileSync(CHAT_FILE, JSON.stringify(c, null, 1)); }
function chatAnswer(j, code) {
  const c = readChat();
  if (j.session) c.session = j.session;
  const text = j.final || j.texts.join('\n\n') || (j.stopped ? 'Stopped.' : j.ok ? '(no answer)' : `The chat run failed${code ? ` (exit code ${code})` : ''}. Open the run output for details.`);
  c.messages.push({ role: 'assistant', text, ts: now(), job: j.id, ok: !!j.ok, tools: j.tools, mode: j.chat.mode, usage: j.usage || null });
  writeChat(c);
}
function chatSend(body) {
  const c = readChat();
  const j = startJob({ action: 'chat', text: body?.text, mode: body?.mode, context: body?.context, session: c.session });
  c.messages.push({ role: 'user', text: String(body.text).trim().slice(0, 8000), ts: now(), job: j.id, mode: j.chat.mode, context: body?.contextLabel ? String(body.contextLabel).slice(0, 80) : '' });
  writeChat(c);
  return { job: pub(j), chat: c };
}

// ---------- the project's app ----------
const app = new AppRunner(ROOT, STATE, { log: (ev, msg) => logActivity(ev, '-', msg) });
function appInfo(since = 0) {
  const cfg = readAppConfig(STATE);
  return { config: cfg, approved: !cfg.command || appApproved(STATE, cfg), suggestions: detectApp(ROOT), status: app.status(since) };
}
async function appOp(body) {
  const op = String(body?.op || '');
  if (op === 'save') {
    const cfg = validateApp(ROOT, body);
    saveAppConfig(STATE, cfg);
    logActivity('APP_CONFIG_SAVED', '-', `${cfg.command}${cfg.cwd ? ` in ${cfg.cwd}` : ''}${cfg.url ? ` · ${cfg.url}` : ''}`);
    if (sync.enabled(STATE)) autoSync('push', 'app: run command');
    return appInfo();
  }
  if (op === 'start' || op === 'restart') {
    const cfg = readAppConfig(STATE);
    if (!cfg.command) throw new Error('Set the command that starts your app first');
    if (!appApproved(STATE, cfg)) {
      if (body.approve !== true) throw Object.assign(new Error(`Approve this command before it runs on this computer: ${cfg.command}`), { code: 428 });
      approveApp(STATE, cfg); logActivity('APP_COMMAND_APPROVED', '-', cfg.command);
    }
    if (op === 'restart') await app.restart(cfg, 'from the board'); else app.start(cfg);
    return appInfo();
  }
  if (op === 'stop') { await app.stop(); return appInfo(); }
  throw new Error('Unknown app action');
}

// ---------- team ----------
let lastSync = { ok: true, mode: 'local' };
function autoSync(kind, message) {
  if (DRY || job || !sync.enabled(STATE)) return lastSync;
  try { lastSync = kind === 'push' ? sync.push(STATE, { message }) : sync.pull(STATE, { message }); }
  catch (e) { lastSync = { ok: false, reason: e.message }; }
  if (!lastSync.ok) logActivity('TEAM_SYNC_FAILED', '-', lastSync.reason);
  return lastSync;
}
setInterval(() => autoSync('pull', 'state: local changes'), 60000).unref();

const TASK_ID = /^[A-Z]\d+-T\d+$/;
const MEMBER_ID = /^[a-z0-9]{1,6}$/;
function teamOp(body) {
  const op = String(body?.op || '');
  const busy = () => { if (job) throw Object.assign(new Error('A job is running. Wait for it to finish, then try again.'), { code: 409 }); };
  const tasksText = () => { try { return fs.readFileSync(path.join(STATE, 'tasks.md'), 'utf8'); } catch { throw new Error('There is no plan yet (.inchstone/tasks.md). Make the plan first.'); } };
  let result, msg;
  switch (op) {
    case 'add': {
      const m = addMember(STATE, { name: body.name, gitName: body.gitName, role: body.role || 'developer', skills: body.skills || [], capacity: body.capacity });
      logActivity('TEAM_MEMBER_ADDED', m.id, `${m.name} (${m.role}${m.skills.length ? ', ' + m.skills.join('/') : ''}, capacity ${m.capacity})`);
      result = { member: m }; msg = `team: add ${m.id}`; break;
    }
    case 'remove': {
      busy();
      if (!MEMBER_ID.test(String(body.id))) throw new Error('Bad member id');
      const r = removeMember(STATE, body.id);
      logActivity('TEAM_MEMBER_REMOVED', body.id, `${r.member.name}; unassigned ${r.released.join(', ') || 'nothing'}`);
      result = r; msg = `team: remove ${body.id}`; break;
    }
    case 'assign': {
      busy();
      const plan = planAssignments(tasksText(), readTeam(STATE).members, { rebalance: !!body.rebalance });
      if (!body.dryRun && plan.changes.length) {
        applyAssignments(STATE, plan.changes);
        logActivity('TASKS_ASSIGNED', '-', `${body.rebalance ? 'rebalanced' : 'assigned'} ${plan.changes.length}: ${plan.changes.map((c) => `${c.task}→${c.to}`).join(', ')}`);
      }
      result = { ...plan, dryRun: !!body.dryRun }; msg = body.dryRun ? '' : 'team: assign tasks'; break;
    }
    case 'give': {
      busy();
      if (!TASK_ID.test(String(body.task))) throw new Error('Bad task id');
      if (body.member && !MEMBER_ID.test(String(body.member))) throw new Error('Bad member id');
      setAssignee(STATE, body.task, body.member || '');
      logActivity('TASK_ASSIGNED', body.task, body.member ? `to ${body.member}` : 'unassigned');
      result = { task: body.task, member: body.member || '' }; msg = `team: ${body.task} → ${body.member || 'nobody'}`; break;
    }
    case 'sync': {
      busy();
      if (!sync.enabled(STATE)) throw new Error('Team sync is not on. Use Share to start it.');
      result = autoSync('push', 'state: sync from board');
      logActivity('TEAM_SYNCED', '-', result.ok ? (result.pushed ? 'pulled and pushed' : 'pulled') : result.reason);
      return { ...result, sync: sync.status(STATE) };
    }
    case 'share': {
      busy();
      if (DRY) throw new Error('Sharing is off in dry-run mode.');
      result = sync.init(ROOT, { remote: 'origin', adopt: !!body.adopt });
      if (!result.ok) throw new Error(result.reason);
      logActivity(result.created ? 'TEAM_SYNC_STARTED' : 'TEAM_SYNC_JOINED', '-', `${sync.BRANCH} on origin${result.backup ? `; local copy kept in ${result.backup}` : ''}`);
      return { ...result, sync: sync.status(STATE) };
    }
    default: throw new Error('Unknown team action');
  }
  const pushed = msg ? autoSync('push', msg) : lastSync;
  return { ...result, sync: sync.enabled(STATE) ? { ...sync.status(STATE), ok: pushed.ok, reason: pushed.reason } : { mode: 'local' } };
}

function stopJob(j) {
  if (!j?.child) return;
  j.stopped = true;
  if (process.platform === 'win32') execFile('taskkill', ['/pid', String(j.child.pid), '/T', '/F'], () => {});
  else j.child.kill('SIGTERM');
}
const pub = (j) => j && { id: j.id, title: j.title, prompt: j.prompt, action: j.action, session: j.session || '', startedAt: j.startedAt, endedAt: j.endedAt, ok: j.ok, usage: j.usage || null };
const fmtTok = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n);

// ---------- PRD intake ----------
async function savePrd(b) {
  fs.mkdirSync(INBOX, { recursive: true });
  const stamp = now().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  let out;
  if (b.file) {
    const ext = (path.extname(String(b.file.name || '')).toLowerCase().match(/^\.(md|markdown|txt|pdf|docx)$/) || [])[0];
    if (!ext) throw Object.assign(new Error('Upload a .md, .txt, .pdf or .docx file'), { code: 400 });
    const buf = Buffer.from(String(b.file.base64 || ''), 'base64');
    if (!buf.length || buf.length > 10 * 1024 * 1024) throw Object.assign(new Error('File is empty or larger than 10 MB'), { code: 400 });
    const base = path.join(INBOX, `${stamp}-${slug(b.file.name)}`);
    if (ext === '.docx') {
      let mdText; try { mdText = docxToMarkdown(buf); } catch (e) { throw Object.assign(new Error(`Could not read the Word file: ${e.message}`), { code: 400 }); }
      fs.writeFileSync(`${base}.docx`, buf);
      out = `${base}.md`; fs.writeFileSync(out, `<!-- converted from ${path.basename(base)}.docx -->\n${mdText}`);
    } else if (ext === '.pdf') {
      if (buf.subarray(0, 5).toString() !== '%PDF-') throw Object.assign(new Error('That file is not a PDF'), { code: 400 });
      out = `${base}.pdf`; fs.writeFileSync(out, buf);
    } else { out = `${base}${ext === '.markdown' ? '.md' : ext}`; fs.writeFileSync(out, buf.toString('utf8')); }
  } else {
    const text = String(b.text || '');
    if (text.trim().length < 40) throw Object.assign(new Error('The PRD is too short'), { code: 400 });
    out = path.join(INBOX, `${stamp}-${slug(b.name)}.md`);
    fs.writeFileSync(out, text);
  }
  logActivity('BOARD_PRD_SAVED', '-', rel(out));
  const result = { path: rel(out) };
  const after = b.after || (b.plan ? 'plan' : 'none');
  if (after === 'plan') result.job = pub(startJob({ action: 'plan', path: rel(out), mode: b.mode }));
  else if (after === 'architect') result.job = pub(startJob({ action: 'architect', path: rel(out) }));
  else if (after === 'prototype') result.job = pub(startJob({ action: 'prototype', path: rel(out) }));
  return result;
}

// ---------- prototype ----------
function prototypeOp(body) {
  if (body?.op !== 'approve') throw new Error('Unknown prototype action');
  if (job) throw Object.assign(new Error('A job is running. Wait for it to finish, then try again.'), { code: 409 });
  const file = path.join(PROTO_DIR, 'prototype.md');
  let md; try { md = fs.readFileSync(file, 'utf8'); } catch { throw new Error('There is no prototype yet. Build it first.'); }
  const nl = md.includes('\r\n') ? '\r\n' : '\n';
  const note = clean(body.note, 300).replace(/\|/g, '/');
  const row = `| ${now().slice(0, 10)} | client via ${DEV || 'board'} | Approved${note ? `: ${note}` : ''} | APPROVED |`;
  md = /^-\s*Status:.*$/m.test(md) ? md.replace(/^-\s*Status:.*$/m, '- Status: APPROVED') : md.replace(/^(# .*)$/m, `$1${nl}${nl}- Status: APPROVED`);
  const fb = md.search(/^##\s+Feedback\s*$/m);
  if (fb < 0) md = md.replace(/\s*$/, `${nl}${nl}## Feedback${nl}${nl}| Date | From | Feedback | Status |${nl}|---|---|---|---|${nl}${row}${nl}`);
  else {
    const after = md.slice(fb).search(/\n##\s+/);
    const end = after < 0 ? md.length : fb + after;
    md = md.slice(0, end).replace(/\s*$/, '') + nl + row + nl + (after < 0 ? '' : nl + md.slice(end).replace(/^\s*/, ''));
  }
  fs.writeFileSync(file, md);
  logActivity('PROTOTYPE_APPROVED', '-', `client approved the prototype${note ? `: ${note}` : ''}`);
  if (sync.enabled(STATE)) autoSync('push', 'prototype: client approved');
  return { prototype: buildState(STATE, { dev: DEV }).prototype };
}

// ---------- server ----------
let PORT = Number(opt('port', 4477));
const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host || '';
    if (host !== `127.0.0.1:${PORT}` && host !== `localhost:${PORT}`) return send(res, 421, { error: 'Wrong host' });
    const url = new URL(req.url, `http://${host}`);
    const sec = { 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };

    if (url.pathname === '/' && req.method === 'GET') {
      if (!safeEq(url.searchParams.get('t'), TOKEN)) {
        res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8', ...sec });
        return res.end('<p style="font:14px system-ui;padding:24px">Open the link printed by <code>/inchstone:board</code> (it contains the access token).</p>');
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...sec });
      return res.end(renderPage(buildState(STATE, { dev: DEV }), { live: { token: TOKEN, mode: MODE, proto: PROTO_TOKEN } }));
    }
    if (url.pathname === '/prototype' && req.method === 'GET') {
      if (!safeEq(url.searchParams.get('p'), PROTO_TOKEN)) return send(res, 403, { error: 'Open the prototype from the board' });
      const f = path.join(PROTO_DIR, 'index.html');
      if (!fs.existsSync(f)) return send(res, 404, { error: 'There is no prototype yet' });
      // The prototype is generated HTML: run it sandboxed (opaque origin, no network, no popups, no top navigation).
      const h = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox allow-scripts allow-forms allow-modals; default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'" };
      if (url.searchParams.get('download') === '1') h['Content-Disposition'] = `attachment; filename="${slug(path.basename(ROOT))}-prototype.html"`;
      res.writeHead(200, h);
      return res.end(fs.readFileSync(f));
    }
    if (!url.pathname.startsWith('/api/')) return send(res, 404, { error: 'Not found' });

    const sse = req.method === 'GET' && /\/events$/.test(url.pathname);
    const tok = req.headers['x-inchstone-token'] || (sse ? url.searchParams.get('t') : null);
    if (!safeEq(tok, TOKEN)) return send(res, 401, { error: 'Missing or wrong token' });
    if (req.method === 'POST') {
      const origin = req.headers.origin;
      if (origin && origin !== `http://${host}`) return send(res, 403, { error: 'Cross-origin request refused' });
      if (!/^application\/json/.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'JSON only' });
    }

    if (url.pathname === '/api/state' && req.method === 'GET') return send(res, 200, { state: buildState(STATE, { dev: DEV }), job: pub(job), sync: sync.enabled(STATE) ? { ...sync.status(STATE), ok: lastSync.ok, reason: lastSync.reason || '' } : { mode: 'local' } });
    if (url.pathname === '/api/chat' && req.method === 'GET') return send(res, 200, { ...readChat(), running: job?.chat ? pub(job) : null });
    if (url.pathname === '/api/chat' && req.method === 'POST') return send(res, 200, chatSend(await readBody(req)));
    if (url.pathname === '/api/chat/new' && req.method === 'POST') { if (job?.chat) throw Object.assign(new Error('Wait for the current answer first'), { code: 409 }); writeChat({ session: '', messages: [] }); logActivity('CHAT_CLEARED', '-', 'new conversation'); return send(res, 200, readChat()); }
    if (url.pathname === '/api/app' && req.method === 'GET') return send(res, 200, appInfo(Number(url.searchParams.get('since')) || 0));
    if (url.pathname === '/api/app' && req.method === 'POST') return send(res, 200, await appOp(await readBody(req)));
    if (url.pathname === '/api/team' && req.method === 'POST') return send(res, 200, teamOp(await readBody(req)));
    if (url.pathname === '/api/prototype' && req.method === 'POST') return send(res, 200, prototypeOp(await readBody(req)));

    if (url.pathname === '/api/file' && req.method === 'GET') {
      const p = String(url.searchParams.get('path') || '');
      if (!/^[A-Za-z0-9._/-]+\.md$/.test(p) || p.includes('..') || /(^|\/)\.git(\/|$)/.test(p)) return send(res, 400, { error: 'Only Markdown files inside .inchstone/ can be opened' });
      const abs = path.resolve(STATE, p);
      if (!abs.startsWith(STATE + path.sep)) return send(res, 400, { error: 'Path outside .inchstone/' });
      if (!fs.existsSync(abs)) return send(res, 404, { error: `${p} does not exist yet` });
      return send(res, 200, { path: p, text: fs.readFileSync(abs, 'utf8') });
    }

    if (url.pathname === '/api/git' && req.method === 'GET') return send(res, 200, gitInfo(ROOT, { limit: Number(url.searchParams.get('limit')) || 150 }));
    if (url.pathname === '/api/git/show' && req.method === 'GET') return send(res, 200, gitShow(ROOT, url.searchParams.get('sha')));

    if (url.pathname === '/api/prd' && req.method === 'POST') return send(res, 200, await savePrd(await readBody(req)));

    if (url.pathname === '/api/jobs' && req.method === 'GET') return send(res, 200, { running: pub(job), jobs: [...jobs.values()].map(pub).reverse() });
    if (url.pathname === '/api/jobs' && req.method === 'POST') return send(res, 200, { job: pub(startJob(await readBody(req))) });

    let m;
    if ((m = url.pathname.match(/^\/api\/jobs\/([\w-]+)\/stop$/)) && req.method === 'POST') { stopJob(jobs.get(m[1])); return send(res, 200, { ok: true }); }
    if ((m = url.pathname.match(/^\/api\/jobs\/([\w-]+)\/events$/)) && sse) {
      const j = jobs.get(m[1]); if (!j) return send(res, 404, { error: 'No such job' });
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      const write = (ev) => res.write(`data: ${JSON.stringify(ev)}\n\n`);
      for (const ev of j.events) write(ev);
      if (j.endedAt) return res.end();
      const l = (ev) => { write(ev); if (ev.kind === 'end') res.end(); };
      j.listeners.add(l);
      const ka = setInterval(() => res.write(': keep-alive\n\n'), 20000);
      req.on('close', () => { j.listeners.delete(l); clearInterval(ka); });
      return;
    }
    return send(res, 404, { error: 'Not found' });
  } catch (e) {
    return send(res, e.code && Number.isInteger(e.code) ? e.code : 400, { error: e.message });
  }
});

function openBrowser(u) {
  const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u.replace(/&/g, '^&')]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]];
  try { spawn(c, a, { detached: true, stdio: 'ignore', windowsHide: true }).unref(); } catch {}
}

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && PORT !== 0) { PORT = 0; server.listen(0, '127.0.0.1'); }
  else { console.error(e.message); process.exit(1); }
});
server.on('listening', () => {
  PORT = server.address().port;
  const u = `http://127.0.0.1:${PORT}/?t=${TOKEN}`;
  console.log(`Inchstone live board: ${u}`);
  console.log(`  project ${ROOT} · permission mode ${MODE}${DRY ? ' · DRY RUN' : ''}${PLUGIN_DIR ? ` · plugin dir ${PLUGIN_DIR}` : ''}`);
  console.log('  Only this computer can reach it. Press Ctrl+C to stop.');
  logActivity('BOARD_SERVER_START', '-', `port ${PORT}, permission mode ${MODE}`);
  if (flag('open')) openBrowser(u);
});
const shutdown = () => { app.killNow(); if (job) stopJob(job); try { if (job) fs.unlinkSync(LOCK); } catch {} process.exit(0); };
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
server.listen(PORT, '127.0.0.1');
