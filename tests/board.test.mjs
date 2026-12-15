// Smoke test for scripts/board.mjs: generates the board from the sample state,
// checks the page script parses, and checks the derived statuses and blockers.
// Run: node tests/board.test.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'inch-board-')), 'board.html');
execFileSync(process.execPath, [path.join(root, 'scripts/board.mjs'), '--state', path.join(root, 'tests/fixtures/sample-state'), '--out', out, '--dev', 'ab'], { stdio: 'pipe' });

const html = fs.readFileSync(out, 'utf8');
const js = html.split('<script>')[1].split('</script>')[0];
new Function(js); // throws on a syntax error
assert.ok(!/https?:\/\//.test(html.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '')), 'page must not reference external URLs');

const data = JSON.parse(html.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const T = Object.fromEntries(data.tasks.map((t) => [t.id, t]));
const expect = {
  'M0-T01': 'done', 'M0-T04': 'in_progress', 'M1-T01': 'awaiting_you', 'M1-T02': 'waiting',
  'M1-T03': 'claimed_other', 'M1-T04': 'needs_human', 'M2-T01': 'ready', 'M2-T02': 'blocked',
  'M2-T03': 'waiting', 'M3-T02': 'waiting',
};
for (const [id, s] of Object.entries(expect)) assert.equal(T[id].status, s, `${id} status`);
assert.equal(data.nextId, 'M2-T01', 'next task');
assert.ok(T['M1-T02'].blockers.some((b) => b.ref === 'M1-T01'), 'M1-T02 waits for M1-T01');
assert.ok(T['M1-T02'].blockers.some((b) => b.kind === 'module' && b.ref === 'M0'), 'M1 waits for module M0');
assert.deepEqual(T['M3-T01'].roots, ['M2-T02'], 'root cause of M3-T01');
assert.ok(T['M0-T04'].holdsUp >= 4, 'M0-T04 holds up downstream work');
assert.ok(T['M0-T03'].blockers.some((b) => b.kind === 'push'), 'unpushed work is flagged');
assert.match(T['M1-T04'].blockers[0].text, /mail provider/, 'needs-human shows last review feedback');
// build review record (.inchstone/reviews/M0-T04.md)
const rv = T['M0-T04'].review;
assert.equal(rv.stage, 'CODE', 'review stage');
assert.equal(rv.requirements.length, 4); assert.ok(rv.requirements.every((r) => r.result === 'MET'), 'requirements met');
assert.deepEqual(rv.counts, { open: 1, fixed: 1, verified: 2, info: 1, total: 5 }, 'comment counts');
assert.equal(rv.rounds[1].mode, 'delta', 'second requirement round re-checks only the fix');
assert.equal(T['M0-T04'].reviewFile, 'reviews/M0-T04.md');
assert.ok(T['M0-T04'].blockers.some((b) => b.kind === 'review' && b.ref === 'C1.2'), 'open blocking comment is a blocker');
assert.ok(!T['M0-T04'].blockers.some((b) => b.ref === 'C1.3' || b.ref === 'C1.1'), 'suggestions and fixed comments do not block');
// team
assert.equal(data.team.members.length, 2);
const xy = data.team.members.find((m) => m.id === 'xy');
assert.deepEqual(xy.working, ['M1-T03']); assert.ok(xy.assigned.includes('M3-T01'));
assert.equal(data.team.members.find((m) => m.id === 'ab').me, true);
assert.equal(T['M2-T01'].assignee, 'ab'); assert.ok(!data.team.unassigned.includes('M2-T01'));
assert.equal(T['M0-T04'].size, 'S', 'task size'); assert.equal(T['M0-T01'].size, '', 'size is optional');
assert.equal(data.pipeline.codeReview, 1); assert.equal(data.pipeline.openComments, 1);
// prototype (.inchstone/prototype/)
const pt = data.prototype;
assert.equal(pt.exists, true); assert.equal(pt.hasHtml, true); assert.equal(pt.status, 'DRAFT');
assert.equal(pt.review, 'APPROVED (2/3)'); assert.equal(pt.screens.length, 4);
assert.deepEqual(pt.screens[2], { id: 'S3', name: 'Cart', route: '#/cart', features: 'Cart', notes: 'Change quantities, remove items' });
assert.deepEqual(pt.flows.map((f) => f.steps.length), [4, 3]);
assert.deepEqual(pt.notShown, ['Real card payments and order emails.']);
assert.equal(pt.feedback[0].status, 'APPLIED');
assert.ok(!html.includes('Corner Shop prototype'), 'the prototype HTML is not embedded in the board');
console.log('board test passed:', out);
