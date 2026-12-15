<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo.svg" alt="Inchstone" width="300">
  </picture>
</p>

<p align="center"><b>Tiny steps. Zero bugs. Shipped fast.</b></p>

# Inchstone

A Claude Code plugin that takes a product requirements document (PRD) to working code one small task at a time. Claude plans, checks, proposes, reviews, builds and logs. People do three things: provide the PRD, approve the technology stack (only for a new project or a missing layer), and review each proposal before it is built.

Every step that produces something has its own dedicated **reviewer subagent**. The reviewer approves it or rejects it with specific feedback; the producer fixes the feedback and the reviewer looks again (⟲), at most 3 times, after which a human decides.

```
PRD ──► (optional) prototyper ⟲ prototype-reviewer ──► prototype/index.html ──► ⏸ demo to the client
           client feedback ⟲ rebuild · client approves → the agreed UI for planning
 │
PRD ──► stack-advisor ⟲ stack-reviewer ──► stack.md
           existing code → same technologies (no question)
           new project   → recommend A/B/C ──► ⏸ developer approves or picks own
                │
                ▼
        architect ⟲ architecture-reviewer ──► architecture.md (components, data, integrations, key flows)
                │   (new project: drafted on option A while you choose, updated after)
                ▼
        planner ⟲ plan-reviewer ──► tasks.md (Common + feature modules, small tasks, dependencies)
                │
                ▼   for ONE task at a time
        checker ⟲ check-reviewer ──► CHECK-<id>.md (done? dependencies, gaps, reuse, UI style, conflicts)
                │
                ▼
        proposer ⟲ proposal-reviewer ──► PROP-<id>.md ──► ⏸ human reviews proposal
                                                              │
                                              /inchstone:run PROP-<id>
                                                              ▼
        branch ──► build
                     │
                     ▼
        1. requirement-checker  (code vs requirements ONLY: AC1.., GAP1.., PRD1..)
                     │ comments R… ──► fixer ──► re-check ONLY the fix ⟲ (≤3 rounds)
                     ▼ all requirements MET
        2. code-reviewer        (correctness, security, scope, stack, UI style, tests present)
                     │ comments C… ──► fixer ──► re-review ONLY the fix ⟲ (≤3 rounds)
                     ▼ no blocking comments
        3. test-runner          (full test suite, lint, typecheck, build)
                     │ failures T… ──► fixer ──► review the fix, re-run tests ⟲ (≤3 rounds)
                     ▼ all pass          (any stage out of rounds ──► ⏸ human)
        commit ──► push feature branch ──► [x]
                                        │
                         prepare next task's proposal (check ⟲, proposal ⟲) ──► ⏸ human
```

In short: **Plan ⟲ plan review → Proposal ⟲ proposal review → human approves proposal → Build → requirement check → code review → tests (a fixer agent fixes each comment; only the fixed code is re-checked) → push to the repo.**

## Install

From a local clone:

```bash
claude --plugin-dir /path/to/inchstone
```

Or add it to a plugin marketplace you use and install it with `/plugin install inchstone@<marketplace>`.

Requirements: Claude Code with plugin support, `git`, a POSIX shell for the logging and git snippets (on Windows, Git Bash), and Node.js 18+ for the board.

## Commands

