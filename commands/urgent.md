---
description: Fast-track an urgent module (or task) — auto-check dependencies and multi-developer conflicts, claim the task, pre-check and proposal each reviewed by their own reviewer subagent (PROP-<task-id>), and pause for human proposal review.
argument-hint: <module ID or name | task ID> [reason]
---

# /inchstone:urgent

You are running the Inchstone **urgent** workflow. Input: `$ARGUMENTS`

Fast-track one task from an urgent module ahead of the normal order, without building anything. Log every step.

## Conventions (use these exactly)

- State folder: `.inchstone/` with `prd.md`, `tasks.md`, `activity.log`, `checks/`, `proposals/`.
- Subagents (Agent tool, that `subagent_type`), each step with its own reviewer: `inchstone:checker` → `inchstone:check-reviewer`; `inchstone:proposer` → `inchstone:proposal-reviewer`. Every reviewer ends with `STATUS: APPROVED` or `STATUS: REJECTED - ...` as its last line (re-ask once if malformed); at most 3 attempts per step.
- Logging after every step (shell timestamps, UTC):
  ```bash
  printf '%s | %-17s | %-18s | %-10s | %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "urgent" "<EVENT>" "<ref or ->" "<message>" >> .inchstone/activity.log
  ```
- Developer short ID:
  ```bash
  DEV=$(node "${CLAUDE_PLUGIN_ROOT}/scripts/team.mjs" whoami)
  ```
  It prints the member ID from `.inchstone/team.md` (matched by `git config user.name`), or `INCHSTONE_DEV`, or the initials of the git user name when there is no team. If it exits non-zero, show its message (the developer is not a member of this team yet) and stop.
- **Team sync** (no-op when the project has no team sync): before reading any state, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" pull`; if it prints `"ok": false`, show its `reason` and stop. Claim tasks only with `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" claim <task-id> --dev "$DEV"` (atomic across the team; never write `Claimed by` by hand). Before you stop or pause, publish your state changes with `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" push -m "<command>: <task-id> <what changed>"` and mention it if it fails.
- **Assignees**: a task's `Assignee` is the team member planned to do it (`/inchstone:team assign`). Only pick tasks assigned to `DEV` or unassigned; an urgent task assigned to another active member is claimed only if `$ARGUMENTS` contains `take` (claim with `--take`, and say whose task it was); otherwise report who it is assigned to and stop.
- When you edit `tasks.md`, also update `Last updated:` and the Module Index.

## Step 1 — Initialise and resolve the target

1. If `.inchstone/tasks.md` does not exist, tell the user to run `/inchstone:start <PRD>` first, and stop. If `.inchstone/stack.md` is not `DETECTED` or `APPROVED`, tell them to finish the stack choice with `/inchstone:start`, and stop.
2. Compute `DEV`; log `URGENT_START` with the raw arguments.
3. Parse `$ARGUMENTS`: the first token is a module ID (`M2`), a task ID (`M2-T04`), or a module name (match case-insensitively against module names; if ambiguous, list the matches and stop). Everything after it is the reason (default `—`).
4. If the target is a module that is `[COMPLETED]`, or a task that is `[x]`, say so, log `URGENT_NOTHING_TO_DO`, and stop.
5. Mark the target urgent: set `Priority: URGENT` on the task, or on every unchecked task in the module. Add `Notes: URGENT — <reason>` where Notes is empty. Log `URGENT_MARKED`.

## Step 2 — Pick the task to fast-track (auto dependency check)

Candidates: the target task, or the target module's unchecked tasks in file order. Skip tasks in State `DONE`, `IN_PROGRESS`, `PROPOSED` or `NEEDS_HUMAN` that are claimed by another developer.

For the first candidate:

- If any of its dependencies (task dependencies, and tasks of modules its module depends on) are not `[x]`, walk the dependency chain to the earliest unfinished dependency that has all of its own dependencies done. Fast-track that one instead, mark it `Priority: URGENT` with `Notes: URGENT (unblocks <original task-id>)`, and tell the user why. Log `URGENT_DEPENDENCY_FIRST`.
- If this developer already has a proposal for the chosen task in State `PROPOSED` or `NEEDS_HUMAN`, do not regenerate it: show it, log `URGENT_PROPOSAL_EXISTS`, and go to Step 5.

