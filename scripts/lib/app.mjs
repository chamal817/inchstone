// Runs the project's own app (dev server) for the live board, so the developer can
// see new features right after a build. One app process per board server.
//
// Config: .inchstone/app.json  { command, cwd, url, restartAfterBuild }  (shared with the team)
// Local approval: .inchstone/jobs/app-approved.json  (not shared) — a command saved by
// someone else must be approved on this machine before it runs.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, execFile } from 'node:child_process';

const MAX_LINES = 1000;
const LOCAL_URL = /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?(\/[^\s]*)?$/i;
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07/g;
const SEEN_URL = /\bhttps?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\])(?::\d{1,5})?(?:\/[^\s'"`)]*)?/i;

const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 16);
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

// ---------- detection ----------
export function detect(root) {
  const out = [];
  const has = (f) => fs.existsSync(path.join(root, f));
  const pkg = readJson(path.join(root, 'package.json'), null);
  if (pkg && pkg.scripts) {
    const pm = has('pnpm-lock.yaml') ? 'pnpm' : has('yarn.lock') ? 'yarn' : has('bun.lockb') || has('bun.lock') ? 'bun' : 'npm';
    for (const s of ['dev', 'start', 'serve', 'preview']) {
      if (!pkg.scripts[s]) continue;
      const command = pm === 'yarn' ? `yarn ${s}` : pm === 'npm' && s === 'start' ? 'npm start' : `${pm} run ${s}`;
      out.push({ command, label: `${command}  (${pkg.scripts[s].slice(0, 60)})`, source: 'package.json' });
    }
  }
  if (has('manage.py')) out.push({ command: 'python manage.py runserver', label: 'Django dev server', source: 'manage.py' });
  if (has('artisan')) out.push({ command: 'php artisan serve', label: 'Laravel dev server', source: 'artisan' });
  if (has('bin/rails')) out.push({ command: 'bin/rails server', label: 'Rails server', source: 'bin/rails' });
  try { if (fs.readdirSync(root).some((f) => /\.(csproj|fsproj)$/.test(f))) out.push({ command: 'dotnet watch run', label: '.NET (watch)', source: '.csproj' }); } catch {}
  if (has('go.mod')) out.push({ command: 'go run .', label: 'Go', source: 'go.mod' });
  if (has('Cargo.toml')) out.push({ command: 'cargo run', label: 'Rust', source: 'Cargo.toml' });
  return out;
}

// ---------- config ----------
export function readConfig(stateDir) {
  const c = readJson(path.join(stateDir, 'app.json'), {});
  return { command: c.command || '', cwd: c.cwd || '', url: c.url || '', restartAfterBuild: c.restartAfterBuild !== false };
}

export function validate(root, body) {
  const command = String(body.command || '').trim();
  if (!command) throw new Error('Enter the command that starts your app, for example npm run dev');
  if (command.length > 300 || /[\r\n\0]/.test(command)) throw new Error('The command must be one line, up to 300 characters');
  let cwd = String(body.cwd || '').trim().replace(/\\/g, '/').replace(/^\.\/?/, '').replace(/\/+$/, '');
  if (cwd && (!/^[\w.@ /-]+$/.test(cwd) || cwd.split('/').includes('..') || path.isAbsolute(cwd))) throw new Error('Folder must be a sub-folder of the project, like apps/web');
  if (cwd && !fs.statSync(path.join(root, cwd), { throwIfNoEntry: false })?.isDirectory()) throw new Error(`Folder ${cwd} does not exist`);
  let url = String(body.url || '').trim();
  if (url) {
    if (!LOCAL_URL.test(url)) throw new Error('The app address must be on this computer, like localhost:3000');
    if (!/^https?:\/\//i.test(url)) url = 'http://' + url;
  }
  return { command, cwd, url, restartAfterBuild: body.restartAfterBuild !== false };
}

export function saveConfig(stateDir, cfg) {
  fs.writeFileSync(path.join(stateDir, 'app.json'), JSON.stringify(cfg, null, 2) + '\n');
  approve(stateDir, cfg); // whoever saves it on this machine approves it here
}

const approvedFile = (stateDir) => path.join(stateDir, 'jobs', 'app-approved.json');
const key = (cfg) => hash(`${cfg.cwd}\n${cfg.command}`);
export const isApproved = (stateDir, cfg) => (readJson(approvedFile(stateDir), {}).keys || []).includes(key(cfg));
export function approve(stateDir, cfg) {
  fs.mkdirSync(path.dirname(approvedFile(stateDir)), { recursive: true });
  const keys = new Set(readJson(approvedFile(stateDir), {}).keys || []); keys.add(key(cfg));
  fs.writeFileSync(approvedFile(stateDir), JSON.stringify({ keys: [...keys].slice(-20) }));
}

// ---------- runner ----------
export class AppRunner {
  constructor(root, stateDir, { log = () => {} } = {}) {
    Object.assign(this, { root, stateDir, log, child: null, lines: [], seq: 0, state: 'stopped', startedAt: null, exitCode: null, seenUrl: '', cfg: null, stopping: false });
  }

  push(stream, text) {
    for (const raw of String(text).replace(ANSI, '').split(/\r?\n/)) {
      const line = raw.replace(/\r/g, '').trimEnd(); if (!line) continue;
      this.lines.push({ n: ++this.seq, s: stream, t: line });
      if (!this.seenUrl) { const m = line.match(SEEN_URL); if (m) { this.seenUrl = m[0].replace('0.0.0.0', 'localhost').replace(/[.,;]+$/, ''); if (this.state === 'starting') this.state = 'running'; } }
    }
    if (this.lines.length > MAX_LINES) this.lines.splice(0, this.lines.length - MAX_LINES);
    try { fs.appendFileSync(path.join(this.stateDir, 'jobs', 'app.log'), String(text).replace(ANSI, '')); } catch {}
  }

  start(cfg) {
    if (this.child) throw Object.assign(new Error('The app is already running'), { code: 409 });
    if (!cfg.command) throw new Error('Set the command that starts your app first');
    const cwd = path.join(this.root, cfg.cwd || '');
    fs.mkdirSync(path.join(this.stateDir, 'jobs'), { recursive: true });
    try { fs.writeFileSync(path.join(this.stateDir, 'jobs', 'app.log'), ''); } catch {}
    Object.assign(this, { cfg, state: 'starting', startedAt: new Date().toISOString(), exitCode: null, seenUrl: '', stopping: false });
    this.push('info', `$ ${cfg.command}${cfg.cwd ? `   (in ${cfg.cwd})` : ''}`);
    const child = spawn(cfg.command, { cwd, shell: true, windowsHide: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, BROWSER: 'none', FORCE_COLOR: '0', NO_COLOR: '1' } });
    this.child = child;
    child.stdout.on('data', (d) => this.push('out', d.toString('utf8')));
    child.stderr.on('data', (d) => this.push('err', d.toString('utf8')));
    child.on('error', (e) => this.push('err', e.message));
    child.on('close', (code) => {
      if (this.child !== child) return;
      this.child = null; this.exitCode = code;
      this.state = this.stopping ? 'stopped' : code === 0 ? 'exited' : 'crashed';
      this.push('info', this.stopping ? 'stopped' : `exited with code ${code}`);
      if (!this.stopping) this.log('APP_EXITED', `${cfg.command} exited with code ${code}`);
      for (const r of this.waiters || []) r(); this.waiters = [];
    });
    // a server that prints no address is treated as running once it stays up
    setTimeout(() => { if (this.child === child && this.state === 'starting') this.state = 'running'; }, 4000).unref();
    this.log('APP_STARTED', `${cfg.command}${cfg.cwd ? ` in ${cfg.cwd}` : ''}`);
  }

  stop() {
    const child = this.child; if (!child) return Promise.resolve();
    this.stopping = true;
    const done = new Promise((r) => { (this.waiters = this.waiters || []).push(r); });
    if (process.platform === 'win32') execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], () => {});
    else { try { process.kill(-child.pid, 'SIGTERM'); } catch {} setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, 3000).unref(); }
    this.log('APP_STOPPED', this.cfg?.command || '');
    return Promise.race([done, new Promise((r) => setTimeout(r, 6000))]);
  }

  // on server shutdown: kill without waiting
  killNow() {
    const child = this.child; if (!child) return;
    this.stopping = true;
    try {
      if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true, detached: true }).unref();
      else process.kill(-child.pid, 'SIGKILL');
    } catch {}
  }

  async restart(cfg, why = '') {
    await this.stop();
    this.start(cfg);
    if (why) this.log('APP_RESTARTED', why);
  }

  status(since = 0) {
    return {
      state: this.state, running: !!this.child, pid: this.child?.pid || null, startedAt: this.startedAt, exitCode: this.exitCode,
      command: this.cfg?.command || '', url: this.cfg?.url || this.seenUrl || '', seenUrl: this.seenUrl,
      seq: this.seq, logs: this.lines.filter((l) => l.n > since).slice(-400),
    };
  }
}
