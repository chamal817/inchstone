# Inchstone Plan

- PRD: .inchstone/prd.md (source: docs/prd.md)
- Stack: .inchstone/stack.md (NEW, APPROVED)
- Plan review: APPROVED (2/3)
- Generated: 2026-12-01T09:05:00Z
- Last updated: 2026-12-03T14:20:00Z

## Legend

- Task checkbox: `[ ]` not done, `[x]` done

## Module Index

| Module | Name | Depends on | Tasks | Status |
|---|---|---|---|---|
| M0 | Common | — | 3/4 | [IN_PROGRESS] |
| M1 | Auth | M0 | 0/4 | [IN_PROGRESS] |
| M2 | Catalog | — | 0/3 | [PENDING] |
| M3 | Checkout | M1, M2 | 0/2 | [PENDING] |

## M0 — Common

Status: [IN_PROGRESS]
Depends on: —
Scope: Project setup, tooling, UI foundation, shared API client

- [x] **M0-T01** — Scaffold Next.js project
  - State: DONE
  - Priority: NORMAL
  - Depends on: —
  - Files: package.json, app/
  - Acceptance: App starts with the dev command
  - Proposal: PROP-M0-T01
  - Branch: feat/ab-task-m0-t01-scaffold-nextjs
  - Claimed by: ab @ 2026-12-01T09:10:00Z
  - Notes: Done in a1b2c3d on feat/ab-task-m0-t01-scaffold-nextjs (pushed to origin)

- [x] **M0-T02** — Set up lint, typecheck and Vitest
  - State: DONE
  - Priority: NORMAL
  - Depends on: M0-T01
  - Files: eslint.config.mjs, vitest.config.ts
  - Acceptance: lint, typecheck and test commands pass
  - Proposal: PROP-M0-T02
  - Branch: feat/ab-task-m0-t02-lint-typecheck-vitest
  - Claimed by: ab @ 2026-12-01T11:00:00Z
  - Notes: Done in b2c3d4e (pushed to origin)

- [x] **M0-T03** — UI foundation: theme tokens and base layout
  - State: DONE
  - Priority: NORMAL
  - Depends on: M0-T01
  - Files: app/globals.css, components/ui/
  - Acceptance: tokens defined; layout renders header and main
  - Proposal: PROP-M0-T03
  - Branch: feat/ab-task-m0-t03-ui-foundation
  - Claimed by: ab @ 2026-12-02T09:00:00Z
  - Notes: Done in c3d4e5f (not pushed: no remote configured)

- [ ] **M0-T04** — Shared API client with error handling
  - State: IN_PROGRESS
  - Priority: NORMAL
  - Size: S
  - Depends on: M0-T02
  - Files: lib/api.ts
  - Acceptance: typed fetch wrapper; errors mapped to ApiError
  - Proposal: PROP-M0-T04
  - Branch: feat/ab-task-m0-t04-shared-api-client
  - Claimed by: ab @ 2026-12-03T10:00:00Z
  - Assignee: ab
  - Notes: —

## M1 — Auth

Status: [IN_PROGRESS]
Depends on: M0
Scope: Sign up, login, session

- [ ] **M1-T01** — Prisma user model and migration
  - State: PROPOSED
  - Priority: URGENT
  - Depends on: M0-T02
  - Files: prisma/schema.prisma
  - Acceptance: User table with unique email
  - Proposal: PROP-M1-T01
  - Branch: —
  - Claimed by: ab @ 2026-12-03T13:00:00Z
  - Assignee: ab
  - Notes: URGENT — demo on Friday

- [ ] **M1-T02** — Login form UI
  - State: TODO
  - Priority: NORMAL
  - Depends on: M0-T03, M1-T01
  - Files: app/login/page.tsx
  - Acceptance: form validates email and password
  - Proposal: —
  - Branch: —
  - Claimed by: —
  - Notes: —

- [ ] **M1-T03** — Session API route
  - State: TODO
  - Priority: NORMAL
  - Depends on: M1-T01, M0-T04
  - Files: app/api/session/route.ts
  - Acceptance: POST creates session cookie
  - Proposal: —
  - Branch: —
  - Claimed by: xy @ 2026-12-03T12:00:00Z
  - Assignee: xy
  - Notes: —

- [ ] **M1-T04** — Password reset email
  - State: NEEDS_HUMAN
  - Priority: NORMAL
  - Depends on: M0-T02
  - Files: lib/mail.ts
  - Acceptance: reset link emailed
  - Proposal: —
  - Branch: —
  - Claimed by: ab @ 2026-12-03T14:00:00Z
  - Notes: Check review rejected 3 times

## M2 — Catalog

Status: [PENDING]
Depends on: —
Scope: Product list and detail

- [ ] **M2-T01** — Product model and seed data
  - State: TODO
  - Priority: NORMAL
  - Depends on: M0-T02
  - Files: prisma/schema.prisma, prisma/seed.ts
  - Acceptance: 20 seeded products
  - Proposal: —
  - Branch: —
  - Claimed by: —
  - Assignee: ab
  - Notes: —

- [ ] **M2-T02** — Product list page
  - State: BLOCKED
  - Priority: NORMAL
  - Depends on: M2-T01, M0-T04
  - Files: app/products/page.tsx
  - Acceptance: paginated grid of products
  - Proposal: —
  - Branch: —
  - Claimed by: —
  - Notes: Missing dependency M0-T04 (shared API client)

- [ ] **M2-T03** — Product detail page
  - State: TODO
  - Priority: NORMAL
  - Depends on: M2-T02
  - Files: app/products/[id]/page.tsx
  - Acceptance: shows price, stock and images
  - Proposal: —
  - Branch: —
  - Claimed by: —
  - Assignee: xy
  - Notes: —

## M3 — Checkout

Status: [PENDING]
Depends on: M1, M2
Scope: Cart and payment

- [ ] **M3-T01** — Cart state and cart page
  - State: TODO
  - Priority: NORMAL
  - Depends on: M2-T03
  - Files: app/cart/page.tsx
  - Acceptance: add/remove items, totals
  - Proposal: —
  - Branch: —
  - Claimed by: —
  - Assignee: xy
  - Notes: —

- [ ] **M3-T02** — Checkout and payment
  - State: TODO
  - Priority: NORMAL
  - Depends on: M3-T01, M1-T03
  - Files: app/checkout/page.tsx
  - Acceptance: order created after payment succeeds
  - Proposal: —
  - Branch: —
  - Claimed by: —
  - Notes: —

## Assumptions & Open Questions

- Payment provider not named in the PRD; assumed Stripe test mode.

## Plan Review History

| Attempt | Result | Timestamp | Feedback |
|---|---|---|---|
| 1 | REJECTED | 2026-12-01T09:06:00Z | Split M2-T02 |
| 2 | APPROVED | 2026-12-01T09:08:00Z | — |
