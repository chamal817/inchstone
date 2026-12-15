---
name: workflow
description: How to work in an Inchstone project. Use when the user wants to build an application or feature from a PRD, spec or requirements document; when the project has a `.inchstone/tasks.md` or `.inchstone/stack.md`; or when the user says things like "approve the proposal", "build it", "next task", "this is urgent", "change the proposal" or "push it". Routes each request to the right Inchstone command or skill and keeps the human gates in place.
---

# Inchstone workflow

Inchstone delivers a PRD one small task at a time:

**PRD → stack ⟲ stack review → architecture ⟲ architecture review → plan ⟲ plan review → pre-check ⟲ check review → proposal ⟲ proposal review → human proposal review → build → requirement check ⟲ fix → code review ⟲ fix → test run ⟲ fix → commit → push → next proposal.**

Every step has its own dedicated reviewer subagent (⟲ = review loop: the reviewer approves or rejects with feedback, the producer fixes it, at most 3 attempts, then a human decides):

| Step | Producer | Reviewer |
|---|---|---|
| Stack | `stack-advisor` | `stack-reviewer` |
| Prototype (optional) | `prototyper` | `prototype-reviewer` |
| Architecture | `architect` | `architecture-reviewer` |
| Plan | `planner` | `plan-reviewer` |
| Pre-proposal check | `checker` | `check-reviewer` |
| Proposal | `proposer` | `proposal-reviewer` |
| Build | main agent in `/inchstone:run`; review comments fixed by `fixer` | 1. `requirement-checker` (code vs requirements only) → 2. `code-reviewer` → 3. `test-runner`; after round 1, each re-check looks only at the fixed code |

Human gates: giving the PRD, approving the stack for a new project (or a missing layer), and reviewing each proposal. Everything else is automatic and logged to `.inchstone/activity.log`.

## Route the request

| The user… | Do this |
|---|---|
| gives a PRD, spec or feature document, or asks to "build this app" from requirements | `/inchstone:start <path or text>` |
| answers the stack question ("go with the recommended", "use option B", "use Vue and Laravel") | `/inchstone:start approve`, `/inchstone:start approve B`, or `/inchstone:start stack: <technologies>` |
| wants a demo before building ("prototype", "mockup", "clickable demo", "show the client first", "what will it look like") | `/inchstone:prototype [PRD path or text]` |
| passes on what the client said about the prototype, or that the client approved it | `/inchstone:prototype feedback: <text>` or `/inchstone:prototype approve [note]` |
| asks for the system design only ("draft the architecture", "design the system", "redo the architecture") | `/inchstone:architect [PRD path or text]` |
| approves a proposal ("looks good", "approve PROP-M1-T03", "build it", "go") | `/inchstone:run PROP-<task-id>` — running is the approval |
| wants changes to a proposal, rejects it, or wants to skip a task | `/inchstone:revise PROP-<task-id> <feedback>` (or `... drop <reason>`) |
| says a module or task is urgent | `/inchstone:urgent <module or task> [reason]` |
| talks about the team ("add a member", "add Sam as frontend", "split the tasks", "assign tasks", "rebalance", "give M2-T01 to Sam", "share with the team", "join the team", "sync") | `/inchstone:team <add \| remove \| assign \| rebalance \| give \| take \| release \| share \| join \| sync \| list> ...` |
| asks "status", "what's next", "what's waiting", "what happened" | `/inchstone:status [id]` |
| wants to see it visually or work from a web page ("show the board", "dependency graph", "what is blocking what", "architecture", "git history", "show the commits", "open the dashboard", "upload the PRD in the browser", "run the app", "start the project", "show me the new feature", "preview") | `/inchstone:board` |
| asks to retry a failed push | `/inchstone:run PROP-<task-id>` (it retries only the push) |
| asks to continue | `/inchstone:status` to find the next action, then run it |

If it is unclear which proposal the user means, check `/inchstone:status` first; never guess between several pending proposals.

## Rules while Inchstone is active

- Do not write or change application code outside `/inchstone:run`. Code changes go through a proposal the developer approved.
- Do not build a proposal the developer has not approved; approval is only ever the developer running or asking to run it.
- Build one task per run. Never bundle several tasks into one branch.
- Follow `.inchstone/stack.md` for technologies and the codebase's existing UI styles. Changing them needs the developer's explicit confirmation, recorded in the proposal.
- Push only the task's feature branch, only after the requirement check, the code review and the test run all pass. Never push the base branch, force-push or merge.
- Never skip a review step or treat a rejected step as approved. Do not hand-edit `tasks.md`, check reports or proposals to skip steps (for example, ticking a task `[x]` without a build review). Use the commands; they keep the state and log consistent.
- If the user asks for something outside the plan (a quick fix, a new feature), suggest adding it as a task by re-running `/inchstone:start` with the extra requirement (extend the plan), or handle it outside Inchstone only if the user explicitly says so.

## State files (in the project)

| File | Purpose |
|---|---|
| `.inchstone/prd.md` | PRD snapshot |
| `.inchstone/stack.md` | Technologies to use (detected or approved), with the stack review result |
| `.inchstone/tasks.md` | Modules, tasks, dependencies, states, claims, plan review result |
| `.inchstone/checks/CHECK-<task-id>.md` | Pre-proposal check report with its check review history |
| `.inchstone/proposals/PROP-<task-id>.md` | Proposal with proposal review, human review and build review (feature + code) histories, and push result |
| `.inchstone/activity.log` | Timestamped log of every step |
| `.inchstone/architecture.md` | System architecture (components, data, integrations) |
| `.inchstone/prototype/` | Clickable client prototype (`index.html`) and its screens, status and client feedback (`prototype.md`) |
| `.inchstone/board.html` | Static board snapshot, regenerated automatically (`/inchstone:board` opens the live board) |