Log `TASK_SELECTED`.

## Step 3 — Claim and pre-check

1. Claim it with `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" claim <task-id> --dev "$DEV"` (add `--take` only as allowed under Assignees). If it refuses because a teammate claimed it first, report that as a conflict and stop.
2. Call `inchstone:checker` with the task ID, `DEV`, the state paths and the `URGENT` flag. Log `CHECK_INVOKED` and `CHECK_RESULT`.
3. **Check review** (skip it, logging `CHECK_REVIEW_SKIPPED`, when the verdict is `PROCEED` with done status `NOT_DONE` and no conflict warnings): for attempt `N` = 1..3 call `inchstone:check-reviewer`; record each attempt in the report's `## Check Review History`; log `CHECK_REVIEW_N`. `REJECTED` with `N < 3` → the checker revises with the feedback (log `CHECK_REVISED`). `REJECTED` with `N = 3` → task State `NEEDS_HUMAN`, Notes `Check review rejected 3 times`, log `CHECK_NEEDS_HUMAN`, and go to Step 5 showing the feedback.
4. Act on the **approved** verdict:
   - `SKIP_DONE`: mark `[x]`, State `DONE`, Notes with the reason; complete the module if all its tasks are `[x]` (log `MODULE_COMPLETED`). Log `TASK_SKIPPED_DONE`. Return to Step 2 with the next candidate.
   - `CONFLICT` (another developer already has the task, or its branch exists): clear your claim, Notes `Conflict: <who/branch>`. Log `TASK_CONFLICT`. Return to Step 2 with the next candidate in the module.
   - `BLOCKED`: set State `BLOCKED`, clear the claim, record the missing dependencies. Log `TASK_BLOCKED`. Return to Step 2 (which will try to fast-track the missing dependency).
   - `PROCEED`: continue. If the conflict result is `WARN` (file overlap), keep it and make sure the proposal addresses it.

Stop after 5 returns to Step 2; summarise and log `AUTO_SKIP_LIMIT`. If no candidate remains, report why and log `URGENT_NO_CANDIDATE`.

## Step 4 — Proposal and proposal review (max 3 attempts)

1. Call `inchstone:proposer` with the task ID, check report, `DEV`, state paths, and the note that the task is URGENT (set `Priority: URGENT` in the proposal). Set the task's `Proposal: PROP-<task-id>`. Log `PROPOSAL_CREATED`.
2. For attempt `N` = 1..3: call `inchstone:proposal-reviewer`; read the last line (`STATUS: APPROVED` or `STATUS: REJECTED - ...`; re-ask once if malformed); append to Review History and set `Agent review attempts: N/3`; log `PROPOSAL_REVIEW_N`.
   - `APPROVED` → proposal Status `AGENT_APPROVED`, task State `PROPOSED`. Log `PROPOSAL_APPROVED`.
   - `REJECTED`, `N < 3` → log `PROPOSAL_REJECTED`, have `inchstone:proposer` revise with the feedback, log `PROPOSAL_REVISED`, repeat.
   - `REJECTED`, `N = 3` → proposal Status `NEEDS_HUMAN`, task State `NEEDS_HUMAN`. Log `PROPOSAL_NEEDS_HUMAN`.

## Step 5 — Pause for human proposal review

Log `PAUSED_FOR_HUMAN`, then stop and show:

- The urgent target, the task chosen and why (including any dependency fast-tracked first).
- Pre-check summary: done status and reason, dependencies, gaps, conflicts (including file overlaps with other developers' branches).
- Check review and proposal review results and attempts, proposal path and ID, PRD UI overrides.
- The board, `.inchstone/board.html` (`/inchstone:board` opens it), shows what this urgent task unblocks.
- If you have another proposal pending from a normal `/inchstone:start` run, mention that it is still valid and can be run later.
- Next action:
  > Review `.inchstone/proposals/PROP-<task-id>.md`, then run `/inchstone:run PROP-<task-id>` to build it, or `/inchstone:revise PROP-<task-id> <feedback>` to request changes.

Do not build anything or create branches here.
