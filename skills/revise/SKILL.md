---
name: revise
description: Human proposal review with changes requested. Use when the developer reviews an Inchstone proposal (PROP-<task-id>) and wants changes before it is built — for example "change PROP-M1-T03 to use a modal", "reject this proposal, it should also handle X", or "drop this task for now". Records the human feedback, revises the proposal with the proposer, re-runs the agent proposal review (max 3 attempts), and pauses again for human review. Never builds code.
argument-hint: PROP-<task-id> <feedback> | PROP-<task-id> drop [reason]
---

# Inchstone — revise a proposal (human feedback)

The developer reviewed a proposal and asked for changes, or wants to drop it. Input: `$ARGUMENTS` (or the developer's message if invoked automatically).

Approving a proposal is done by running `/inchstone:run PROP-<task-id>`, not by this skill.

## Conventions

- State folder `.inchstone/` with `prd.md`, `stack.md`, `tasks.md`, `activity.log`, `checks/`, `proposals/`.
- Subagents (Agent tool), each with its own reviewer: `inchstone:checker` → `inchstone:check-reviewer`; `inchstone:proposer` → `inchstone:proposal-reviewer`. At most 3 attempts per review; the last line is `STATUS: APPROVED` or `STATUS: REJECTED - ...`.
- Log every step (timestamps from the shell, UTC):
  ```bash
  printf '%s | %-17s | %-18s | %-10s | %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "revise" "<EVENT>" "<ref or ->" "<message>" >> .inchstone/activity.log
  ```
- Developer short ID:
  ```bash
  DEV=$(node "${CLAUDE_PLUGIN_ROOT}/scripts/team.mjs" whoami)
  ```
  It prints the member ID from `.inchstone/team.md` (matched by `git config user.name`), or `INCHSTONE_DEV`, or the initials of the git user name when there is no team. If it exits non-zero, show its message (the developer is not a member of this team yet) and stop.
- **Team sync** (no-op when the project has no team sync): before reading any state, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" pull`; if it prints `"ok": false`, show its `reason` and stop. Claim tasks only with `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" claim <task-id> --dev "$DEV"` (atomic across the team; never write `Claimed by` by hand). Before you stop or pause, publish your state changes with `node "${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs" push -m "<command>: <task-id> <what changed>"` and mention it if it fails.

## Steps

1. **Resolve the proposal.** Normalise the ID (`prop-m1-t03` or `M1-T03` → `PROP-M1-T03`). If no ID is given, use this developer's single proposal in Status `AGENT_APPROVED` or `NEEDS_HUMAN`; if there are several, list them and ask. If no feedback text is given, ask what should change and stop. Log `REVISE_START`.
2. **Check it can be revised.** Allowed Status: `AGENT_APPROVED`, `NEEDS_HUMAN`, `DRAFT`. If `IN_BUILD`, say the build has started and the change should go through `/inchstone:run` review feedback or a new task; if `DONE`, suggest adding a follow-up task; stop in both cases.
3. **Drop instead of revise** (feedback is `drop` / "skip this task"): set the proposal Status `WITHDRAWN` with `Human review: WITHDRAWN by <DEV> @ <timestamp> — <reason>`; in `tasks.md` set the task State `TODO`, clear `Claimed by` and `Proposal`, and add Notes `Proposal withdrawn: <reason>`. Log `PROPOSAL_WITHDRAWN`. Tell the developer they can run `/inchstone:start` to prepare the next task. Stop.
4. **Record the human feedback.** In the proposal: set `Human review: CHANGES_REQUESTED by <DEV> @ <timestamp>`, and append a row to a `## Human Review History` table (round, timestamp, developer, feedback verbatim). Log `HUMAN_CHANGES_REQUESTED` with a one-line summary.
5. **Overrides need explicit confirmation.** If the feedback conflicts with `stack.md` (a different library or framework) or with the codebase's UI style, point out the conflict and ask the developer to confirm. If confirmed, the proposal must record it under a `### Human overrides` list in section 6 (what, why, confirmed by, timestamp); if not, keep the stack/UI rule and revise the rest. Log `HUMAN_OVERRIDE_CONFIRMED` or `HUMAN_OVERRIDE_DECLINED`.
6. **Re-check when needed.** If the feedback changes the task's scope, files, dependencies or acceptance criteria, or the check report is more than a day old, run `inchstone:checker` again for the task (log `CHECK_RESULT`), then the check review loop with `inchstone:check-reviewer` (max 3; record in the report's `## Check Review History`; after 3 rejections set the task `NEEDS_HUMAN` and stop with the feedback). If the approved verdict is no longer `PROCEED`, report it and stop.
7. **Revise.** Call `inchstone:proposer` with the task ID, check report, state paths, `DEV`, and the human feedback marked as **human feedback — highest priority after confirmed overrides**. It edits the same proposal file. Set Status `DRAFT` and reset `Agent review attempts: 0/3`. Log `PROPOSAL_REVISED`.
8. **Proposal review**, attempts `N` = 1..3 with `inchstone:proposal-reviewer` (pass the human feedback so it checks every point was applied). Record each attempt in Review History and `Agent review attempts: N/3`; log `PROPOSAL_REVIEW_N`.
   - `APPROVED` → Status `AGENT_APPROVED`, `Human review: PENDING`, task State `PROPOSED`. Log `PROPOSAL_APPROVED`.
   - `REJECTED`, `N < 3` → proposer revises with the reviewer feedback; repeat.
   - `REJECTED`, `N = 3` → Status and task State `NEEDS_HUMAN`. Log `PROPOSAL_NEEDS_HUMAN`.
9. **Pause for human proposal review.** Log `PAUSED_FOR_HUMAN`. Show how each feedback point was applied (point → section changed), any confirmed overrides, and the check review (if re-run) and proposal review results. Next action:
   > Review `.inchstone/proposals/PROP-<task-id>.md` again. Run `/inchstone:run PROP-<task-id>` to build it, or `/inchstone:revise PROP-<task-id> <more feedback>` for another round.
