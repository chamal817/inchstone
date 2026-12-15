---
description: Plan a PRD into Common + feature modules of small atomic tasks with auto-detected dependencies, with a dedicated reviewer subagent for every step (stack, plan, check, proposal), then prepare ONLY the next single task, and pause for human proposal review.
argument-hint: <path-to-PRD | pasted PRD text> [--extend | --replace] [--batch N] | approve [A|B|C] | stack: <your technologies>   (omit to continue)
---

# /inchstone:start

You are running the Inchstone **start** workflow. Input: `$ARGUMENTS`

This command may run without a person watching (for example when started from the Inchstone board). Whenever a step needs an answer from the developer and none is available in this session, do not guess: log the matching `WAITING_FOR_...` event, say exactly what is needed and which command or board button provides it, and stop.

Human touchpoints are only (a) providing the PRD, (b) approving or choosing the technology stack when the project is new or missing a layer, and (c) reviewing the proposal and running it. Do everything else yourself, and log every step.

## Conventions (use these exactly)

- State folder: `.inchstone/` with `prd.md`, `stack.md`, `architecture.md`, `tasks.md`, `activity.log`, `checks/CHECK-<task-id>.md`, `proposals/PROP-<task-id>.md`.
- Subagents (call them with the Agent tool and that `subagent_type`). Every producing step has its own dedicated reviewer:

  | Step | Producer | Reviewer |
  |---|---|---|
  | Stack | `inchstone:stack-advisor` | `inchstone:stack-reviewer` |
  | Architecture | `inchstone:architect` | `inchstone:architecture-reviewer` |
  | Plan | `inchstone:planner` | `inchstone:plan-reviewer` |
  | Pre-proposal check | `inchstone:checker` | `inchstone:check-reviewer` |
  | Proposal | `inchstone:proposer` | `inchstone:proposal-reviewer` |

- **Review loop** (used by every step above; `<STEP>` is `STACK`, `ARCH`, `PLAN`, `CHECK` or `PROPOSAL`). For attempt `N` = 1, 2, 3:
  1. Call the step's reviewer with the step's inputs, `N`, and the earlier feedback. Log `<STEP>_REVIEW_N`.
  2. Read the **last line** of the reply. It must start with `STATUS: APPROVED` or `STATUS: REJECTED - `; if not, re-ask the reviewer once for the status line only.
  3. Record the attempt where the step says (attempt, result, timestamp, feedback).
  4. `APPROVED` → log `<STEP>_APPROVED` and continue the step.
  5. `REJECTED` and `N < 3` → log `<STEP>_REJECTED` with a one-line summary, call the step's producer again with the feedback and `N` to fix the same file, log `<STEP>_REVISED`, repeat.
  6. `REJECTED` and `N = 3` → log `<STEP>_NEEDS_HUMAN` and follow the step's own "after 3 rejections" rule. Never continue as if it were approved.
- Logging, after **every** step below (timestamps always from the shell, UTC):
  ```bash
  printf '%s | %-17s | %-18s | %-10s | %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "start" "<EVENT>" "<ref or ->" "<message>" >> .inchstone/activity.log
  ```
- Developer short ID (`DEV`), computed once:
  ```bash
  DEV=$(node "${CLAUDE_PLUGIN_ROOT}/scripts/team.mjs" whoami)
  ```
  It prints the member ID from `.inchstone/team.md` (matched by `git config user.name`), or `INCHSTONE_DEV`, or the initials of the git user name when there is no team. If it exits non-zero, show its message (the developer is not a member of this team yet) and stop.
- **Team sync** (no-op when the project has no team sync): before reading any state, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" pull`; if it prints `"ok": false`, show its `reason` and stop. Claim tasks only with `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" claim <task-id> --dev "$DEV"` (atomic across the team; never write `Claimed by` by hand). Before you stop or pause, publish your state changes with `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" push -m "<command>: <task-id> <what changed>"` and mention it if it fails.
- **Assignees**: a task's `Assignee` is the team member planned to do it (`/inchstone:team assign`). Only pick tasks assigned to `DEV` or unassigned; never claim a task assigned to another active member unless the developer explicitly says to take it over (then claim with `--take`).
- When you edit `tasks.md`, always also update `Last updated:` and the Module Index row.

