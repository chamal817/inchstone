---
description: Build a clickable HTML prototype from the PRD to demo to a client before planning or building, reviewed by the prototype reviewer and shown on the Inchstone board. Also applies client feedback and records client approval. Does not plan tasks or change application code.
argument-hint: [<path-to-PRD | pasted PRD text> | feedback: <client feedback> | approve [note]]   (omit to use .inchstone/prd.md)
---

# /inchstone:prototype

Input: `$ARGUMENTS`

This command may run without a person watching (for example from the Inchstone board). If a step needs an answer that is not available, log the matching `WAITING_FOR_...` event, say what is needed, and stop.

## Conventions

- State folder `.inchstone/`; prototype files in `.inchstone/prototype/` (`index.html`, `prototype.md`). Subagents (Agent tool): `inchstone:prototyper`, `inchstone:prototype-reviewer`.
- Log every step:
  ```bash
  printf '%s | %-17s | %-18s | %-10s | %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "prototype-cmd" "<EVENT>" "-" "<message>" >> .inchstone/activity.log
  ```

## Modes

- **`approve [note]`**: the client approved the prototype. Require `.inchstone/prototype/prototype.md`; set its header line `- Status: APPROVED`, add a Feedback row `| <date> | client via <dev> | Approved<: note> | APPROVED |`, log `PROTOTYPE_APPROVED`, and stop. Nothing else runs. Say that `/inchstone:start` will now use the prototype as the agreed UI.
- **`feedback: <text>`**: client feedback for the existing prototype. Require `index.html`; run Steps 1, 3 and 4 with the feedback passed to the prototyper.
- **A PRD path or text, or nothing**: build (or rebuild) the prototype, Steps 1 to 4.

## Steps

1. `mkdir -p .inchstone/prototype`. Log `PROTOTYPE_CMD_START`.
2. **PRD.** If `$ARGUMENTS` is a file path or text, capture it into `.inchstone/prd.md` exactly as `/inchstone:start` Step 2 does (Markdown/text copied; PDF read and written as Markdown; Word via the converted `.md` next to it). If `prd.md` already exists and differs, append the new PRD under `## Addendum — <source>, <timestamp>` instead of overwriting. With no argument, require `.inchstone/prd.md`; if it is missing, say so and stop. Log `PRD_CAPTURED`.
3. **Prototype.** Call `inchstone:prototyper` with the PRD, `stack.md` and `architecture.md` if they exist (never create them here), the project root, the existing prototype to update if any, and the client feedback if given. Then the review loop with `inchstone:prototype-reviewer`, attempts `N` = 1..3: read the last line (`STATUS: APPROVED` or `STATUS: REJECTED - ...`; re-ask once if malformed); log `PROTO_REVIEW_N`; on rejection with `N < 3` the prototyper revises with the feedback (log `PROTOTYPE_REVISED`). Record the result in the header line `- Prototype review: APPROVED (N/3)` or `NEEDS_HUMAN — <latest feedback>`.
4. Log `PROTOTYPE_CMD_END`, then show: the screens (one line each), the demo flows, the assumptions, what is not shown, and the review result. Next action:
   > Open it on the board (`/inchstone:board` → Prototype) or open `.inchstone/prototype/index.html` in a browser. It is one file you can send to the client. Then either apply their changes with `/inchstone:prototype feedback: <what they said>`, record their approval with `/inchstone:prototype approve`, or plan the work with `/inchstone:start`.

Do not plan tasks, write proposals, create `stack.md` or `architecture.md`, or change application code here. The prototype never blocks planning: `/inchstone:start` works with or without it.
