---
name: status
description: Show Inchstone progress. Use when the developer asks where things stand — "status", "what's next", "which tasks are done", "what is waiting for me", "show the plan", "what happened last" — in a project that has `.inchstone/`. Read-only report of the stack, module and task progress, proposals waiting for human review, blocked or NEEDS_HUMAN items, unpushed work, recent activity log entries, and the single next action.
argument-hint: [module ID | task ID | PROP-<task-id>]   (omit for the full overview)
---

# Inchstone — status

Report where the Inchstone workflow stands. Input: `$ARGUMENTS`

This skill is **read-only**: do not change code, `tasks.md`, proposals, branches or the stack. The only write is one log line.

## Steps

1. If `.inchstone/tasks.md` does not exist:
   - if `stack.md` is `PENDING_APPROVAL`, say the stack choice is waiting for the developer and show how to answer (`/inchstone:start approve`, `approve B|C`, or `stack: ...`);
   - otherwise say Inchstone has not started here and suggest `/inchstone:start <PRD path or text>`.
   Then stop.
2. Compute the developer short ID:
   ```bash
   DEV=$(node "${CLAUDE_PLUGIN_ROOT}/scripts/team.mjs" whoami)
   ```
   It prints the member ID from `.inchstone/team.md` (matched by `git config user.name`), or `INCHSTONE_DEV`, or the initials of the git user name when there is no team. If it exits non-zero, show its message (the developer is not a member of this team yet) and stop.
   Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" pull` first (no-op without team sync) so the status includes teammates' work; mention it if it fails.
3. Read `.inchstone/team.md` (if present) and show each member's assigned, in-progress and done tasks. Read `stack.md`, `tasks.md`, the proposals' header tables, and the last 15 lines of `activity.log`. If git is available, also read the current branch and `git status --porcelain` (ignoring `.inchstone/`).
4. With an argument, show only that module, task or proposal in detail (state, dependencies, claim, branch, check verdict and check review, proposal status, proposal/human/feature/code review histories, push result) and its next action. Otherwise show the overview below.

## Overview format

```
Inchstone status — <UTC timestamp>   developer: <DEV>   branch: <current branch>
Stack: <type> (<DETECTED|APPROVED>) — <one line: main technologies>   stack review: <result>
Plan review: <APPROVED (N/3) | NEEDS_HUMAN | ACCEPTED_BY_HUMAN>

Progress: <done>/<total> tasks · <completed>/<total> modules

Module                     Status          Done
M0 — Common                [COMPLETED]     4/4
M1 — Auth                  [IN_PROGRESS]   2/5
M2 — Catalog               [PENDING]       0/6

Waiting for you (human review):
  PROP-M1-T03  Login form UI            AGENT_APPROVED   → /inchstone:run PROP-M1-T03  or  /inchstone:revise PROP-M1-T03 <feedback>
Needs attention:
  M1-T05  NEEDS_HUMAN  Build review rejected 3 times (code) (branch feat/ab-task-m1-t05-...)
  M1-T06  NEEDS_HUMAN  Check review rejected 3 times
  M2-T02  BLOCKED      Missing dependency M0-T06
Not pushed:
  M1-T02  commit a1b2c3d on feat/ab-task-m1-t02-...  (no remote configured)
In progress by others:
  M2-T01  claimed by xy (branch origin/feat/xy-task-m2-t01-...)
Urgent:
  M3 — Payments (2 tasks URGENT)

Recent activity:
  <last 5 to 10 log lines, trimmed>

Next action: <exactly one recommended command, with the reason>
```

Leave out any section that has no entries. End with one line: `Visual board: .inchstone/board.html (/inchstone:board to open)`.

## Choosing the next action (first match wins)

1. Stack waiting for approval → answer the stack choice.
1b. Plan review `NEEDS_HUMAN` → read the plan reviewer's feedback in `tasks.md`, edit the plan if needed, then `/inchstone:start` to accept it.
2. A proposal of this developer in `AGENT_APPROVED` or `NEEDS_HUMAN` → review it, then `/inchstone:run` or `/inchstone:revise`.
3. A task of this developer in `NEEDS_HUMAN` from build review → fix it and re-run `/inchstone:run PROP-<task-id>`; from check review → read the feedback in `CHECK-<task-id>.md`, fix the cause, then `/inchstone:start`.
4. A done task with `Pushed: no` → `/inchstone:run PROP-<task-id>` to retry the push.
5. Ready tasks exist → `/inchstone:start` to prepare the next proposal.
6. All tasks done → the plan is complete.
7. Otherwise → explain what is blocking.

## Log

```bash
printf '%s | %-17s | %-18s | %-10s | %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "status" "STATUS_VIEWED" "${ARGUMENTS:--}" "progress <done>/<total>" >> .inchstone/activity.log
```