## Step 1 — Initialise

1. `mkdir -p .inchstone/checks .inchstone/proposals` and create `activity.log` if missing.
2. Compute `DEV`. Log `SESSION_START` with `dev=<DEV>`.
3. If this is a git repository and `.inchstone/` is not ignored (`git check-ignore -q .inchstone/x`), tell the user once that they may want to add `.inchstone/` to `.gitignore`. Do not edit their `.gitignore` yourself.

## Step 2 — Get the PRD

- If `$ARGUMENTS` starts with `approve` or `stack:`, it is the developer's technology stack decision, not a PRD. Require `.inchstone/prd.md` and a `stack.md` with `Status: PENDING_APPROVAL` (otherwise explain and stop), log `STACK_DECISION_RECEIVED`, and go to Step 3.3.
- If `$ARGUMENTS` contains `--batch <N>` (N from 1 to 5), remove it and remember `BATCH=N` (default `BATCH=1`). See Step 6.
- If `$ARGUMENTS` ends with `--extend` or `--replace`, remove that flag from the arguments and remember it as the developer's answer to the replace/extend question below.
- If `$ARGUMENTS` is a path to an existing file, read it and copy it to `.inchstone/prd.md` with a first line `<!-- source: <path>, captured <UTC timestamp> -->`. Markdown and text files are copied as is. For a PDF, read it with the Read tool and write its text as Markdown (keep headings, lists and tables). For a Word file, prefer the converted `.md` next to it (the board creates one); if there is none, tell the developer to save it as PDF or Markdown and stop.
- If `$ARGUMENTS` is non-empty text that is not a path, save it as `.inchstone/prd.md` with source `inline`.
- If `$ARGUMENTS` is empty:
  - and `.inchstone/tasks.md` exists: log `PLAN_CONTINUE` and skip to Step 5 (continue the existing plan). If its header says `Plan review: NEEDS_HUMAN`, running `/inchstone:start` again is the developer's acceptance: record `ACCEPTED_BY_HUMAN` as described in Step 4.
  - and `prd.md` exists with `stack.md` at `PENDING_APPROVAL`: log `STACK_APPROVAL_RESUMED` and go to Step 3.2 (show the options again).
  - and `prd.md` exists without a plan (for example, it was saved from the board): log `PRD_REUSED` and plan it from Step 3 (reuse `stack.md` and `architecture.md` where the rules there allow).
  - otherwise: ask the user for the PRD (path or text), log `WAITING_FOR_PRD`, and stop.
- If a PRD was given **and** `tasks.md` already exists: use the `--extend`/`--replace` flag if one was given; otherwise ask the user whether to (a) replace the plan (archive the old `tasks.md` and `architecture.md` to `.inchstone/archive/<name>-<timestamp>.md` first), or (b) extend it with new modules/tasks. If nobody can answer, log `WAITING_FOR_PLAN_MODE` and stop. Log the choice. Never discard an existing plan without asking. When extending, append the new PRD to `prd.md` under a `## Addendum — <source>, <timestamp>` heading instead of overwriting it.

Log `PRD_CAPTURED` with the source.

## Step 3 — Technology stack

The stack must be settled before planning. Existing code decides it; for new work the developer approves it.

### 3.1 Assess

- If `stack.md` exists with `Status: DETECTED` or `APPROVED`, reuse it: log `STACK_REUSED` and go to 3.4. (When extending a plan with a new PRD, still run the assessment below in case the new PRD needs a layer the project does not have yet; keep all existing rows.)
- Otherwise call `inchstone:stack-advisor` in mode `ASSESS` with the PRD path, project root and `DEV`. Log `STACK_ADVISOR_INVOKED`, then log the result.
  - Run the **review loop** with `inchstone:stack-reviewer` (mode `ASSESS`). Record each attempt as a `Stack review:` line at the top of `stack.md` (`APPROVED (N/3)` or the latest feedback). After 3 rejections: set `Status: PENDING_APPROVAL`, add the unresolved feedback under Compatibility notes, and go to 3.2 so the developer decides (for a detected stack, `/inchstone:start approve` keeps it as written).
  - `EXISTING` (`Status: DETECTED`): log `STACK_DETECTED`. Show the user the detected stack (one line per layer, including the UI library and styling) and any PRD tech conflicts, with the note that the existing technologies will be used. No approval is needed. Go to 3.4.
  - `NEW` or `HYBRID` (`Status: PENDING_APPROVAL`): first run 3.4 (the architecture is drafted on Option A provisionally, so the developer can see it while choosing), then go to 3.2.

