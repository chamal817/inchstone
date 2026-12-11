---
description: Build one human-approved proposal on a conflict-free feature branch, then run three review stages — requirement check, code review, test run — where a fixer agent fixes each stage's comments and the next round re-checks only the fixed code (max 3 rounds per stage), commit and push the approved code to the remote repository, mark the task done (and its module when complete), then prepare ONLY the next task's proposal and pause for human review.
argument-hint: [PROP-<task-id> ...]   (one or more approved proposals; omit to use your active one)
---

# /inchstone:run

You are running the Inchstone **run** workflow. Input: `$ARGUMENTS`

Running this command is the human's approval of the proposal. Build exactly one task, put it through three review stages (requirements, code, tests) with a fixer agent fixing each stage's comments, push the approved code, record it, prepare the next proposal, and pause. Log every step.

Flow: approved proposal → build → **requirement check** ⟲ fix (re-check only the fix) → **code review** ⟲ fix (re-review only the fix) → **test run** ⟲ fix (fix reviewed, tests re-run) → commit → push → next proposal (check → check review → proposal → proposal review) → pause.

## Conventions (use these exactly)

- State folder: `.inchstone/` with `prd.md`, `tasks.md`, `activity.log`, `checks/`, `proposals/`.
- Subagents (Agent tool, that `subagent_type`), each step with its own reviewer:

  | Step | Producer | Reviewer |
  |---|---|---|
  | Build | you (main agent) | stage 1 `inchstone:requirement-checker` → stage 2 `inchstone:code-reviewer` → stage 3 `inchstone:test-runner`; each stage's comments are fixed by `inchstone:fixer` |
  | Next task's pre-check | `inchstone:checker` | `inchstone:check-reviewer` |
  | Next task's proposal | `inchstone:proposer` | `inchstone:proposal-reviewer` |

- Every reviewer ends with `STATUS: APPROVED` or `STATUS: REJECTED - ...` as its last line (re-ask once if malformed). At most 3 attempts per step; after a rejection the producer fixes the feedback and the reviewer runs again.
- Logging after every step (shell timestamps, UTC):
  ```bash
  printf '%s | %-17s | %-18s | %-10s | %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "run" "<EVENT>" "<ref or ->" "<message>" >> .inchstone/activity.log
  ```
- Developer short ID:
  ```bash
  DEV=$(node "${CLAUDE_PLUGIN_ROOT}/scripts/team.mjs" whoami)
  ```
  It prints the member ID from `.inchstone/team.md` (matched by `git config user.name`), or `INCHSTONE_DEV`, or the initials of the git user name when there is no team. If it exits non-zero, show its message (the developer is not a member of this team yet) and stop.
- **Team sync** (no-op when the project has no team sync): before reading any state, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" pull`; if it prints `"ok": false`, show its `reason` and stop. Claim tasks only with `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" claim <task-id> --dev "$DEV"` (atomic across the team; never write `Claimed by` by hand). Before you stop or pause, publish your state changes with `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" push -m "<command>: <task-id> <what changed>"` and mention it if it fails.
- **Assignees**: a task's `Assignee` is the team member planned to do it (`/inchstone:team assign`). Only pick tasks assigned to `DEV` or unassigned; never claim a task assigned to another active member unless the developer explicitly says to take it over (then claim with `--take`).
- When you edit `tasks.md`, also update `Last updated:` and the Module Index.
- Push only in Step 6, only the task's feature branch, and only after **all three** stages passed: requirement check, code review and test run. Never push the base branch, never force-push, never merge, never stash or discard the user's changes without asking.

## Step 1 — Resolve the proposal

**Several proposals** (`/inchstone:run PROP-a PROP-b ...`): each named proposal is the developer's approval of that proposal. Run Steps 1–6 for each one in turn, in dependency order, each on its own branch from its own base; a failure or `NEEDS_HUMAN` in one stops only that one (log it and continue with the next). Run Step 7 once at the end (with `--batch` behaviour: prepare up to as many next proposals as were built), and summarise every task in Step 8.

