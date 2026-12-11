#!/usr/bin/env node
// git merge driver for .inchstone/tasks.md: merges field by field, so two members changing
// different tasks (or different fields) never conflict. Configured by scripts/lib/sync.mjs:
//   merge.inchstone-tasks.driver = node merge-tasks.mjs %O %A %B
// Writes the result to %A; exit 0 = merged, 1 = conflict (git falls back to a normal conflict).
import fs from 'node:fs';
import { merge3 } from './lib/tasksmd.mjs';

const [base, ours, theirs] = process.argv.slice(2);
try {
  const r = merge3(fs.readFileSync(base, 'utf8'), fs.readFileSync(ours, 'utf8'), fs.readFileSync(theirs, 'utf8'));
  for (const n of r.notes || []) console.error(`inchstone merge: ${n}`);
  if (!r.ok) process.exit(1);
  fs.writeFileSync(ours, r.text);
  process.exit(0);
} catch (e) { console.error(`inchstone merge failed: ${e.message}`); process.exit(1); }