### 3.2 Ask the developer to choose

Show options A (recommended), B and C side by side: each layer's technology, the main reason, and pros/cons. For `HYBRID`, show the locked existing layers first and say that only the missing layers are being chosen.

Ask the developer to choose, using the AskUserQuestion tool when it is available:

- **Approve Option A (Recommended)**
- **Option B — <label>**
- **Option C — <label>**
- **Other** — they name their own technologies and frameworks (any layer they leave out will be filled with a compatible suggestion).

Log `STACK_APPROVAL_REQUESTED`. If you cannot get an answer in this session, log `WAITING_FOR_STACK_APPROVAL` and stop with:

> Run `/inchstone:start approve` (Option A), `/inchstone:start approve B` or `approve C`, or `/inchstone:start stack: <your technologies>`, for example `stack: Vue 3, Vite, Tailwind, Pinia, Laravel, MySQL`.

### 3.3 Record the decision

Call `inchstone:stack-advisor` in mode `FINALIZE` with the decision (`RECOMMENDED`, `OPTION B`, `OPTION C`, or the developer's own list and any per-layer changes). If it returns compatibility notes, show them and ask once whether to keep the developer's choice as is or apply the suggested fix; the developer's answer is final. Then run the **review loop** with `inchstone:stack-reviewer` (mode `FINALIZE`, pass the developer's decision verbatim) and record it in the `Stack review:` line. After 3 rejections, show the feedback and ask the developer once whether to keep the file as is; their answer is final. Confirm `stack.md` now has `Status: APPROVED`. Log `STACK_APPROVED` with the decision and `DEV`. Then go to 3.4 (the provisional architecture is updated to the approved stack).

### 3.4 Architecture

Skip this when `architecture.md` exists with `Stack basis` matching the current stack status (`APPROVED` or `DETECTED`), the PRD has not changed since it was written, and its `Architecture review` is `APPROVED` — log `ARCHITECTURE_REUSED`. Otherwise call `inchstone:architect` with the PRD, the stack, the project root, the existing `architecture.md` to update (if any) and `stack-changed` when the stack was just approved. Log `ARCHITECT_INVOKED`. Then run the **review loop** with `inchstone:architecture-reviewer`; record each attempt in the `- Architecture review:` header line. After 3 rejections, set `- Architecture review: NEEDS_HUMAN — <latest feedback>`, show the feedback, and continue (the plan reviewer checks the architecture again; the developer can edit it at any time). Log `ARCHITECTURE_READY` with the component count.

If the stack is still `PENDING_APPROVAL`, return to 3.2 now; otherwise go to Step 4.

## Step 4 — Plan