1. If `.inchstone/tasks.md` does not exist, tell the user to run `/inchstone:start` first, and stop. If `.inchstone/stack.md` is missing or not `DETECTED`/`APPROVED`, tell the user to settle the stack with `/inchstone:start`, and stop.
2. Compute `DEV`; log `RUN_START` with the arguments.
3. Resolve the proposal:
   - With an argument: normalise it case-insensitively (`prop-m1-t03`, `M1-T03` → `PROP-M1-T03`) and open `.inchstone/proposals/PROP-<task-id>.md`. If it doesn't exist, list the available proposals with their Status and stop.
   - Without an argument: find proposals with Status `AGENT_APPROVED` or `IN_BUILD` whose task is `Claimed by: <DEV>`. Exactly one → use it. None → say there is nothing to run (suggest `/inchstone:start`) and stop. Several → list them and ask which one; stop.
4. Check the proposal Status:
   - `AGENT_APPROVED` → continue.
   - `IN_BUILD` → resume: the branch already exists; continue from Step 3 using it. If `.inchstone/reviews/<task-id>.md` shows a review stage in progress, skip the build in Step 4 and resume Step 5 at that stage with a full round 1.
   - `NEEDS_HUMAN` → either the proposal reviewer rejected it 3 times, or (if `.inchstone/reviews/<task-id>.md` has `Stage: NEEDS_HUMAN`) a build review stage failed 3 rounds. Continue only if the user explicitly named this proposal in `$ARGUMENTS` (that is their decision, probably after editing the proposal or fixing the code). For a build review, switch to the branch, skip the build, and restart the stage that stopped with a full round 1 (round counters for that stage restart); stages that already passed are not repeated unless the human changed code they cited. Otherwise explain and stop.
   - `DONE` with `Pushed: no — ...` → push retry only: switch to the task's branch (working tree must be clean), run Step 6 item 3, update the `Pushed:` and task Notes, log the result, then continue with Step 8. Do not rebuild or re-review.
   - `DONE` and already pushed → say it is already built and pushed, and stop. Any other status → explain and stop.
5. Record approval in the proposal: `Human review: APPROVED by <DEV> @ <timestamp>`. Log `HUMAN_APPROVED`.
6. Re-read the proposal file in full (the human may have edited it). Its content is the spec for this build.

## Step 2 — Pre-build safety checks

1. Require a git repository (`git rev-parse --is-inside-work-tree`). If there is none, tell the user to `git init` and make an initial commit, log `RUN_ABORTED`, and stop.
2. Working tree: `git status --porcelain`, ignoring `.inchstone/`. If there are other uncommitted changes and this is not a resume, stop and ask the user to commit or stash them. Log `RUN_ABORTED` with the reason.
3. Quick conflict re-check: `git fetch --all --prune --quiet` (best-effort), then `git branch -a --list "*task-<task-id-lowercase>-*"`. If a branch for this task exists with a different developer prefix, stop with a conflict report (log `TASK_CONFLICT`).
4. Dependencies: every task in `Depends on` must still be `[x]`. If not, stop and report (log `RUN_BLOCKED`).

Log `PREBUILD_OK`.

## Step 3 — Create or switch to a conflict-free branch

1. Branch name: `feat/<DEV>-task-<task-id-lowercase>-<short-slug>`, where `short-slug` is the task title lowercased, non-alphanumerics turned into `-`, at most 4 words and 30 characters, no leading/trailing `-`. Example: `feat/ab-task-m1-t03-login-form-ui`.
2. Base: the proposal's `Base branch`. If it is the repository's default branch and `origin/<base>` exists, branch from `origin/<base>`; otherwise from the local base. If it is a stacked dependency branch, branch from that branch.
3. If the branch already exists locally and belongs to this task and developer, switch to it (`git switch <branch>`). If the name is taken by something else, append `-2`, `-3`, ... until it is free. Otherwise `git switch -c <branch> <base-ref>`.
4. Record `Branch: <branch>` in the task and the proposal; set proposal Status `IN_BUILD`, task State `IN_PROGRESS`. Record the base commit (`git merge-base HEAD <base-ref>`) for review. Log `BRANCH_READY` with branch and base.

