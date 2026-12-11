---
description: Set up and run an Inchstone team (2 to 10 members) — add or remove members, share the Inchstone state with the team through the project's git remote, split tasks between members automatically (balanced by size, capacity, skills and dependency chains), reassign tasks, and show who is doing what.
argument-hint: [list | add "<name>" [role] [skills] [capacity] | remove <id> | share | join | assign | rebalance | give <task-id> <id> | take <task-id> | release <task-id> | sync]
---

# /inchstone:team

You are running the Inchstone **team** command. Input: `$ARGUMENTS`

Everything here is done by two small scripts — no subagents, no planning — so it is fast and costs almost no tokens. Run them with Bash and show their result in plain words (never paste raw JSON at the user):

```bash
TEAM="node \"${CLAUDE_PLUGIN_ROOT}/scripts/team.mjs\""
SYNC="node \"${CLAUDE_PLUGIN_ROOT}/scripts/sync.mjs\""
```

## How an Inchstone team works

- `.inchstone/team.md` lists the members: ID (short, used in branch names and claims), name, the `git config user.name` that identifies them, role, skills, capacity (how many tasks they take at a time, 1 to 5) and status.
- The team shares one plan. `.inchstone/` becomes a small git repository whose branch `inchstone/state` lives on the project's remote, next to the code branches; it is never mixed into code branches (the project's `.git/info/exclude` hides it). Every Inchstone command pulls the team state first and pushes its changes when it finishes.
- **Assignee** is who a task is planned for; **Claimed by** is who is working on it now. Members only pick tasks assigned to them or unassigned. Claims are atomic: if two members claim the same task at the same moment, the first push wins and the other is told to pick another.
- Each member builds and pushes **their own feature branches** (`feat/<id>-task-…`) with their own git login, exactly as in solo mode.

## Route `$ARGUMENTS`

Pull first (`$SYNC pull`; no-op without team sync). Then:

| Input | Do |
|---|---|
| empty or `list` | `$TEAM list`. Show a table per member: ID, name, role, skills, capacity, assigned (open), working on, done; then the unassigned open tasks and whether team sync is on (`$SYNC status`). If there is no `team.md`, explain how to start (`/inchstone:team add "<name>"` for each member, then `/inchstone:team share`). |
| `add "<name>" [role] [skills] [capacity]` | `$TEAM add --name "<name>" [--git-name "<git user.name>"] --role <role> --skills <a,b> --capacity <n> --sync`. Roles: lead, developer, frontend, backend, fullstack, qa, devops. Skills: frontend, backend, fullstack, data, devops, qa, mobile, design. The member's git user name must match what they use on their machine (ask if it differs from their name). If this is the first member and it is not the current user, add the current user too (role `lead`). Then suggest `assign`. |
| `remove <id>` | Confirm with the user first (their unstarted tasks become unassigned). Then `$TEAM remove <id> --sync`. Work they already claimed stays theirs until released. |
| `share` | Start team sync: `$SYNC init`. It needs a git remote (`origin`); if there is none, explain how to add one. On success tell the user to ask each member to pull the code, install the plugin and run `/inchstone:team join`. |
| `join` | `$SYNC init` on a member's clone. If it says the clone already has its own `.inchstone/`, explain, and run `$SYNC init --adopt` only after the user agrees (their local copy is kept in `.inchstone.backup-<time>/`). Then `$TEAM whoami`; if they are not in the team, say who should add them and with which git user name. |
| `assign` | `$TEAM assign --sync`: gives every open, unclaimed, unassigned task to an active member — balanced by task size and capacity, preferring the member who owns the task's dependency (fewer hand-offs) and a matching skill (frontend/backend from the task's files). Show the split per member. |
| `rebalance` | `$TEAM assign --rebalance --dry-run` first; show the proposed moves; after the user agrees, `$TEAM assign --rebalance --sync`. Claimed and finished tasks never move. |
| `give <task-id> <id>` | `$TEAM set-assignee <task-id> <id> --sync` (refused while the task is claimed). |
| `take <task-id>` | Ask for confirmation if it is assigned to someone else. Then `$SYNC claim <task-id> --dev "$($TEAM whoami)" --take`, and tell the user to run `/inchstone:start` to prepare its proposal. |
| `release <task-id>` | `$SYNC release <task-id> --dev "$($TEAM whoami)"` (only your own claim). |
| `sync` | `$SYNC push -m "team: manual sync"` (pulls, then pushes). Report ahead/behind. |

If a script prints `"ok": false`, show its `reason` and what to do next; do not edit `team.md`, `tasks.md` or the state branch by hand to work around it. The scripts log every change to `activity.log` (`TEAM_MEMBER_ADDED`, `TASKS_ASSIGNED`, `TASK_CLAIMED`, `TASK_RELEASED`, `TEAM_SYNC_STARTED`, ...).

End with the next useful action: for a member with ready tasks, `/inchstone:start` (or `/inchstone:start --batch <capacity>` to prepare several of their independent tasks at once); for the lead, `/inchstone:board` to watch the whole team.