Call `inchstone:planner` (it writes `tasks.md` and links the architecture's components to modules) with: PRD path `.inchstone/prd.md`, stack file `.inchstone/stack.md`, original source, project root, `DEV`, whether to create, replace or extend `tasks.md`, and `.inchstone/prototype/prototype.md` if its `Status` is `APPROVED` (the client-approved prototype; never wait for or build one here, see `/inchstone:prototype`). Log `PLANNER_INVOKED` before and `PLAN_CREATED` after (include module and task counts).

Then run the **review loop** with `inchstone:plan-reviewer` (pass whether the plan was created, replaced or extended, and the pre-existing task IDs when extended). Record each attempt as a `- Plan review:` line in the header of `tasks.md` (`APPROVED (N/3)` or `NEEDS_HUMAN — <feedback>`), with a short `## Plan Review History` table at the end of the file.

After 3 rejections: set `- Plan review: NEEDS_HUMAN — <latest feedback>`, show the plan (Step 5) with the unresolved feedback, and stop **without** preparing a proposal. Tell the developer they can edit `tasks.md` and run `/inchstone:start` to continue (which accepts the plan: set `- Plan review: ACCEPTED_BY_HUMAN by <DEV> @ <timestamp>`, log `PLAN_ACCEPTED_BY_HUMAN`), or add detail to the PRD and run `/inchstone:start <PRD>` again.

## Step 5 — Show the plan, module by module

Print a compact view for the user, for example:

```
M0 — Common            [PENDING]   0/4   depends on: —
  [ ] M0-T01  Set up shared API client                  deps: —
  [ ] M0-T02  Add shared form field components          deps: M0-T01
M1 — Auth              [PENDING]   0/5   depends on: M0
  [ ] M1-T01  Login form UI                             deps: M0-T02
  ...
```

Show the stack in one line above the plan (for example `Stack (APPROVED): Next.js 15 · TypeScript · Tailwind + shadcn/ui · Prisma · PostgreSQL · Vitest`). Include the planner's assumptions and open questions underneath. Log `PLAN_DISPLAYED`.

**Team split**: if `.inchstone/team.md` has active members and the plan was just created or extended, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/team.mjs" assign --sync` (deterministic; balanced by size, capacity, skills and dependency chains) and show each member's tasks in the plan view (add the assignee after each task). Then continue with Step 6 for `DEV`'s own tasks only; teammates prepare theirs with `/inchstone:start` on their machines.

## Step 6 — Prepare ONLY the next single task's proposal (or a batch, when asked)

By default prepare exactly one proposal. With `--batch N`, prepare up to `N` proposals for **independent** tasks at once (faster delivery; each one still waits for the developer's approval):

- Select up to `N` ready tasks (6b rules) that do not depend on each other, are not in a dependency chain with each other, and whose `Files` do not overlap. Log `BATCH_SELECTED` with their IDs.
- Claim all of them (6c), then run 6d → 6f for each task **in parallel** (one Agent call per task in the same message for the checker, then for the proposer, then for the proposal reviewer). Each task keeps its own review loop and limits.
- In Step 7, list every prepared proposal; the developer can approve several at once with `/inchstone:run PROP-a PROP-b ...`.
- The 6a guard counts the batch: do not prepare new proposals while this developer still has `N` or more tasks in `PROPOSED`, `IN_PROGRESS` or `NEEDS_HUMAN`.

### 6a. Guard: one pending proposal per developer

If `BATCH` or more tasks (default 1) have State `PROPOSED`, `IN_PROGRESS` or `NEEDS_HUMAN` with `Claimed by: <DEV>`, do not prepare another. Show that task and its proposal path, log `PENDING_PROPOSAL_EXISTS`, and go to Step 7.

Exception: a task of this developer in `NEEDS_HUMAN` with Notes `Check review rejected 3 times` and no proposal. Running `/inchstone:start` again means the developer has looked at it: set its State back to `TODO` (keep the claim), log `CHECK_RETRY`, and continue from 6d with that task.

### 6b. Select the next ready task

A task is ready when its checkbox is `[ ]`, its State is `TODO`, every task in its `Depends on` is `[x]`, every module in its module's `Depends on` is `[COMPLETED]`, it is not `Claimed by` another developer, and its `Assignee` is `DEV` or empty (see Assignees). Pick in this order: ready `URGENT` tasks, then ready tasks assigned to `DEV`, then ready unassigned tasks — each in file order. If only other members' tasks are ready, say so (name them and their assignees) instead of taking one.

- None ready and every task is `[x]`: log `PLAN_COMPLETED`, tell the user, stop.
- None ready otherwise: list the blocking reasons (unfinished dependencies, BLOCKED or NEEDS_HUMAN tasks, other developers' claims), log `NO_READY_TASK`, stop.

Log `TASK_SELECTED`.

### 6c. Claim it

Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" claim <task-id> --dev "$DEV"`. It re-reads the team state, refuses if a teammate claimed the task first, and otherwise sets `Claimed by`, `Assignee` (if empty) and the module status, publishes the claim and logs `TASK_CLAIMED`. If it refuses, go back to 6b and pick the next task (a refused claim does not count towards the 5 returns).

### 6d. Pre-proposal check

Call `inchstone:checker` with the task ID, `DEV`, and the state paths. Log `CHECK_INVOKED` and then `CHECK_RESULT` with the verdict.

**Check review only when it matters** (saves a subagent per task): run the review loop when the verdict is `SKIP_DONE`, `BLOCKED` or `CONFLICT`, or the done status is `PARTIAL` — these act on evidence that must be right. A `PROCEED` with done status `NOT_DONE` and no conflict warnings goes straight to the proposal (the proposal reviewer checks the findings it uses); log `CHECK_REVIEW_SKIPPED`.

When it runs, run the **review loop** with `inchstone:check-reviewer` before acting on the verdict. Record each attempt in a `## Check Review History` table at the end of `CHECK-<task-id>.md`. After 3 rejections: set the task State `NEEDS_HUMAN`, Notes `Check review rejected 3 times`, keep the claim, and go to Step 7 showing the verdict and the reviewer's last feedback (the developer can fix the cause and run `/inchstone:start` again). Never mark a task done or blocked on a check that was not approved.

Act on the **approved** verdict:

- `SKIP_DONE`: mark the task `[x]`, State `DONE`, Notes `Already implemented — <reason> (see CHECK-<id>)`; update the module's done count; if every task in the module is `[x]`, set the module to `[COMPLETED]` and log `MODULE_COMPLETED`. Log `TASK_SKIPPED_DONE`, then go back to 6b.
- `BLOCKED`: set State `BLOCKED`, Notes with the missing dependencies, clear `Claimed by`. Log `TASK_BLOCKED`, go back to 6b.
- `CONFLICT`: keep State `TODO`, Notes `Conflict: <who/branch>`, clear `Claimed by`. Log `TASK_CONFLICT`, go back to 6b.
- `PROCEED`: continue to 6e.

Going back to 6b may happen at most 5 times in one run. After that, stop, summarise what was skipped and why, and log `AUTO_SKIP_LIMIT`.

### 6e. Write the proposal

Call `inchstone:proposer` with the task ID, the check report path, `DEV`, and the state paths. Confirm `.inchstone/proposals/PROP-<task-id>.md` exists with `Proposal ID: PROP-<task-id>`. Set the task's `Proposal: PROP-<task-id>`. Log `PROPOSAL_CREATED`.

### 6f. Proposal review (max 3 attempts)

Run the **review loop** with `inchstone:proposal-reviewer` (proposal path, check report path, state paths). Record each attempt as a row in the proposal's Review History and set `Agent review attempts: N/3`.

- Approved: set proposal Status `AGENT_APPROVED`, task State `PROPOSED`. Go to Step 7.
- After 3 rejections: set proposal Status `NEEDS_HUMAN`, task State `NEEDS_HUMAN`. Go to Step 7 and show the full last feedback.

## Step 7 — Pause for human proposal review

Log `PAUSED_FOR_HUMAN`. Then stop and show the user:

- The task (ID, title, module) and why it was picked.
- Pre-check summary: done status and reason, dependencies, gaps, conflicts.
- Review results for every step that ran this time: stack, plan, check and proposal (result and attempts each).
- Proposal path and ID.
- PRD UI overrides (codebase style wins), if any.
- Tasks skipped as already done or blocked during this run.
- The board: `.inchstone/board.html` (kept up to date automatically; `/inchstone:board` opens it) shows every task, its dependency links and blockers.
- Next action, worded like:
  > Review `.inchstone/proposals/PROP-<task-id>.md`. To build it, run `/inchstone:run PROP-<task-id>`. To request changes, run `/inchstone:revise PROP-<task-id> <your feedback>` (or `... drop <reason>` to skip the task).

  If the status is `NEEDS_HUMAN`, say the proposal reviewer rejected it 3 times, show the last feedback, and say the user can give feedback with `/inchstone:revise PROP-<task-id> <feedback>`, or edit the proposal themselves and then run it.

Do not start building. Do not create branches here.