| Command | What it does | Ends with |
|---|---|---|
| `/inchstone:start <PRD path or text>` | Settles the technology stack (stack review), then plans the PRD into `M0 — Common` plus feature modules of small tasks with auto-detected dependencies (plan review), shows the plan module by module, then pre-checks (check review), proposes and reviews (proposal review) **only the next single task**. Run it with no argument to continue an existing plan. | Pause for human proposal review |
| `/inchstone:start approve [B\|C]` or `/inchstone:start stack: <technologies>` | Records the developer's stack decision for a new project when it wasn't answered interactively, then continues planning. | Pause for human proposal review |
| `/inchstone:prototype [PRD path or text]` | Builds a **clickable HTML prototype** from the PRD to demo to a client before anything is planned or built: every main screen, realistic sample data, working navigation, no backend, with the prototype review. `/inchstone:prototype feedback: <text>` applies the client's changes; `/inchstone:prototype approve [note]` records their approval, after which the planner and proposer treat its screens as the agreed UI. Optional: planning never waits for it. See [Prototype for your client](#prototype-for-your-client). | Prototype ready to demo on the board |
| `/inchstone:architect [PRD path or text]` | Drafts (or re-drafts) only the system architecture from the PRD and the existing code, with the architecture review. Uses the settled stack, or option A provisionally. Plans nothing, builds nothing. | Architecture ready to view on the board |
| `/inchstone:urgent <module or task> [reason]` | Fast-tracks an urgent module or task: marks it `URGENT`, checks dependencies (fast-tracking a missing dependency first if needed) and multi-developer conflicts, claims the task, then generates `PROP-<task-id>`, with check review and proposal review. | Pause for human proposal review |
| `/inchstone:team [list \| add \| remove \| share \| join \| assign \| rebalance \| give \| take \| release \| sync]` | Sets up and runs a team of 2–4 developers: adds members, splits the tasks between them, hands tasks over, and shares the plan and progress with everyone through the `inchstone/state` branch. See [Working in a team](#working-in-a-team). | Team updated and synced |
| `/inchstone:board [static]` | Opens the board web app: system overview and architecture, every task with status, dependency links and blockers, and buttons to write or upload a PRD, approve and build, request changes and more. See [Board (web app)](#board-web-app). | Board stays open |
| `/inchstone:run [PROP-<task-id> ...]` | Treats the run as human approval, creates or switches to `feat/<dev>-task-<task-id>-<slug>`, builds only that task in the codebase's existing UI style, runs the requirement checker (code vs requirements only), the code reviewer and the test runner in turn, with the fixer fixing each stage's comments and only the fixed code re-checked, commits and pushes the feature branch to the remote, marks the task `[x]` (and the module `[COMPLETED]` when all its tasks are done), then prepares only the next task's proposal. | Pause for human proposal review |

## Board (web app)

`/inchstone:board` opens the Inchstone board in your browser: a local web app for the whole system and every task, where you can also do the human steps with buttons.

```
/inchstone:board                    live board (local server, buttons work)
/inchstone:board static             read-only snapshot file, .inchstone/board.html
/inchstone:board mode=acceptEdits   permission mode for runs started from the board (default: auto)
```

### What you see

| View | What it shows |
|---|---|
| Overview | Progress ring, PRD title and summary, stack and architecture status; task counts by status (click one to filter); **Needs your attention** (proposals waiting for review with **Approve & build**, **Request changes**, **Drop**, anything that needs a human, the stack or plan waiting for you); the delivery pipeline as a stepper with live counts; a small architecture diagram, module progress and recent activity. With no PRD yet it shows a drop zone to add one. |
| PRD | The loaded PRD rendered as a document with a table of contents, word count, source and the features it lists, and buttons to add/replace it, draft the architecture or plan it. |
| Prototype | The clickable prototype running inside the board, with a **Desktop / Phone** switch and **Jump to a screen**; its status (draft or client approved) and review result; the screens with the PRD features each one shows, the demo flows, assumptions, what the demo does not show, and the client feedback history. **Rebuild**, **Client feedback**, **Mark client-approved**, **Download** (one HTML file to send to the client) and **Open full screen**. |
| Architecture | Status, stack basis and review result; the **system diagram** — components in layer columns (UI, API/services, data, external, infrastructure) with their technology, responsibility and modules, and arrows for the calls between them; click a component to see what it talks to, what calls it, its data and the modules that build it. **Key flows**: pick one to trace its path through the diagram with numbered steps. Also the data model (entity cards), integrations, and decisions & risks. **Re-draft from PRD** runs the architect. |
| Tech stack | The stack with versions, locks and evidence; when it is waiting for approval, the options side by side with **Approve option A/B/C** or **Use my stack**. |
| Run app | Starts your project (for example `npm run dev`) from the board and shows it in the page, with its output, **Start**, **Stop**, **Restart**, **Reload** and **Open in new tab**. Inchstone suggests the command from `package.json`, `manage.py`, `artisan`, `bin/rails`, a `.csproj`, `go.mod` or `Cargo.toml`; you can type your own, pick a sub-folder and set the address. After each successful build the app restarts (you can turn this off) and the preview reloads, so you see the new feature straight away. See [Run your app](#run-your-app). |
| Dependency graph | One lane per module; an arrow from every dependency to the task that needs it; a red dashed arrow is a dependency that isn't finished. Click a task to highlight everything it needs and everything it unblocks. |
| Blockers | The critical path (tasks holding up the most other work) and every blocked or waiting task with its reasons and root cause. |
| Board | Tasks in columns by status, with each task's size and owner. Filter by team member (or **Unassigned**) from the toolbar. |
| Team | One card per member: role, skills, capacity, workload bar, what they are working on and what is assigned to them; the open tasks nobody owns. **Add member**, **Auto-assign**, **Rebalance** (both show the changes before applying them), **Remove**, and **Share with the team** / **Sync now**. The top bar shows whether the team state is synced. |
| Git history | The repository at a glance (current and base branch, remotes, uncommitted changes); every branch with its Inchstone task and status, ahead/behind the base branch, merged or not, pushed or not; the commit history of all branches with a branch graph, task tags and search. Click a commit to see its message, files changed and full diff (live board). |
| Modules / Activity | Progress per module with the plan's assumptions; the latest `activity.log` entries. |

Click any task for its details — dependencies, what it unblocks, acceptance criteria, claim, branch, check and review results, push result, and its git branch and commits — with buttons for what you can do next and links that open the proposal and check report in the page.

### Chat to resolve issues

The **💬 Chat** button (bottom right of the live board) opens a chat with Claude about your project. Ask why a task is blocked, what a failed check or review means, why tests fail, why the app crashes or why team sync failed, and let Claude fix it.

- **Ask (read-only)** is the default: Claude reads the plan, proposals, reviews, logs and code and explains the cause and the fix. Nothing is changed.
- **Fix it**: Claude may edit files and run commands to resolve the issue, using the board's permission mode. It never pushes to the base branch, force-pushes, merges or builds a task you have not approved, and every change to `.inchstone/` is logged with actor `chat`.
- **💬 Ask in chat** on a task (in its details or on the Blockers view) or on the app's output sends its details — status, dependencies, blockers, open review comments, file paths, or the last lines of output — with your question.
- The conversation continues across messages (the Claude session is resumed) and is kept in `.inchstone/jobs/chat.json` on your computer only; **New** starts over. A chat answer counts as a run, so it waits while a build is running.

### Run your app

Open **Run app**, pick the detected command (or type yours, for example `npm run dev`, `dotnet watch run`, `php artisan serve`) and click **Start app**. The address is taken from the app's output (or set it yourself). Every time a task is built and passes its reviews and tests, the app restarts and the preview reloads, so you can try the new feature right away.

- The command runs only on your computer, in your project folder (or a sub-folder you choose), and the preview only shows addresses on this computer (`localhost`, `127.0.0.1`).
- The command is saved in `.inchstone/app.json`, so a team shares it. A command someone else saved asks for your approval before it first runs on your computer.
- **Stop** ends the app and every process it started. Closing the board stops it too. Start, stop, restart and approvals are written to `activity.log`.
- If the preview stays blank, your app refuses to be shown inside another page; use **Open in new tab**.

### What you can do

| Button | Runs |
|---|---|
| **Add PRD** | Write a PRD in the browser (a template is provided) or upload/drag one in — Markdown, text, PDF or Word `.docx` (converted to Markdown). It is saved in `.inchstone/inbox/`; choose **extend** or **replace** when a plan exists, and what happens after saving: **plan it** (`/inchstone:start <file>`), **build a clickable prototype** to demo to the client first (`/inchstone:prototype <file>`), **draft the architecture only** (`/inchstone:architect <file>`), or just save it. |
| **Build / Rebuild prototype** | `/inchstone:prototype` |
| **Client feedback** | `/inchstone:prototype feedback: <text>` |
| **Mark client-approved** | Sets `Status: APPROVED` in `prototype/prototype.md` and records it in the feedback table (no Claude run) |
| **Draft / Re-draft architecture** | `/inchstone:architect` |
| **Plan it** | `/inchstone:start` (plans the saved PRD) |
| **Approve option A/B/C** / **Use my stack** | `/inchstone:start approve [B\|C]` or `/inchstone:start stack: …` |
| **Prepare next proposal** | `/inchstone:start` |
| **Approve & build** | `/inchstone:run PROP-<id>` — your approval; builds, runs the requirement check, code review and tests (with fixes), commits and pushes only the feature branch |
| **Request changes** / **Drop** | `/inchstone:revise PROP-<id> <feedback>` / `... drop <reason>` |
| **Make urgent** | `/inchstone:urgent <task-id> <reason>` |

Each button runs the command as a separate headless Claude Code session (`claude -p`) in the project and streams its progress into a console at the bottom of the page, with a **Stop** button. One run at a time; every run is logged to `activity.log` and saved in `.inchstone/jobs/`.

### Safety

- The server listens on `127.0.0.1` only and every request needs the random token in the board link; it also checks the `Host` and `Origin` headers, sends a strict Content Security Policy, and loads nothing from the internet.
- Buttons can only start the fixed Inchstone commands above; IDs are validated, and your text is passed to Claude through standard input, never through a shell command line.
- Git is only read (`log`, `show`, `status`, `for-each-ref`, `rev-list`), with fixed arguments and validated commit hashes; credentials in remote URLs are masked.
- The prototype is generated HTML, so it runs sandboxed: it is served with a CSP `sandbox` (no same-origin access, popups or top-level navigation) and `connect-src 'none'`, behind its own token that opens nothing else.
- Uploads are limited to `.md`, `.txt`, `.pdf` and `.docx` up to 10 MB; the file viewer only opens Markdown files inside `.inchstone/`.
- Board runs use permission mode `auto` by default (Claude Code's safety classifier approves or refuses each action); `bypassPermissions` cannot be chosen. All Inchstone gates still apply: nothing is built without your **Approve & build**, and only feature branches are pushed.
- The static `board.html` is regenerated by a plugin hook whenever Inchstone state changes, so a snapshot is always there even without the server.

## Prototype for your client

Show the client what they will get before the team builds anything. The prototype is a demo, not the product: it never changes your code and never blocks planning.

```
/inchstone:prototype docs/prd.md          build it from a PRD (or omit the path to use .inchstone/prd.md)
/inchstone:prototype feedback: <text>     apply what the client asked for; it is reviewed again
/inchstone:prototype approve [note]       record the client's approval
```

- **What you get**: `.inchstone/prototype/index.html`, one self-contained file with every main screen of the PRD, realistic fictional sample data, working navigation and forms, a screen menu for jumping around during a demo, and a `Prototype · sample data · not the final product` ribbon. It uses no internet and no backend, so you can open it from disk or email it to the client. `prototype.md` next to it lists the screens, demo flows, assumptions, what the demo cannot show and the client's feedback.
- **Looks like the real thing**: with existing UI code, the prototype uses its colours, fonts and components; with a settled `stack.md`, its UI foundation.
- **Reviewed**: the `prototype-reviewer` checks PRD coverage, that every screen and flow is clickable, that the file is self-contained with no network calls, and that sample data is fictional (max 3 rounds, then a human decides).
- **After approval**: the planner makes sure every approved screen is built by a task, and each UI proposal follows the content, fields and flow of its screen. The codebase's UI style still decides tokens and components.

## Small tasks, few tokens, few bugs

Inchstone is tuned to build fast and cheaply without lowering quality:

- **Micro-tasks.** The planner splits work into tasks of one behaviour each: 1 to 2 source files plus their tests, size `XS` (about 50 changed lines) or `S` (about 150), 1 to 3 acceptance criteria. It splits by layer (model → API → UI → wiring), by operation and by state (happy path, then errors). The plan reviewer rejects anything bigger, and the build stops (`BUILD_TOO_BIG`) instead of growing a task.
- **Test-first.** Every acceptance criterion (`AC1`, `AC2`, ...) gets its own automated test in the proposal. The build writes those tests first, checks they fail for the right reason, then writes the code until they pass. The requirement checker only counts a requirement as met when its test exists, and the test runner runs the full suite before anything is pushed.
- **Less context per step.** The proposal quotes the PRD lines its task needs, so the build, the requirement check, the code review and the fixer read the proposal, not the whole PRD or plan. Re-reviews look only at the fixed code. Every agent follows a token budget rule: find with Grep/Glob, read only the line ranges it needs, never re-read, reply in its fixed format.
- **Fewer agent calls.** The check review runs only when a check result acts on risky evidence (marking a task done, blocked or in conflict, or a partly done task); a plain "not done, proceed" goes straight to the proposal.
- **Right-sized models.** Each agent names its model in its front matter: `opus` for the architect and the planner (rare, and the split decides everything after it) and the prototyper (rare, and a client sees it), `haiku` for the test runner, `sonnet` for the rest. Change the `model:` line in `agents/<name>.md` to suit your budget.
- **Batches.** `/inchstone:start --batch 3` prepares up to 3 proposals for independent tasks (no dependency between them, no shared files) in parallel; `/inchstone:run PROP-a PROP-b PROP-c` builds the ones you approve, one after another, each on its own branch. Every proposal still needs your approval.
- **Measured.** Every run started from the board logs its tokens and cost to `activity.log` (`BOARD_JOB_END`) and shows them in the run console.

## Skills

| Skill | When it is used | What it does |
|---|---|---|
| `/inchstone:revise PROP-<task-id> <feedback>` | You reviewed a proposal and want changes (or `... drop <reason>` to skip the task) | Records your feedback, asks you to confirm anything that departs from the stack or UI style, re-runs the pre-check and check review if scope changed, revises the proposal, runs the proposal review again (max 3), and pauses for your review. Never builds. |
| `/inchstone:status [id]` | "status", "what's next", "what's waiting for me" | Read-only overview: stack, module progress, proposals waiting for you, blocked/NEEDS_HUMAN tasks, unpushed work, other developers' claims, recent log lines, and the one next action. |
| `workflow` (automatic) | You hand Claude a PRD, or work in a project with `.inchstone/` | Maps plain requests ("approve it", "change the proposal", "this is urgent", "push it") to the right command, and keeps the human gates: no code outside `/inchstone:run`, no build without your approval, no push before the build review approves. |

Your proposal review therefore has two answers: **approve** with `/inchstone:run PROP-<id>`, or **request changes** with `/inchstone:revise PROP-<id> <feedback>`.

## Subagents

Producers do the work; each has a dedicated reviewer. Reviewers are read-only and always end with `STATUS: APPROVED` or `STATUS: REJECTED - [feedback]`.

| Step | Producer | Reviewer | What the reviewer checks |
|---|---|---|---|
| 0. Prototype (optional) | `prototyper` — builds a clickable, self-contained HTML demo of the PRD with sample data; applies client feedback; writes `prototype/index.html` and `prototype/prototype.md`. | `prototype-reviewer` | PRD features and flows covered, every screen and flow clickable, no external URLs or network calls, fictional sample data, look matches the existing UI or stack, exact `prototype.md` format, every point of client feedback applied. |
| 1. Stack | `stack-advisor` — detects and locks the existing technologies (including UI library and styling), or recommends a best-fit stack with two alternatives; writes `stack.md`. | `stack-reviewer` | Classification, detection evidence in the real manifests and config, versions, PRD tech conflicts, option completeness and compatibility, and that a final decision is recorded exactly as the developer gave it. |
| 2. Architecture | `architect` — designs the system from the PRD, the stack and the existing code: components by layer with technology and responsibility, how they talk, data entities, integrations, key flows, decisions and risks; writes `architecture.md`. | `architecture-reviewer` | Exact format (the board draws it), every PRD feature, entity and external service covered, IDs consistent, technologies from `stack.md`, matches the existing code, right-sized, non-functional needs, and every point of earlier feedback. |
| 3. Plan | `planner` — puts shared work in `M0 — Common`, splits features into modules of small atomic tasks, detects dependencies, links architecture components to modules; writes `tasks.md`. | `plan-reviewer` | The plan is linked to the architecture; every PRD requirement maps to a task, Common is used correctly, tasks are atomic with checkable acceptance criteria, dependencies are complete and acyclic, ordering, stack conventions, no rebuilding of existing code. |
| 4. Pre-proposal check | `checker` — verifies dependencies in the code, decides `DONE` / `PARTIAL` / `NOT_DONE`, lists gaps, reusable code, UI style profile and conflicts; writes `CHECK-<task-id>.md`. | `check-reviewer` | Re-verifies the evidence before anything acts on it — above all that a task is never marked done or blocked on wrong evidence — plus gaps, reuse, UI profile, stack fit and branch conflicts. |
| 5. Proposal | `proposer` — writes `PROP-<task-id>` from the approved check: dependencies, gap fixes, reuse, stack and UI alignment, plan, acceptance criteria, tests. | `proposal-reviewer` | Single-task scope, requirement coverage, use of the check findings, conflicts, reuse, UI style and stack compliance, concreteness, feasibility and safety, and every point of human feedback. |
| 6. Build | main agent in `/inchstone:run` — builds the approved proposal on its feature branch. | 1. `requirement-checker` | **Only the requirements**: each acceptance criterion (`AC1`…), promised gap fix (`GAP1`…) and PRD behaviour for the task (`PRD1`…) is `MET`, `PARTIAL` or `MISSED`, with file:line evidence. Every comment cites a requirement; no style or quality opinions. |
| | | 2. `code-reviewer` | Is the code sound: correctness, security, scope, stack compliance, UI style, reuse, proposal fidelity, planned tests present. |
| | | 3. `test-runner` | Runs the full test suite, lint, typecheck and build; one comment per failure, separating failures the change caused from unrelated ones. |
| Fixes | `fixer` — fixes only the open comments of a stage with the smallest change, reports the changed lines per comment, and never widens the scope. | (the stage's reviewer, on the fix only) | |

The build review runs in three stages, in order, and code is pushed only when all three pass. Round 1 of the requirement check and of the code review looks at the whole change. Before each fix, Inchstone saves a git checkpoint (`git stash create`, kept under `refs/inchstone/<task-id>/`, never pushed and removed after the commit), so every later round reviews **only the diff since that checkpoint** and confirms each earlier comment is `VERIFIED`, instead of reviewing all the code again. If a code fix touches lines a requirement was verified on, that requirement is re-checked too. Every comment, round and test run is kept in `.inchstone/reviews/<task-id>.md` and shown on the board.

Each review step allows at most 3 attempts (rounds). After that: the stack goes to the developer to decide, the architecture is marked `NEEDS_HUMAN` (planning continues and the developer can edit it), the plan waits for the developer to accept or edit it, a check or proposal becomes `NEEDS_HUMAN`, and a build stays unpushed for the developer.

## Technology stack

`/inchstone:start` settles the stack before planning:

| Project | What happens | Developer action |
|---|---|---|
| **Existing** — code already covers every layer the PRD needs | The stack is detected from manifests and config (language, frameworks, UI library, styling and tokens, database, ORM, tests, tooling) and every layer is `LOCKED`. PRD requests for other technologies are overridden and listed. | None. The detected stack is shown for information. |
| **Hybrid** — code exists but the PRD needs a missing layer (for example, a UI for an existing API) | Existing layers are locked; options are recommended for the missing layers only, compatible with what exists. | Approve, pick an alternative, or name your own. |
| **New** — no application code | Three complete options from the PRD's needs: A (recommended), B and C, each with reasons and trade-offs. | Approve A, pick B or C, or name your own technologies and frameworks (gaps are filled with compatible suggestions). |

After that, every proposal lists the technologies it uses. A new dependency is allowed only when the stack doesn't cover a need, and it must be justified in the proposal. The proposal reviewer and the code reviewer reject anything outside `stack.md`. For a new project, `M0 — Common` starts with scaffolding, tooling and the UI foundation (theme, tokens, base components), and every UI task builds on that.

## State files

Everything Inchstone writes lives in `.inchstone/` of the project you run it in:

| File | Contents |
|---|---|
| `prd.md` | Snapshot of the PRD used for planning |
| `stack.md` | The technology stack every step must use, with evidence (detected) or the developer's approval, and the stack review result |
| `tasks.md` | Module-wise plan: module index, tasks with State, Priority, dependencies, expected files, acceptance criteria, proposal, branch and claim; plan review result and history |
| `checks/CHECK-<task-id>.md` | Pre-proposal check report for each task, with its check review history |
| `proposals/PROP-<task-id>.md` | Proposal, with proposal review, human review and build review history, and the push result |
| `reviews/<task-id>.md` | Build review record: requirement table, every review comment (requirements, code, tests) with its status `OPEN` → `FIXED` → `VERIFIED`, rounds (full or fix-only) with checkpoints, and test runs |
| `activity.log` | Every step, timestamped in UTC |
| `architecture.md` | System architecture written by the architect and linked to modules by the planner: components by layer, data entities, integrations, key flows, decisions and risks (drawn on the board) |
| `prototype/index.html`, `prototype/prototype.md` | Clickable client prototype and its screens, demo flows, review result, status (`DRAFT` or `APPROVED`) and client feedback |
| `board.html` | Static board snapshot, regenerated automatically |
| `inbox/` | PRDs written or uploaded from the board |
| `jobs/` | Output of every run started from the board, the app's output and your board chat (`chat.json`); never shared with the team |
| `app.json` | How to run your app from the board: command, folder, address, restart after build |
| `team.md` | Team members: ID, name, Git name, role, skills, capacity, status (team mode only) |

`.inchstone/` stays out of your project's commits (Inchstone adds it to `.git/info/exclude`). A team shares it on its own branch instead; see [Working in a team](#working-in-a-team).

### IDs and statuses

- Modules: `M0` (Common), `M1`, `M2`, ... Tasks: `M1-T03`. Proposals: `PROP-M1-T03`.
- Task checkbox: `[ ]` / `[x]`. Task State: `TODO`, `PROPOSED`, `IN_PROGRESS`, `DONE`, `BLOCKED`, `NEEDS_HUMAN`.
- Module Status: `[PENDING]`, `[IN_PROGRESS]`, `[COMPLETED]`.
- Proposal Status: `DRAFT`, `AGENT_APPROVED`, `NEEDS_HUMAN`, `IN_BUILD`, `DONE`, `WITHDRAWN`.
- Proposal Human review: `PENDING`, `CHANGES_REQUESTED`, `APPROVED`, `WITHDRAWN`.

### Activity log format

```
2026-11-25T09:14:02Z | start             | TASK_SELECTED      | M0-T01     | Set up shared API client
2026-11-25T09:15:40Z | checker           | DONE_STATUS        | M0-T01     | NOT_DONE - no API client exists yet
2026-11-25T09:16:12Z | check-reviewer    | CHECK_REVIEW_END   | M0-T01     | Verdict PROCEED - STATUS: APPROVED (1/3)
2026-11-25T09:17:03Z | proposal-reviewer | PROPOSAL_REVIEW_END| PROP-M0-T01| STATUS: APPROVED (1/3)
2026-11-25T09:17:05Z | start             | PAUSED_FOR_HUMAN   | PROP-M0-T01| Awaiting human proposal review
```

Fields: UTC timestamp, actor (command or agent), event, task or proposal ID, message.

## Working in a team

Inchstone works for one developer or a team of 2–4. In a team every member runs Inchstone in their own clone, builds the tasks they own on their own feature branches and pushes them; everyone sees the same plan, owners and progress.

### Set it up (once, by the lead)

```
/inchstone:team add "Ann Bell" lead fullstack
/inchstone:team add "Sam Lee" frontend frontend 2
/inchstone:team add "Raj Patel" backend backend,data
/inchstone:team share          pushes .inchstone/ to the branch inchstone/state on origin
/inchstone:team assign         splits the open tasks between the members
```

Each member's **Git name** must match `git config user.name` on their computer; that is how Inchstone knows who is running it. Someone who is not in the team is stopped until the lead adds them. The board's **Team** view does the same with buttons.

### Join (each other member, once)

```
git clone <project> && cd <project>
/inchstone:team join           fetches inchstone/state into .inchstone/
/inchstone:start               prepares your next task
```

### How tasks are divided

- **Assignee** is the planned owner; **Claimed by** is who is working on it right now.
- `/inchstone:team assign` gives every unassigned open task an owner. It is deterministic (no AI, no tokens): it balances each member's load by task size (XS = 1 point, S = 2) against their capacity, keeps a task with the member who owns its dependency (fewer hand-offs), and prefers a matching skill (frontend/backend guessed from the task's title and files). `rebalance` also moves tasks nobody has started. Both show the changes first.
- `/inchstone:start` picks **your** next task: urgent first, then tasks assigned to you, then unassigned ones. It never picks a teammate's task.
- `give <task> <member>` hands a task over, `take <task>` takes an unstarted task yourself, `release <task>` lets go of a claim. A task that someone is working on cannot be moved.
- Removing a member marks them inactive (kept in the history) and unassigns their unstarted tasks.

### How the state is shared safely

- `.inchstone/` is a small git repository of its own, on the branch `inchstone/state` of your project's remote. It never touches `main` or your code branches, and your project's commits never include it.
- Every Inchstone command pulls the team state first and pushes it before it stops; the live board syncs after each change and every minute when idle.
- **Claiming is atomic**: pull, check the task is free, commit the claim, push. If someone else pushed first, the claim is undone and retried on the fresh state, so two members can never claim the same task.
- `tasks.md` merges field by field (a custom git merge driver): a done checkbox wins, the more advanced task state wins, the earlier claim wins, notes are combined. `activity.log` merges by keeping both sides' lines. Real conflicts stop the sync with your changes kept locally.
- **Conflict checks** still run before proposing and building: another member's branch for the same task (`TASK_CONFLICT`) or unmerged branches that touch the same files (`FILE_OVERLAP`).
- **Stacked work**: if a dependency is done but only on a teammate's unmerged branch, the next proposal uses that branch as its base and says so.
- Without `share`, everything stays local (solo mode). Pushing `inchstone/state` happens only on `share`, `join` or a sync after that; Inchstone uses your existing git credentials and never stores tokens.

## Guarantees

- One task per proposal and per build; one pending proposal per developer at a time (`/inchstone:urgent` may add one more).
- Builds only start from `/inchstone:run`, which counts as the human's approval.
- Existing code decides the technologies; a new project's stack is never chosen without the developer's approval.
- The existing codebase's UI styles win over conflicting PRD styling, and every override is written down.
- Every step is checked by its own reviewer subagent before the next step uses it; a rejected step is never treated as approved.
- Code is pushed only after the requirement check, the code review and the test run all pass, and only the task's own feature branch. Inchstone never pushes the base branch, force-pushes, merges or discards your changes; it stops and asks if the working tree has unrelated changes. If there is no remote or the push fails, the commit stays local and the error is reported; rerunning `/inchstone:run PROP-<task-id>` retries only the push.
- Merging into the base branch (for example through a pull request) stays with your team.

## Layout

```
inchstone/
├── .claude-plugin/plugin.json
├── assets/                  (logo: logo.svg, logo-dark.svg, logo-mark.svg)
├── agents/
│   ├── prototyper.md
│   ├── prototype-reviewer.md
│   ├── stack-advisor.md
│   ├── stack-reviewer.md
│   ├── architect.md
│   ├── architecture-reviewer.md
│   ├── planner.md
│   ├── plan-reviewer.md
│   ├── checker.md
│   ├── check-reviewer.md
│   ├── proposer.md
│   ├── proposal-reviewer.md
│   ├── requirement-checker.md
│   ├── code-reviewer.md
│   ├── test-runner.md
│   └── fixer.md
├── commands/
│   ├── start.md
│   ├── prototype.md
│   ├── architect.md
│   ├── urgent.md
│   ├── run.md
│   ├── team.md
│   └── board.md
├── hooks/hooks.json         (regenerates the static board when state changes)
├── scripts/
│   ├── server.mjs           (live board server, no dependencies)
│   ├── board.mjs            (static board + hook)
│   ├── team.mjs             (members, whoami, task assignment)
│   ├── sync.mjs             (shared team state: share, join, pull, push, atomic claim)
│   ├── merge-tasks.mjs      (git merge driver for tasks.md)
│   └── lib/                 (state reader, tasks.md parser, team, sync, app runner, git reader, page, .docx converter)
├── tests/                   (board, server and team tests, sample state)
├── skills/
│   ├── revise/SKILL.md
│   ├── status/SKILL.md
│   └── workflow/SKILL.md
├── .gitignore
└── README.md
```

## License

MIT
