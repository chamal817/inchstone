---
description: Draft or update the system architecture from the PRD — components by layer, calls between them, data entities, integrations and key flows — reviewed by the architecture reviewer, written to .inchstone/architecture.md and drawn on the Inchstone board. Does not plan tasks or build anything.
argument-hint: [<path-to-PRD | pasted PRD text>]   (omit to use .inchstone/prd.md)
---

# /inchstone:architect

Input: `$ARGUMENTS`

This command may run without a person watching (for example from the Inchstone board). If a step needs an answer that is not available, log the matching `WAITING_FOR_...` event, say what is needed, and stop.

## Conventions

- State folder `.inchstone/`. Subagents (Agent tool): `inchstone:stack-advisor`, `inchstone:architect`, `inchstone:architecture-reviewer`.
- Log every step:
  ```bash
  printf '%s | %-17s | %-18s | %-10s | %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "architect-cmd" "<EVENT>" "-" "<message>" >> .inchstone/activity.log
  ```

## Steps

1. `mkdir -p .inchstone`. Log `ARCHITECT_START`.
2. **PRD.** If `$ARGUMENTS` is a file path or text, capture it into `.inchstone/prd.md` exactly as `/inchstone:start` Step 2 does (Markdown/text copied; PDF read and written as Markdown; Word via the converted `.md` next to it). If `prd.md` already exists and differs, append the new PRD under `## Addendum — <source>, <timestamp>` instead of overwriting. With no argument, require `.inchstone/prd.md`; if it is missing, say so and stop. Log `PRD_CAPTURED`.
3. **Stack basis.** If `stack.md` is missing, call `inchstone:stack-advisor` in mode `ASSESS` (it detects the existing stack, or recommends options for a new project without deciding). Do not ask the developer to choose here — the architecture uses Option A provisionally and is updated when they approve a stack in `/inchstone:start`. Log `STACK_ASSESSED`.
4. **Architecture.** Call `inchstone:architect` (PRD, stack, project root, the existing `architecture.md` to update if any). Then the review loop with `inchstone:architecture-reviewer`, attempts `N` = 1..3: read the last line (`STATUS: APPROVED` or `STATUS: REJECTED - ...`; re-ask once if malformed); log `ARCH_REVIEW_N`; on rejection with `N < 3` the architect revises with the feedback (log `ARCHITECTURE_REVISED`). Record the result in the header line `- Architecture review: APPROVED (N/3)` or `NEEDS_HUMAN — <latest feedback>`.
5. Log `ARCHITECT_END`, then show: the components (one line each, by layer), data entities, integrations, key flows, decisions and risks, the stack basis, and the review result. Next action:
   > See it on the board (`/inchstone:board` → Architecture), give feedback by editing `.inchstone/architecture.md` or the PRD and running `/inchstone:architect` again, or plan the work with `/inchstone:start`.

Do not plan tasks, write proposals or change code here.
