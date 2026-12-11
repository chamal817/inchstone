// Line-level reader/editor for .inchstone/tasks.md, plus a field-level 3-way merge.
// Edits keep every other line exactly as it was, so git diffs stay small.

const NONE = (v) => v == null || /^[—–-]*$/.test(String(v).trim());
const TASK_RE = /^- \[( |x|X)\] \*\*(M\d+-T\d+)\*\* — (.+)$/;
const FIELD_RE = /^(\s+)- ([A-Za-z ]+):\s*(.*)$/;
const MOD_RE = /^## (M\d+) — (.+)$/;
const SIZE_POINTS = { XS: 1, S: 2 };

export function parse(text) {
  const lines = String(text || '').split(/\r?\n/);
  const tasks = new Map(), modules = new Map(), index = new Map();
  let mod = null, task = null, inIndex = false;
  lines.forEach((raw, i) => {
    const line = raw.replace(/\s+$/, '');
    let m;
    if (/^## /.test(line)) { inIndex = /^## Module Index/i.test(line); task = null; mod = null; }
    if ((m = line.match(MOD_RE))) { mod = { id: m[1], name: m[2], heading: i, statusLine: -1, tasks: [] }; modules.set(m[1], mod); return; }
    if (inIndex && (m = line.match(/^\|\s*(M\d+)\s*\|/))) { index.set(m[1], i); return; }
    if (!mod) return;
    if (/^Status:/.test(line) && !task) { mod.statusLine = i; return; }
    if ((m = line.match(TASK_RE))) { task = { id: m[2], line: i, done: m[1].toLowerCase() === 'x', title: m[3], module: mod.id, fields: new Map(), lastLine: i }; tasks.set(task.id, task); mod.tasks.push(task.id); return; }
    if (task && (m = line.match(FIELD_RE))) { task.fields.set(m[2].trim(), { line: i, value: m[3].trim(), indent: m[1] }); task.lastLine = i; return; }
    if (task && line.trim() && !/^\s/.test(line)) task = null;
  });
  return { lines, tasks, modules, index, eol: /\r\n/.test(text) ? '\r\n' : '\n' };
}

const join = (p) => p.lines.join(p.eol);

export function getTask(text, id) {
  const t = parse(text).tasks.get(id);
  if (!t) return null;
  const f = Object.fromEntries([...t.fields].map(([k, v]) => [k, NONE(v.value) ? '' : v.value]));
  return { id, done: t.done, title: t.title, module: t.module, fields: f };
}

export function listTasks(text) {
  const p = parse(text);
  return [...p.tasks.keys()].map((id) => getTaskFrom(p, id));
}
function getTaskFrom(p, id) {
  const t = p.tasks.get(id);
  return { id, done: t.done, title: t.title, module: t.module, fields: Object.fromEntries([...t.fields].map(([k, v]) => [k, NONE(v.value) ? '' : v.value])) };
}

// Set (or add) one field of one task. value '' writes the em dash.
export function setField(text, id, field, value) {
  const p = parse(text);
  const t = p.tasks.get(id);
  if (!t) throw new Error(`Task ${id} is not in tasks.md`);
  const v = value === '' || value == null ? '—' : String(value).replace(/[\r\n]+/g, ' ');
  const f = t.fields.get(field);
  if (f) p.lines[f.line] = `${f.indent}- ${field}: ${v}`;
  else {
    const indent = t.fields.size ? [...t.fields.values()][0].indent : '  ';
    // keep Assignee next to Claimed by when possible
    const after = t.fields.get('Claimed by') || t.fields.get('Priority');
    const at = after ? (field === 'Assignee' && t.fields.get('Claimed by') ? t.fields.get('Claimed by').line : after.line) + 1 : t.lastLine + 1;
    p.lines.splice(at, 0, `${indent}- ${field}: ${v}`);
  }
  return join(p);
}

export function setDone(text, id, done) {
  const p = parse(text);
  const t = p.tasks.get(id);
  if (!t) throw new Error(`Task ${id} is not in tasks.md`);
  p.lines[t.line] = p.lines[t.line].replace(/^- \[( |x|X)\]/, done ? '- [x]' : '- [ ]');
  return join(p);
}

export function setHeader(text, key, value) {
  const p = parse(text);
  const i = p.lines.findIndex((l) => new RegExp(`^- ${key}:`).test(l));
  if (i >= 0) p.lines[i] = `- ${key}: ${value}`;
  return join(p);
}

// Recompute module Status lines and the Module Index (Tasks done/total, Status) from the tasks.
export function recompute(text) {
  const p = parse(text);
  for (const [id, mod] of p.modules) {
    const ts = mod.tasks.map((x) => p.tasks.get(x));
    const done = ts.filter((t) => t.done).length;
    const started = ts.some((t) => t.done || !NONE(t.fields.get('Claimed by')?.value) || /IN_PROGRESS|PROPOSED/.test(t.fields.get('State')?.value || ''));
    const status = ts.length && done === ts.length ? 'COMPLETED' : started ? 'IN_PROGRESS' : 'PENDING';
    if (mod.statusLine >= 0) p.lines[mod.statusLine] = `Status: [${status}]`;
    const row = p.index.get(id);
    if (row != null) {
      const cells = p.lines[row].split('|');
      // | Module | Name | Depends on | Tasks | Status |
      if (cells.length >= 7) { cells[4] = ` ${done}/${ts.length} `; cells[5] = ` [${status}] `; p.lines[row] = cells.join('|'); }
    }
  }
  return join(p);
}

export const sizePoints = (size) => SIZE_POINTS[String(size || '').toUpperCase()] || 2;

// ---------- 3-way merge (used as a git merge driver for tasks.md) ----------
const STATE_RANK = { TODO: 1, BLOCKED: 2, NEEDS_HUMAN: 3, PROPOSED: 4, IN_PROGRESS: 5, DONE: 6 };
const claimTime = (v) => (String(v).match(/@\s*(\S+)/) || [])[1] || '9999';

function resolveField(field, base, ours, theirs) {
  if (ours === theirs) return { value: ours };
  if (ours === base) return { value: theirs };
  if (theirs === base) return { value: ours };
  // both changed, differently
  if (field === 'State') return { value: (STATE_RANK[ours] || 0) >= (STATE_RANK[theirs] || 0) ? ours : theirs };
  if (field === 'Claimed by') {
    if (NONE(ours)) return { value: theirs }; if (NONE(theirs)) return { value: ours };
    return { value: claimTime(ours) <= claimTime(theirs) ? ours : theirs, note: `two claims (${ours} / ${theirs}); the earlier one kept` };
  }
  if (field === 'Notes') return { value: NONE(ours) ? theirs : NONE(theirs) ? ours : `${ours} · ${theirs}` };
  return { value: theirs, note: `${field}: both sides changed; kept "${theirs}" over "${ours}"` };
}

export function merge3(baseText, oursText, theirsText) {
  const base = parse(baseText), ours = parse(oursText), theirs = parse(theirsText);
  const idsO = new Set(ours.tasks.keys()), idsT = new Set(theirs.tasks.keys());
  const oursHasAll = [...idsT].every((x) => idsO.has(x)), theirsHasAll = [...idsO].every((x) => idsT.has(x));
  if (!oursHasAll && !theirsHasAll) return { ok: false, notes: ['both sides added different tasks; merge tasks.md by hand'] };
  // layout from the side that has every task (theirs if it added tasks), other side's field changes applied on top
  const layoutIsOurs = oursHasAll;
  let text = layoutIsOurs ? oursText : theirsText;
  const notes = [];
  const all = new Set([...idsO, ...idsT]);
  for (const id of all) {
    const b = base.tasks.get(id), o = ours.tasks.get(id), t = theirs.tasks.get(id);
    if (!o || !t) continue; // added on one side only: already in the layout
    text = setDone(text, id, o.done || t.done); // a finished task stays finished
    const names = new Set([...o.fields.keys(), ...t.fields.keys()]);
    for (const name of names) {
      const bv = b?.fields.get(name)?.value ?? '—', ov = o.fields.get(name)?.value ?? '—', tv = t.fields.get(name)?.value ?? '—';
      const r = resolveField(name, bv, ov, tv);
      if (r.note) notes.push(`${id} ${r.note}`);
      const cur = parse(text).tasks.get(id).fields.get(name)?.value ?? '—';
      if (cur !== r.value) text = setField(text, id, name, NONE(r.value) ? '' : r.value);
    }
  }
  const lu = (p) => (p.lines.find((l) => /^- Last updated:/.test(l)) || '').replace(/^- Last updated:\s*/, '');
  const last = [lu(ours), lu(theirs)].sort().pop();
  if (last) text = setHeader(text, 'Last updated', last);
  return { ok: true, text: recompute(text), notes };
}
