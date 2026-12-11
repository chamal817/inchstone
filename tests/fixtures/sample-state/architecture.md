# Inchstone Architecture

- Status: PLANNED
- Stack basis: APPROVED
- Architecture review: APPROVED (1/3)
- Updated: 2026-12-01T09:05:00Z
- Based on: .inchstone/prd.md, .inchstone/stack.md

## Overview

A Next.js web app serves the storefront and calls its own API routes. The API uses Prisma to store users, products and orders in PostgreSQL. Payments go through Stripe; password reset emails go through a mail provider.

## Components

| ID | Component | Layer | Technology | Responsibility | Modules | Talks to |
|---|---|---|---|---|---|---|
| C1 | Storefront UI | Client / UI | Next.js 15, shadcn/ui, Tailwind | Pages for login, catalog, cart and checkout | M0, M1, M2, M3 | C2 |
| C2 | API routes | API / Services | Next.js route handlers | Session, products, cart and order endpoints | M0, M1, M2, M3 | C3, C4, C5 |
| C3 | Database | Data | PostgreSQL 16 + Prisma 6 | Users, products, orders | M1, M2, M3 | — |
| C4 | Payments | External | Stripe | Card payments for checkout | M3 | — |
| C5 | Mail provider | External | to be chosen | Password reset emails | M1 | — |

## Data entities

| Entity | Key fields | Owned by | Modules |
|---|---|---|---|
| User | id, email (unique), passwordHash | C3 | M1 |
| Product | id, name, price, stock, images | C3 | M2 |
| Order | id, userId, items, total, status | C3 | M3 |

## Integrations

| Service | Purpose | Used by |
|---|---|---|
| Stripe | Payments | C2 (M3-T02) |
| Mail provider | Password reset | C2 (M1-T04) |

## Key flows

| Flow | Path | Notes |
|---|---|---|
| Sign up and log in | C1 → C2 → C3 | Session cookie set by C2 |
| Browse catalog | C1 → C2 → C3 | Paginated product list |
| Checkout | C1 → C2 → C4 → C2 → C3 | Order saved after payment succeeds |
| Reset password | C1 → C2 → C5 | Time-limited reset link |

## Decisions & risks

- Session cookies (httpOnly) instead of JWT in local storage, to limit token theft.
- Mail provider not chosen yet — a stack gap that blocks M1-T04 until it is approved.
- Stripe test mode until launch; webhooks verify payment before the order is marked paid.
