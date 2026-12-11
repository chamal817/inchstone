---
description: Open the Inchstone board — a local web app with the system overview (PRD, stack, architecture, module map, pipeline), every task with its status, dependency links and blockers, and buttons to write or upload a PRD, approve and build proposals, request changes, make tasks urgent and prepare the next proposal.
argument-hint: [static] [mode=auto|acceptEdits|manual]   (static = read-only snapshot file, no server)
---

# /inchstone:board

Open the Inchstone board for this project. Input: `$ARGUMENTS`

## What it is

- **Live board** (default): a small web server bound to `127.0.0.1` only, with a random access token in its link, started from this plugin (`scripts/server.mjs`, Node.js, no dependencies). From the page the developer can:
  - see the **Overview** (progress, what needs them, the pipeline, a small architecture diagram, modules, recent activity), the **PRD** rendered as a document with a table of contents, the **Architecture** (components by layer with the calls between them, key flows they can trace through the diagram, data model, integrations, decisions and risks) and the **Tech stack** (and choose it when it is waiting for approval);
  - see every task with its status in the **Dependency graph**, **Blockers**, **Board**, **Modules** and **Activity** views, and the **Git history**: branches linked to tasks (ahead/behind, merged, pushed), the commit graph of all branches, and each commit's diff, and open any proposal, check report, PRD, stack or architecture file;
  - open **💬 Chat** to ask Claude about the project and resolve issues (blocked tasks, failed reviews or tests, app errors, sync problems): **Ask** only reads and explains, **Fix it** may change files; **Ask in chat** on a task or on the app output sends its details along;
  - in the **Run app** view, start, stop and restart the project itself (for example `npm run dev`), see its output, and use it in the page; it restarts and reloads after each successful build so new features show up straight away;
  - in the **Team** view, see each member's workload, tasks in progress and assigned tasks; add or remove members, auto-assign or rebalance tasks (changes are shown before they apply), reassign a task from its details, filter any task view by member, and share or sync the team state;
  - **write a PRD** in the browser or **upload** one (Markdown, text, PDF or Word `.docx`), saved under `.inchstone/inbox/`, then plan it, draft only its architecture, or just save it (extend or replace when a plan exists);
  - **run Inchstone commands** with buttons: Draft / Re-draft architecture (`/inchstone:architect`), Plan it, Approve & build (`/inchstone:run`), Request changes / Drop (`/inchstone:revise`), Make urgent (`/inchstone:urgent`), Prepare next proposal (`/inchstone:start`), approve or name the stack.
  Each button runs the command as a separate headless Claude Code session (`claude -p`) in the project folder and streams its progress into the page. Only one run at a time; a lock file stops two boards from running jobs at once. Every run is logged to `activity.log` (`BOARD_JOB_START` / `BOARD_JOB_END`) and saved under `.inchstone/jobs/`.
- **Static board** (`static`): `.inchstone/board.html`, a read-only snapshot that the plugin's hook regenerates automatically whenever Inchstone state changes.

## Steps

1. If `.inchstone/` does not exist, create it (`mkdir -p .inchstone`) — the board can start from nothing, with the developer writing or uploading the PRD there.
2. Check Node.js (`node --version`, 18 or newer). If it is missing, say the board needs Node.js and stop.
3. Find the plugin folder: `${CLAUDE_PLUGIN_ROOT}`. If that is empty, locate `scripts/server.mjs` inside the installed inchstone plugin.
4. **Static**: if `$ARGUMENTS` contains `static`, run `node "<plugin>/scripts/board.mjs" --open`, tell the user the file path and the summary line, log `BOARD_OPENED`, and stop.
5. **Live**: the permission mode for board runs is `auto` unless `$ARGUMENTS` has `mode=acceptEdits` or `mode=manual` (never `bypassPermissions`). Start the server **in the background** (Bash with `run_in_background`):
   ```bash
   node "<plugin>/scripts/server.mjs" --open --permission-mode <mode>
   ```
   Read its first output line, which is the board link `http://127.0.0.1:<port>/?t=<token>`. If the port is taken it picks a free one.
6. Log:
   ```bash
   printf '%s | %-17s | %-18s | %-10s | %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "board" "BOARD_OPENED" "-" "live on 127.0.0.1:<port>, mode <mode>" >> .inchstone/activity.log
   ```
7. Tell the user:
   - the link (it opened in their browser; the token in it is the password, so do not share it), and that the board stops when this Claude Code session ends (or with Ctrl+C if they run the same command in a terminal themselves);
   - what each button does, and that **Approve & build** is their approval of the proposal — it builds, runs the feature and code reviews, then commits and pushes only the feature branch, never main;
   - that board runs use permission mode `<mode>`: in `auto` mode Claude Code's safety classifier decides on each action without asking, and anything it refuses ends the run with a message in the job console; `manual` makes every action that needs a permission fail instead of asking, so it suits read-only use;
   - that the same work can always be done with the slash commands in this session instead.

Do not run any Inchstone command yourself in this step; the board only starts the server.
