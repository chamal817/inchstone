#!/usr/bin/env node
// Inchstone board (static snapshot). Renders .inchstone/ state as one self-contained,
// read-only HTML page. For the live board with actions, use server.mjs.
//   node board.mjs [--state .inchstone] [--out <file>] [--dev <id>] [--open] [--watch]
//   node board.mjs --hook   (PostToolUse hook: reads the hook JSON on stdin and
//                            regenerates only when a .inchstone/ file was touched)

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { buildState } from './lib/state.mjs';
import { renderPage } from './lib/page.mjs';
import { gitInfo } from './lib/git.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const flag = (n) => args.includes(`--${n}`);

function generate(state, out, quiet) {
  const data = buildState(state, { dev: opt('dev') });
  try { data.git = gitInfo(path.dirname(path.resolve(state)), { limit: 100 }); } catch { data.git = { available: false, reason: 'git is not available' }; }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, renderPage(data));
  if (quiet) return;
  const c = {};
  for (const t of data.tasks) c[t.status] = (c[t.status] || 0) + 1;
  console.log(`Inchstone board: ${out}`);
  console.log(`  tasks ${data.tasks.length} · ` + Object.entries(c).map(([k, v]) => `${k} ${v}`).join(' · ') + (data.nextId ? ` · next ${data.nextId}` : ''));
}

if (flag('hook')) {
  // Never fail or print in hook mode: the board is a convenience, not a gate.
  try {
    const ev = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
    const ti = ev.tool_input || {};
    const touched = String(ti.file_path || ti.path || ti.command || '');
    if (/\.inchstone/.test(touched) && !/board\.html$/.test(touched)) {
      const state = path.join(ev.cwd || process.cwd(), '.inchstone');
      if (fs.existsSync(path.join(state, 'tasks.md')) || fs.existsSync(path.join(state, 'stack.md')) || fs.existsSync(path.join(state, 'prd.md'))) {
        generate(state, path.join(state, 'board.html'), true);
      }
    }
  } catch {}
  process.exit(0);
}

const STATE = path.resolve(opt('state', '.inchstone'));
const OUT = path.resolve(opt('out', path.join(STATE, 'board.html')));
if (!fs.existsSync(STATE)) { console.error(`No Inchstone state folder at ${STATE}. Run /inchstone:start first.`); process.exit(1); }
generate(STATE, OUT);

if (flag('open')) {
  const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', OUT]] : process.platform === 'darwin' ? ['open', [OUT]] : ['xdg-open', [OUT]];
  try { spawn(c, a, { detached: true, stdio: 'ignore', windowsHide: true }).unref(); } catch { console.log(`Open it manually: ${OUT}`); }
}
if (flag('watch')) {
  console.log('Watching for changes (Ctrl+C to stop)…');
  let t;
  fs.watch(STATE, { recursive: true }, (_e, f) => {
    if (!f || /board\.html$|[\\/]jobs[\\/]|^jobs[\\/]/.test(f)) return;
    clearTimeout(t);
    t = setTimeout(() => { try { generate(STATE, OUT); } catch (e) { console.error(e.message); } }, 300);
  });
}