## Step 4 — Build ONLY this task

Log `BUILD_START`. Work **test-first**, reading only the proposal, its check report, `stack.md` and the files the plan names (the proposal quotes the PRD lines it needs; do not read the whole PRD or plan):

1. **Tests first**: write the tests in the proposal's Test Plan table, one per acceptance criterion, including the error and edge cases. Run them and confirm they fail for the right reason (not a syntax or import error). Log `TESTS_WRITTEN` with the count. (Scaffolding and pure config tasks with no runnable code yet: write the tests as soon as the runner exists, in the same task.)
2. **Implement** until those tests pass, then the rest of the plan. Do not change a test's expectation to make it pass; if a test is wrong against the requirements, fix the test and say so in the change summary.

Implement the proposal exactly:

- Only the files and changes in the Implementation Plan. Nothing from other tasks, no unrelated refactors or formatting churn.
- Apply every gap fix the proposal lists.
- Reuse the existing code the proposal names.
- Use only the technologies in `.inchstone/stack.md` (same frameworks, libraries, major versions and conventions). Install only the new dependencies the proposal lists, with the project's package manager from `stack.md`; never add, swap or major-upgrade anything else. If you find you need something more, stop that part, log `BUILD_STACK_GAP`, and report it instead of adding it.
- For a new project's scaffolding task, generate the project with the approved stack's official tooling where one exists (for example the framework's create command, non-interactively, into the current folder), then trim the generated sample code.
- Follow the current codebase's UI styles: the styling approach, tokens, primitives and patterns in the proposal's UI Style Alignment section, with the PRD UI overrides applied (codebase wins). No hard-coded colours or spacing where tokens exist.
- Keep the change micro-sized: if it is heading well past the proposal's files or about 150 changed lines (tests excluded), stop, log `BUILD_TOO_BIG`, and tell the developer how to split the task instead of growing it.

Log `BUILD_STEP` after each Implementation Plan step (message: step number and files touched). If the proposal turns out to be wrong or impossible in some respect, make the smallest sensible deviation, log `BUILD_DEVIATION`, and note it for the reviewers.

Then run the project's available checks for the changed area (tests, lint, typecheck; detect them from `package.json` scripts, `Makefile`, `pyproject.toml`, etc.). Fix failures your change caused. Log `BUILD_CHECKS` with commands and results, then `BUILD_END`.

Write a **change summary**: files changed with one line each, deviations from the proposal and why, checks run and results.

## Step 5 — Build review: requirements → code → tests (fixer loop, re-check only the fix)

Three stages run **in this order**; a stage starts only when the previous one passed. Each stage allows at most 3 rounds. Round 1 of the requirement check and of the code review looks at the whole change; every later round looks **only at the code the fixer changed** (the diff since a checkpoint) plus the comments it fixed.

### 5.0 Review record and checkpoints

- Keep the review record in `.inchstone/reviews/<task-id>.md` (create `.inchstone/reviews/` if needed; on a resume, keep the existing file). Format (the board reads it; keep the headings and table headers exactly):

  ```markdown
  # Build Review — <task-id>

  - Proposal: PROP-<task-id>
  - Branch: <branch>
  - Stage: REQUIREMENTS | CODE | TESTS | APPROVED | NEEDS_HUMAN
  - Updated: <UTC timestamp from shell>

  ## Requirements
  | Req | Requirement | Result | Evidence |
  |---|---|---|---|

  ## Comments
  | ID | Stage | Where | Ref | Severity | Comment | Status | Resolution |
  |---|---|---|---|---|---|---|---|

  ## Rounds
  | Stage | Round | Mode | Scope | Result | Checkpoint | Timestamp |
  |---|---|---|---|---|---|---|

  ## Test Runs
  | Round | Command | Exit | Result |
  |---|---|---|---|
  ```

  - `## Requirements` always holds the requirement checker's latest table.
  - Every comment any stage returns is added to `## Comments` with Status `OPEN` (suggestions and `unrelated` test failures are added with Status `INFO`; they never block). After a fixer round, set the fixed ones to `FIXED` with the fixer's `Changed` lines as Resolution; after the next review, set them to `VERIFIED` or back to `OPEN`; `NOT_FIXED` when the fixer could not fix them.
  - One `## Rounds` row per review or test round.
- **Checkpoint** before every fixer run, so the next round can review only the fix (this stages the change but does not commit it):
  ```bash
  git add -A -- . ":(exclude).inchstone"
  CP=$(git stash create); [ -z "$CP" ] && CP=$(git rev-parse HEAD)
  git update-ref "refs/inchstone/<task-id>/<stage>-<round>" "$CP"
  ```
  `git stash create` only records a commit object of the current tree; it does not change the working tree or the stash list. The ref keeps it until Step 6 removes it.
- **Fixer run** (used by every stage): call `inchstone:fixer` with the task, proposal, `stack.md`, the stage, the open blocking comments of that stage (ID, where, ref, comment, suggested fix), the branch and the checkpoint. Log `FIXER_INVOKED`. Record its report in `## Comments`. If any comment comes back `NOT_FIXED`, go to **5.4 Needs a human** (it needs a decision outside the task's scope).
- Append one summary row per round to the proposal's `## Build Review History` table as well (stage, round, result, timestamp, short feedback).

Set `Stage: REQUIREMENTS` and log `BUILD_REVIEW_START`.

### 5.1 Stage 1 — Requirement check (`inchstone:requirement-checker`)

The requirement checker compares the code **only with the requirements** (the proposal's acceptance criteria `AC…`, promised gap fixes `GAP…`, the task's acceptance line, and the PRD behaviour `PRD…` for this task). Every comment it writes refers to one of those requirements.

For round `N` = 1, 2, 3:

1. Call it with: the task ID/title/entry, the proposal path (it quotes the PRD requirements; pass `.inchstone/prd.md` only if the proposal has no `Requirements (quoted)` section), the branch, the base ref, `N`, and the mode:
   - `N = 1`: `full`.
   - `N > 1`: `delta`, with the checkpoint, the open `R…` comments, the fixer's report and its previous requirement table.
   Log `REQ_CHECK_N`.
2. Record its requirement table and comments; add a Rounds row (Scope: `all requirements` for full, or the requirement IDs re-checked for delta). Log `REQ_CHECK_RESULT` with MET/PARTIAL/MISSED counts.
3. `REQUIREMENT CHECK: PASS` → go to 5.2.
4. `FAIL` and `N < 3` → checkpoint, then a fixer run with the open `R…` comments. Log `REQ_FIXED`. Next round.
5. `FAIL` and `N = 3` → 5.4 (stage `requirements`).

### 5.2 Stage 2 — Code review (`inchstone:code-reviewer`)

Set `Stage: CODE`. For round `N` = 1, 2, 3:

1. Call it with: the task ID/title/entry, proposal path, check report path, `.inchstone/stack.md`, your change summary (updated with the fixer's reports), the branch, the base ref, `N`, and the mode:
   - `N = 1`: `full` — the whole change.
   - `N > 1`: `delta` — the checkpoint, the open `C…` comments and the fixer's report. It reviews **only the fixed code**, not the whole change again.
   Log `CODE_REVIEW_N`.
2. Record its comments and a Rounds row. Log `CODE_REVIEW_RESULT`.
3. `CODE REVIEW: PASS` → go to 5.3.
4. `FAIL` and `N < 3` → checkpoint, then a fixer run with the open blocking `C…` comments. Log `CODE_FIXED`. If the fixer touched a file or line that the requirement table cites as evidence, also run the requirement checker once in `delta` mode for those requirements before the next code round (it must pass; if not, treat it as a requirement round of 5.1 with the same 3-round limit). Next round.
5. `FAIL` and `N = 3` → 5.4 (stage `code`).

### 5.3 Stage 3 — Test run (`inchstone:test-runner`)

Set `Stage: TESTS`. For round `N` = 1, 2, 3:

1. Call it with: the task ID/title, proposal path, `.inchstone/stack.md`, the branch, the base ref, `N`, and for `N > 1` the earlier `T…` comments and the fixer's report. It runs the full suite plus lint, typecheck and build where available. Log `TEST_RUN_N`.
2. Record every command in `## Test Runs`, its comments, and a Rounds row. Log `TEST_RUN_RESULT` with pass/fail counts.
3. `TEST RUN: PASS` → set `Stage: APPROVED`, log `BUILD_APPROVED`, go to Step 6. Mention any `unrelated` failures in the final summary.
4. `FAIL` and `N < 3` → checkpoint, then a fixer run with the blocking `T…` comments. Log `TEST_FIXED`. Then run the code reviewer once in `delta` mode on that fix (only the fixed code); if it raises blocking comments, run the fixer on them and the delta code review again (at most 2 such delta reviews per test round, then 5.4). Next test round.
5. `FAIL` and `N = 3` → 5.4 (stage `tests`).

### 5.4 Needs a human

Set `Stage: NEEDS_HUMAN`, proposal Status `NEEDS_HUMAN` and task State `NEEDS_HUMAN` with Notes `<Requirement check|Code review|Test run> failed 3 rounds` (or `Fix needs a decision: <comment IDs>`). Leave the changes uncommitted on the branch and do not push. Log `BUILD_NEEDS_HUMAN` and `PAUSED_FOR_HUMAN`. Stop and show the open comments (ID, where, ref, comment), the branch, `.inchstone/reviews/<task-id>.md`, and the options: fix it themselves and re-run `/inchstone:run PROP-<task-id>` (the stage that stopped restarts with a full round 1), or tell you how to proceed. Do not continue to Step 6.

## Step 6 — Commit, push and record completion

1. Stage only this task's changes, excluding Inchstone state: `git add -A -- . ":(exclude).inchstone"`. Check `git diff --cached --name-only` against the change summary; unstage anything unexpected.
2. Commit:
   ```
   feat(<task-id>): <task title>

   Proposal: PROP-<task-id>
   Module: <module-id> — <module name>
   Requirements-checked-by: inchstone:requirement-checker (round <N>/3)
   Code-reviewed-by: inchstone:code-reviewer (round <N>/3)
   Tests-run-by: inchstone:test-runner (round <N>/3): <passed>/<total> tests
   Review-comments: <total> (<fixed> fixed)
   ```
   If a commit hook fails, fix the cause and commit again; never bypass hooks. Log `COMMITTED` with the short hash. Then remove the review checkpoints (they are local only and never pushed):
   ```bash
   git for-each-ref --format='%(refname)' "refs/inchstone/<task-id>/" | while read -r r; do git update-ref -d "$r"; done
   ```
3. Push the approved feature branch to the remote repository:
   - Safety checks first: the current branch is the task's feature branch (`git rev-parse --abbrev-ref HEAD`) and is **not** the base branch; the last commit is the one just made. If either fails, do not push; log `PUSH_BLOCKED` and report.
   - Remote: use the branch's upstream remote if it has one, otherwise `origin`. If there is no remote (`git remote` is empty), log `PUSH_SKIPPED` with `no remote configured`, tell the user how to add one (`git remote add origin <url>` then `/inchstone:run PROP-<task-id>` to retry the push), and continue with item 4.
   - Push: `git push -u <remote> <branch>`. Never use `--force` or `--force-with-lease`, and never push any other branch.
   - If the push is rejected (for example, the remote branch has commits you do not have, or authentication fails), do not force and do not rewrite history. Log `PUSH_FAILED` with the error, keep the commit locally, report the error and the exact command to retry, and continue with item 4.
   - On success, log `PUSHED` with `<remote>/<branch>` and the short hash. If the remote prints a link to open a pull request, keep it for the summary.
4. In `tasks.md`: set the task to `[x]`, State `DONE`, Notes `Done in <short-hash> on <branch> (pushed to <remote>)` or `(not pushed: <reason>)`. Update the module's done count. In the proposal, set Status `DONE` and add `Pushed: <remote>/<branch> @ <timestamp>` or `Pushed: no — <reason>`. Log `TASK_DONE`.
5. If every task in the module is `[x]`: set the module `Status: [COMPLETED]` and its Module Index row to `[COMPLETED]`. Log `MODULE_COMPLETED`. If every module is `[COMPLETED]`, log `PLAN_COMPLETED`.

## Step 7 — Prepare ONLY the next single task's proposal

Stay on the current branch; do not create the next branch now.

1. **Select**: a task is ready when it is `[ ]`, State `TODO`, every task in `Depends on` is `[x]`, every module its module depends on is `[COMPLETED]`, it is not claimed by another developer, and its `Assignee` is `DEV` or empty. Pick ready `URGENT` tasks first, then tasks assigned to `DEV`, then unassigned ones, each in file order. If this developer already has another task in State `PROPOSED` or `NEEDS_HUMAN`, do not prepare a new one; point to it instead. No ready task → report why (or that the plan is complete) and go to Step 8. Log `NEXT_TASK_SELECTED`.
2. **Claim** with `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" claim <task-id> --dev "$DEV"` (atomic; it sets the claim, assignee and module status and logs `TASK_CLAIMED`). If it refuses, go back to 1 and pick the next task.
3. **Pre-check + check review**: call `inchstone:checker` (task ID, `DEV`, state paths). Log `CHECK_RESULT`. If the verdict is `PROCEED` with done status `NOT_DONE` and no conflict warnings, skip the check review (log `CHECK_REVIEW_SKIPPED`) and go to 4. Otherwise `inchstone:check-reviewer`, attempts `N` = 1..3, recording each in the report's `## Check Review History` (log `CHECK_REVIEW_N`; `REJECTED` with `N < 3` → checker revises with the feedback, log `CHECK_REVISED`; `REJECTED` with `N = 3` → task State `NEEDS_HUMAN`, Notes `Check review rejected 3 times`, log `CHECK_NEEDS_HUMAN`, go to Step 8). Act only on the approved verdict: `SKIP_DONE` → mark `[x]` with the reason, complete the module if needed, back to 1. `BLOCKED` → State `BLOCKED`, clear claim, back to 1. `CONFLICT` → clear claim, note it, back to 1. At most 5 returns to 1, then log `AUTO_SKIP_LIMIT` and go to Step 8. `PROCEED` → continue.
4. **Propose**: call `inchstone:proposer`; set the task's `Proposal: PROP-<task-id>`. Log `PROPOSAL_CREATED`.
5. **Proposal review**, attempts `N` = 1..3 with `inchstone:proposal-reviewer`, recording each in Review History and `Agent review attempts: N/3` (log `PROPOSAL_REVIEW_N`): `APPROVED` → Status `AGENT_APPROVED`, task State `PROPOSED`, log `PROPOSAL_APPROVED`; `REJECTED` with `N < 3` → proposer revises with the feedback (log `PROPOSAL_REJECTED`, `PROPOSAL_REVISED`); `REJECTED` with `N = 3` → Status and task State `NEEDS_HUMAN`, log `PROPOSAL_NEEDS_HUMAN`.

## Step 8 — Pause for human proposal review

Log `PAUSED_FOR_HUMAN`, then stop and show:

- **Built**: task, branch, commit hash, files changed, checks run.
- **Review**: for each stage (requirement check, code review, test run) the rounds used and result; the requirement table (MET count); review comments raised, fixed and verified (`.inchstone/reviews/<task-id>.md`); test commands and counts; any `unrelated` test failures and non-blocking suggestions.
- **Pushed**: `<remote>/<branch>` and the pull request link if the remote gave one; or why it was not pushed and the command to retry. Merging into the base branch stays the team's decision. If the branch was stacked on a dependency branch, say so.
- **Progress**: the module's done count and whether it is now `[COMPLETED]`; overall progress. The board, `.inchstone/board.html` (`/inchstone:board` opens it), shows the full picture with dependency links and blockers.
- **Next proposal**: path, ID, task, pre-check summary and check review result, proposal review result, PRD UI overrides; or the reason no next proposal was prepared.
- Next action:
  > Review `.inchstone/proposals/PROP-<next-task-id>.md`, then run `/inchstone:run PROP-<next-task-id>` to build it, or `/inchstone:revise PROP-<next-task-id> <feedback>` to request changes.
