// Inchstone state reader: parses the files in .inchstone/ into one JSON model used
// by the board page (static and live). Read-only; no dependencies.

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { readTeam, whoami } from './team.mjs';
import { sizePoints } from './tasksmd.mjs';

const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };
const NONE = (v) => !v || /^[—–-]+$/.test(String(v).trim());
const ids = (v) => NONE(v) ? [] : (String(v).match(/\bM\d+(?:-T\d+)?\b/g) || []);

export function devId(override) {
  const d = override || process.env.INCHSTONE_DEV;
  if (d) return d.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4) || 'dev';
  let name = '';
  try { name = execSync('git config user.name', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch {}
  const initials = name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('');
  return (initials || process.env.USER || process.env.USERNAME || 'dev').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4) || 'dev';
}

// ---------- generic markdown helpers ----------
function section(md, heading) {
  if (!md) return '';
  const re = new RegExp(`^##\\s+${heading}\\s*$`, 'mi');
  const m = md.match(re);
  if (!m) return '';
  const rest = md.slice(m.index + m[0].length);
  const end = rest.search(/^##\s+/m);
  return (end < 0 ? rest : rest.slice(0, end)).trim();
}

export function parseTable(text) {
  const rows = (text || '').split(/\r?\n/).filter((l) => /^\s*\|/.test(l));
  if (rows.length < 2) return [];
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
  const head = cells(rows[0]).map((h) => h.toLowerCase());
  return rows.slice(1).filter((l) => !/^\s*\|\s*:?-{2,}/.test(l)).map((l) => {
    const c = cells(l); const o = {};
    head.forEach((h, i) => { o[h] = c[i] ?? ''; });
    return o;
  });
}

// ---------- parsers ----------
function parseTasks(md) {
  const plan = { header: {}, modules: [], tasks: [], assumptions: [] };
  if (!md) return plan;
  let mod = null, task = null, sec = 'header';
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '');
    let m;
    if ((m = line.match(/^## (M\d+) — (.+)$/))) {
      mod = { id: m[1], name: m[2].trim(), status: 'PENDING', dependsOn: [], scope: '', tasks: [] };
      plan.modules.push(mod); task = null; sec = 'module'; continue;
    }
    if (/^## /.test(line)) { sec = /assumption|open question/i.test(line) ? 'assumptions' : 'other'; mod = null; task = null; continue; }
    if (sec === 'header' && (m = line.match(/^- ([^:]+):\s*(.*)$/))) { plan.header[m[1].trim()] = m[2].trim(); continue; }
    if (sec === 'assumptions' && (m = line.match(/^- (.+)$/))) { plan.assumptions.push(m[1]); continue; }
    if (sec !== 'module' || !mod) continue;
    if ((m = line.match(/^Status:\s*\[?([A-Z_]+)\]?/))) { mod.status = m[1]; continue; }
    if ((m = line.match(/^Depends on:\s*(.*)$/))) { mod.dependsOn = ids(m[1]); continue; }
    if ((m = line.match(/^Scope:\s*(.*)$/))) { mod.scope = m[1]; continue; }
    if ((m = line.match(/^- \[( |x|X)\] \*\*(M\d+-T\d+)\*\* — (.+)$/))) {
      task = { id: m[2], title: m[3].trim(), done: m[1].toLowerCase() === 'x', module: mod.id, fields: {} };
      mod.tasks.push(task.id); plan.tasks.push(task); continue;
    }
    if (task && (m = line.match(/^\s+- ([A-Za-z ]+):\s*(.*)$/))) task.fields[m[1].trim()] = m[2].trim();
  }
  return plan;
}

function parseStack(md) {
  const s = { exists: !!md, status: '', type: '', review: '', decision: '', layers: [], options: [], conflicts: '', compatibility: '' };
  if (!md) return s;
  const g = (re) => (md.match(re) || [])[1]?.trim() || '';
  s.status = g(/^-?\s*Status:\s*(.+)$/m);
  s.type = g(/^-?\s*Project type:\s*(.+)$/m);
  s.review = g(/^-?\s*Stack review:\s*(.+)$/m);
  s.decision = g(/^-?\s*Decision:\s*(.+)$/m);
  s.layers = parseTable(section(md, 'Stack')).map((r) => ({ layer: r.layer || '', tech: r.technology || '', version: r.version || '', lock: r.lock || '', evidence: r['source / evidence'] || '' }));
  const opts = section(md, 'Options considered[^\\n]*');
  for (const part of opts.split(/^###\s+/m).slice(1)) {
    const title = part.split(/\r?\n/)[0].trim();
    const letter = (title.match(/Option\s+([A-C])/i) || [])[1] || '';
    s.options.push({ letter: letter.toUpperCase(), title, layers: parseTable(part).map((r) => ({ layer: r.layer || '', tech: r.technology || '', version: r.version || '', why: r.why || '' })), notes: part.split(/\r?\n/).filter((l) => /pros|cons/i.test(l)).join(' ') });
  }
  s.conflicts = section(md, 'PRD tech conflicts[^\\n]*');
  s.compatibility = section(md, 'Compatibility notes');
  return s;
}

function parseArchitecture(md) {
  const a = { exists: !!md, status: '', basis: '', review: '', updated: '', overview: '', components: [], entities: [], integrations: [], flows: [], decisions: [] };
  if (!md) return a;
  const g = (re) => (md.match(re) || [])[1]?.trim() || '';
  a.status = g(/^-\s*Status:\s*(.+)$/m); a.basis = g(/^-\s*Stack basis:\s*(.+)$/m); a.review = g(/^-\s*Architecture review:\s*(.+)$/m); a.updated = g(/^-\s*Updated:\s*(.+)$/m);
  a.overview = section(md, 'Overview');
  a.components = parseTable(section(md, 'Components')).map((r) => ({
    id: r.id || '', name: r.component || r.name || '', layer: r.layer || '', tech: r.technology || '',
    responsibility: r.responsibility || '', modules: ids(r.modules), talksTo: (r['talks to'] || '').match(/\bC\d+\b/g) || [],
  })).filter((c) => c.id);
  a.entities = parseTable(section(md, 'Data entities')).map((r) => ({ name: r.entity || '', fields: r['key fields'] || '', owner: r['owned by'] || '', modules: ids(r.modules) }));
  a.integrations = parseTable(section(md, 'Integrations')).map((r) => ({ name: r.service || '', purpose: r.purpose || '', usedBy: r['used by'] || '' }));
  a.flows = parseTable(section(md, 'Key flows')).map((r) => ({ name: r.flow || '', path: (r.path || '').match(/\bC\d+\b/g) || [], notes: r.notes || '' })).filter((f) => f.name);
  a.decisions = section(md, 'Decisions & risks').split(/\r?\n/).filter((l) => /^\s*[-*]\s+/.test(l)).map((l) => l.replace(/^\s*[-*]\s+/, ''));
  return a;
}

// .inchstone/prototype/prototype.md (+ index.html) — written by /inchstone:prototype
function parsePrototype(dir) {
  const md = read(path.join(dir, 'prototype.md'));
  let html = null; try { html = fs.statSync(path.join(dir, 'index.html')); } catch {}
  const p = { exists: !!(md || html), hasHtml: !!html, size: html ? html.size : 0, status: '', review: '', updated: '', overview: '', screens: [], flows: [], assumptions: [], notShown: [], feedback: [] };
  if (!md) return p;
  const g = (re) => (md.match(re) || [])[1]?.trim() || '';
  const bullets = (s) => s.split(/\r?\n/).filter((l) => /^\s*[-*]\s+/.test(l)).map((l) => l.replace(/^\s*[-*]\s+/, ''));
  p.status = g(/^-\s*Status:\s*(.+)$/m).toUpperCase(); p.review = g(/^-\s*Prototype review:\s*(.+)$/m); p.updated = g(/^-\s*Updated:\s*(.+)$/m);
  p.overview = section(md, 'Overview');
  p.screens = parseTable(section(md, 'Screens')).map((r) => ({ id: r.id || '', name: r.screen || '', route: r.route || '', features: r['prd features'] || '', notes: r.notes || '' })).filter((s) => s.id);
  p.flows = parseTable(section(md, 'Demo flows')).map((r) => ({ name: r.flow || '', steps: (r.steps || '').match(/\bS\d+\b/g) || [] })).filter((f) => f.name);
  p.assumptions = bullets(section(md, 'Assumptions'));
  p.notShown = bullets(section(md, 'Not shown'));
  p.feedback = parseTable(section(md, 'Feedback')).map((r) => ({ date: r.date || '', from: r.from || '', text: r.feedback || '', status: (r.status || '').toUpperCase() })).filter((f) => f.text);
  return p;
}

function parsePrd(md) {
  if (!md) return { exists: false };
  const source = (md.match(/<!--\s*source:\s*([^,>]+)/) || [])[1]?.trim() || '';
  const body = md.replace(/<!--[\s\S]*?-->/g, '').trim();
  const title = (body.match(/^#\s+(.+)$/m) || [])[1] || 'PRD';
  const excerpt = body.split(/\r?\n/).filter((l) => l.trim() && !/^#/.test(l)).slice(0, 6).join(' ').slice(0, 600);
  const headings = (body.match(/^##\s+.+$/gm) || []).map((h) => h.replace(/^##\s+/, '')).slice(0, 20);
  const features = [];
  const feat = body.match(/^##\s+(?:Key\s+)?Features?\b[^\n]*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/mi);
  if (feat) for (const l of feat[1].split(/\r?\n/)) { const m = l.match(/^\s*[-*]\s+(.+)$|^###\s+(.+)$/); if (m) features.push((m[1] || m[2]).replace(/\*\*/g, '').trim()); }
  return { exists: true, source, title, excerpt, headings, features: features.slice(0, 30), words: body.split(/\s+/).length, text: md.length > 300000 ? md.slice(0, 300000) + '\n\n… (truncated)' : md };
}

function tableValue(md, key) {
  const m = md.match(new RegExp(`^\\|\\s*${key}\\s*\\|\\s*(.+?)\\s*\\|\\s*$`, 'mi'));
  return m ? m[1].replace(/\\\|/g, '|') : '';
}

function lastHistoryRow(md, heading) {
  const i = md.search(new RegExp(`^## ${heading}`, 'mi'));
  if (i < 0) return null;
  const rows = md.slice(i).split(/\r?\n/).slice(1).filter((l) => /^\|/.test(l) && !/^\|\s*-/.test(l));
  if (rows.length < 2) return null;
  return rows[rows.length - 1].split('|').slice(1, -1).map((c) => c.trim()).join(' · ');
}

function parseProposal(md) {
  if (!md) return null;
  return {
    status: tableValue(md, 'Status'), human: tableValue(md, 'Human review'), attempts: tableValue(md, 'Agent review attempts'),
    planned: tableValue(md, 'Planned branch'), base: tableValue(md, 'Base branch'),
    lastReview: lastHistoryRow(md, 'Review History'), lastBuildReview: lastHistoryRow(md, 'Build Review History'),
    pushed: (md.match(/^-?\s*Pushed:\s*(.+)$/mi) || [])[1] || '',
  };
}

// .inchstone/reviews/<task-id>.md — build review record written by /inchstone:run
function parseReview(md) {
  if (!md) return null;
  const g = (re) => (md.match(re) || [])[1]?.trim() || '';
  const comments = parseTable(section(md, 'Comments')).map((r) => ({
    id: r.id || '', stage: (r.stage || '').toLowerCase(), where: r.where || '', ref: r.ref || '', severity: (r.severity || '').toLowerCase(),
    comment: r.comment || '', status: (r.status || 'OPEN').toUpperCase(), resolution: NONE(r.resolution) ? '' : r.resolution,
  })).filter((c) => c.id);
  const count = (s) => comments.filter((c) => c.status === s).length;
  return {
    stage: g(/^-\s*Stage:\s*(.+)$/m).toUpperCase(), updated: g(/^-\s*Updated:\s*(.+)$/m),
    requirements: parseTable(section(md, 'Requirements')).map((r) => ({ req: r.req || '', text: r.requirement || '', result: (r.result || '').toUpperCase(), evidence: r.evidence || '' })).filter((r) => r.req),
    comments,
    rounds: parseTable(section(md, 'Rounds')).map((r) => ({ stage: (r.stage || '').toLowerCase(), round: r.round || '', mode: r.mode || '', scope: r.scope || '', result: r.result || '', checkpoint: r.checkpoint || '', ts: r.timestamp || '' })),
    tests: parseTable(section(md, 'Test Runs')).map((r) => ({ round: r.round || '', command: r.command || '', exit: r.exit || '', result: r.result || '' })),
    counts: { open: count('OPEN') + count('NOT_FIXED'), fixed: count('FIXED'), verified: count('VERIFIED'), info: count('INFO'), total: comments.length },
  };
}

function parseCheck(md) {
  if (!md) return null;
  const g = (re) => (md.match(re) || [])[1] || '';
  return {
    verdict: g(/^- Verdict:\s*(\S+)/m), deps: g(/^## 1\. Dependencies — (.+)$/m), done: g(/^## 2\. Done Status — (.+)$/m),
    reason: g(/^Reason:\s*(.+)$/m), conflicts: g(/^## 6\. Multi-Developer Conflicts — (.+)$/m), lastReview: lastHistoryRow(md, 'Check Review History'),
  };
}

function parseLog(txt, n = 80) {
  if (!txt) return [];
  return txt.split(/\r?\n/).filter(Boolean).slice(-n).reverse().map((l) => {
    const p = l.split(/\s*\|\s*/);
    return p.length >= 5
      ? { ts: p[0].trim(), actor: p[1].trim(), event: p[2].trim(), ref: p[3].trim(), msg: p.slice(4).join(' | ').trim() }
      : { ts: '', actor: '', event: '', ref: '', msg: l };
  });
}

// ---------- model ----------
export function buildState(stateDir, { dev: devOverride } = {}) {
  const STATE = path.resolve(stateDir);
  const dev = devOverride ? devId(devOverride) : whoami(STATE).id;
  const team = readTeam(STATE);
  const plan = parseTasks(read(path.join(STATE, 'tasks.md')));
  const stack = parseStack(read(path.join(STATE, 'stack.md')));
  const byId = Object.fromEntries(plan.tasks.map((t) => [t.id, t]));
  const modById = Object.fromEntries(plan.modules.map((m) => [m.id, m]));

  for (const t of plan.tasks) {
    const f = t.fields;
    t.state = (f.State || (t.done ? 'DONE' : 'TODO')).toUpperCase();
    t.priority = (f.Priority || 'NORMAL').toUpperCase();
    t.deps = ids(f['Depends on']).filter((d) => byId[d]);
    t.missingDeps = ids(f['Depends on']).filter((d) => !byId[d] && /-T/.test(d));
    t.files = NONE(f.Files) ? '' : f.Files;
    t.acceptance = NONE(f.Acceptance) ? '' : f.Acceptance;
    t.size = NONE(f.Size) ? '' : String(f.Size).trim().toUpperCase();
    t.branch = NONE(f.Branch) ? '' : f.Branch;
    t.notes = NONE(f.Notes) ? '' : f.Notes;
    t.claimedBy = NONE(f['Claimed by']) ? '' : f['Claimed by'];
    t.claimDev = t.claimedBy.split(/\s*@\s*/)[0].trim().toLowerCase();
    t.assignee = NONE(f.Assignee) ? '' : String(f.Assignee).trim().toLowerCase();
    t.proposalId = NONE(f.Proposal) ? '' : f.Proposal;
    t.proposal = t.proposalId ? parseProposal(read(path.join(STATE, 'proposals', `${t.proposalId}.md`))) : null;
    t.check = parseCheck(read(path.join(STATE, 'checks', `CHECK-${t.id}.md`)));
    t.proposalFile = t.proposal ? `proposals/${t.proposalId}.md` : '';
    t.checkFile = t.check ? `checks/CHECK-${t.id}.md` : '';
    t.review = parseReview(read(path.join(STATE, 'reviews', `${t.id}.md`)));
    t.reviewFile = t.review ? `reviews/${t.id}.md` : '';
    t.dependents = [];
  }
  for (const t of plan.tasks) for (const d of t.deps) byId[d].dependents.push(t.id);

  for (const t of plan.tasks) {
    const reasons = [];
    const openDeps = t.deps.filter((d) => !byId[d].done);
    const mod = modById[t.module];
    const openMods = (mod?.dependsOn || []).filter((m) => modById[m] && modById[m].status !== 'COMPLETED');
    for (const d of openDeps) reasons.push({ kind: 'dep', ref: d, text: `Waits for ${d} — ${byId[d].title} (${byId[d].state})` });
    for (const m of openMods) reasons.push({ kind: 'module', ref: m, text: `Module ${t.module} waits for module ${m} — ${modById[m].name} [${modById[m].status}]` });
    for (const d of t.missingDeps) reasons.push({ kind: 'plan', text: `Depends on ${d}, which is not in the plan` });

    let status;
    if (t.done) status = 'done';
    else if (t.state === 'NEEDS_HUMAN') status = 'needs_human';
    else if (t.state === 'BLOCKED') status = 'blocked';
    else if (t.state === 'IN_PROGRESS') status = 'in_progress';
    else if (t.state === 'PROPOSED') status = 'awaiting_you';
    else if (t.claimDev && t.claimDev !== dev) status = 'claimed_other';
    else if (openDeps.length || openMods.length || t.missingDeps.length) status = 'waiting';
    else status = 'ready';
    t.status = status;

    if (status === 'needs_human') {
      const fb = t.proposal?.lastBuildReview || t.proposal?.lastReview || t.check?.lastReview || '';
      reasons.unshift({ kind: 'human', text: `Needs a human: ${t.notes || 'review rejected 3 times'}${fb ? ` — last review: ${fb}` : ''}` });
    }
    if (status === 'blocked') reasons.unshift({ kind: 'blocked', text: `Blocked: ${t.notes || t.check?.deps || 'see check report'}` });
    if (status === 'claimed_other') reasons.unshift({ kind: 'claim', text: `Claimed by ${t.claimedBy}` });
    if (/conflict/i.test(t.notes) && !t.done) reasons.push({ kind: 'conflict', text: t.notes });
    if (status === 'awaiting_you') reasons.unshift({ kind: 'you', text: `Proposal ${t.proposalId} is waiting for human review` });
    if (!t.done && t.review) {
      const stageName = { REQUIREMENTS: 'requirement check', CODE: 'code review', TESTS: 'test run' }[t.review.stage];
      if (stageName && status === 'in_progress') reasons.unshift({ kind: 'review', text: `In ${stageName}` });
      for (const c of t.review.comments.filter((x) => (x.status === 'OPEN' || x.status === 'NOT_FIXED') && x.severity !== 'suggestion' && x.severity !== 'unrelated'))
        reasons.push({ kind: 'review', ref: c.id, text: `Review comment ${c.id} (${c.ref}) at ${c.where}: ${c.comment}${c.status === 'NOT_FIXED' ? ' — fixer could not fix it' : ''}` });
    }
    if (t.proposal && /^no/i.test(t.proposal.pushed)) reasons.push({ kind: 'push', text: `Not pushed: ${t.proposal.pushed.replace(/^no\s*[—-]\s*/i, '')}` });
    t.blockers = reasons;
  }

  const memo = {};
  const downstream = (id) => {
    if (memo[id]) return memo[id];
    const set = new Set(); memo[id] = set;
    for (const c of byId[id].dependents) if (!byId[c].done) { set.add(c); for (const x of downstream(c)) set.add(x); }
    return set;
  };
  for (const t of plan.tasks) t.holdsUp = t.done ? 0 : downstream(t.id).size;

  const rootsOf = (id, seen) => {
    const out = [];
    for (const d of byId[id].deps) {
      if (byId[d].done || seen.has(d)) continue;
      seen.add(d);
      if (byId[d].status === 'waiting') out.push(...rootsOf(d, seen)); else out.push(d);
    }
    return [...new Set(out)];
  };
  for (const t of plan.tasks) t.roots = t.status === 'waiting' ? rootsOf(t.id, new Set([t.id])) : [];

  // my next task: urgent first, then assigned to me, then unassigned (never a teammate's)
  const ready = plan.tasks.filter((t) => t.status === 'ready' && (!t.assignee || t.assignee === dev));
  const next = ready.find((t) => t.priority === 'URGENT') || ready.find((t) => t.assignee === dev) || ready[0] || null;
  if (next) next.isNext = true;

  const depth = {};
  const dfs = (id, stk = new Set()) => {
    if (depth[id] !== undefined) return depth[id];
    if (stk.has(id)) return 0;
    stk.add(id);
    const d = byId[id].deps.length ? 1 + Math.max(...byId[id].deps.map((x) => dfs(x, stk))) : 0;
    stk.delete(id);
    return (depth[id] = d);
  };
  for (const t of plan.tasks) t.depth = dfs(t.id);

  for (const m of plan.modules) {
    const ts = m.tasks.map((id) => byId[id]);
    m.done = ts.filter((t) => t.done).length;
    m.total = ts.length;
  }

  // pipeline: where the work is, stage by stage
  const proposals = plan.tasks.filter((t) => t.proposal);
  const pipeline = {
    stack: stack.exists ? (/APPROVED|DETECTED/.test(stack.status) ? 'done' : 'waiting') : 'todo',
    plan: plan.tasks.length ? (/NEEDS_HUMAN/.test(plan.header['Plan review'] || '') ? 'waiting' : 'done') : 'todo',
    checks: plan.tasks.filter((t) => t.check).length,
    proposals: proposals.length,
    awaitingHuman: plan.tasks.filter((t) => t.status === 'awaiting_you').length,
    inBuild: plan.tasks.filter((t) => t.status === 'in_progress').length,
    reqCheck: plan.tasks.filter((t) => !t.done && t.review?.stage === 'REQUIREMENTS').length,
    codeReview: plan.tasks.filter((t) => !t.done && t.review?.stage === 'CODE').length,
    testing: plan.tasks.filter((t) => !t.done && t.review?.stage === 'TESTS').length,
    openComments: plan.tasks.reduce((n, t) => n + (t.done || !t.review ? 0 : t.review.counts.open), 0),
    needsHuman: plan.tasks.filter((t) => t.status === 'needs_human').length,
    done: plan.tasks.filter((t) => t.done).length,
    pushed: proposals.filter((t) => t.proposal.pushed && !/^no/i.test(t.proposal.pushed)).length,
  };

  return {
    generated: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    project: path.basename(path.dirname(STATE)),
    dev,
    hasPlan: plan.tasks.length > 0,
    header: plan.header,
    assumptions: plan.assumptions,
    prd: parsePrd(read(path.join(STATE, 'prd.md'))),
    stack,
    architecture: parseArchitecture(read(path.join(STATE, 'architecture.md'))),
    prototype: parsePrototype(path.join(STATE, 'prototype')),
    modules: plan.modules,
    tasks: plan.tasks.map(({ fields, ...t }) => t),
    nextId: next?.id || null,
    team: {
      exists: team.exists, sync: team.sync,
      members: team.members.map((m) => {
        const mine = plan.tasks.filter((t) => t.assignee === m.id);
        const open = mine.filter((t) => !t.done);
        return { ...m, me: m.id === dev, assigned: open.map((t) => t.id), working: plan.tasks.filter((t) => !t.done && t.claimDev === m.id).map((t) => t.id),
          done: mine.filter((t) => t.done).length, load: open.reduce((n, t) => n + sizePoints(t.size), 0) };
      }),
      unassigned: plan.tasks.filter((t) => !t.done && !t.assignee && !t.claimDev).map((t) => t.id),
    },
    pipeline,
    log: parseLog(read(path.join(STATE, 'activity.log'))),
  };
}
