# Inchstone Prototype

- Status: DRAFT
- Prototype review: APPROVED (2/3)
- Updated: 2026-11-24T16:40:00Z
- Based on: .inchstone/prd.md
- Entry: prototype/index.html

## Overview

A clickable demo of the Corner Shop store: browse products, add them to the cart and check out with sample data. Use the screen menu (bottom right) to jump to any screen.

## Screens

| ID | Screen | Route | PRD features | Notes |
|---|---|---|---|---|
| S1 | Product list | #/products | Catalogue, search | Search box filters the list; click a product |
| S2 | Product detail | #/products/1 | Catalogue | Add to cart |
| S3 | Cart | #/cart | Cart | Change quantities, remove items |
| S4 | Checkout | #/checkout | Checkout, payments | Form validation, then the order confirmation |

## Demo flows

| Flow | Steps |
|---|---|
| Buy a product | S1 → S2 → S3 → S4 |
| Edit the cart | S3 → S1 → S3 |

## Assumptions

- Prices are shown in GBP.

## Not shown

- Real card payments and order emails.

## Feedback

| Date | From | Feedback | Status |
|---|---|---|---|
| 2026-11-24 | client via ab | Show the delivery fee in the cart | APPLIED |
