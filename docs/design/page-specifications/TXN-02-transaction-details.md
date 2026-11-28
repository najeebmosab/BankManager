# TXN-02 — Transaction details

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Transactions |
| Kind | dialog |
| Route or entry point | dialog on /transactions |
| Opens over | TXN-01 |
| Required permissions | `transactions.view` |
| Default roles that qualify | System Administrator, Bank Manager, Bank Teller, Customer Service Officer, Auditor |
| Business rules | BR-FIN-08, BR-FIN-09 |
| API contracts | API-24 |
| Prototype | [open](../prototype/app.html#/TXN-02) |

## Purpose and entry

Show one immutable transaction.

Entry: Row in the transaction list, account history, customer history, dashboard, or success receipt.

## Page anatomy

- Dialog title with type and number
- Amount block
- Labelled details
- Balance snapshots
- Correction guidance
- Close

## Visual hierarchy

Amount first, then accounts and description, then performer and time.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | 560px dialog. |
| Tablet (768–1023px) | 560px dialog. |
| Mobile (below 768px) | Bottom sheet with scrolling body and fixed footer. |
| Wide and UltraWide (1920px and above) | Same dialog width; it does not stretch. |

## Components and tokens

- FormDialog
- ReviewSummary
- DescriptionList
- StatusBadge

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [financial-and-audit](../component-catalog/financial-and-audit.md), [data-display](../component-catalog/data-display.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Transaction including balanceSnapshots only with accounts.view (OI-07)

## User actions

- Open account — accounts.view — ACC-02
- Copy number — none

## Validation

No input is accepted.

## Interaction

- Escape and Close return focus to the row link
- No edit, delete, or reverse action

## States

| State | Behaviour |
|---|---|
| `default` | Complete record. |
| `loading` | Skeleton rows inside the dialog. |
| `not-found` | TRANSACTION_NOT_FOUND message with a close action. |

Success: Not applicable: read-only.

## Accessibility

- Dialog is labelled by its title and described by the immutability note
- Before and after balances are text, not arrows alone

## Visual references

- Wireframes: [desktop wireframe](../wireframes/TXN-02-transaction-details-desktop.svg), [mobile wireframe](../wireframes/TXN-02-transaction-details-mobile.svg)
- High fidelity: [default-1440](../screenshots/TXN-02/default-1440.jpg), [default-390-touch](../screenshots/TXN-02/default-390-touch.jpg), [default-390](../screenshots/TXN-02/default-390.jpg), [loading-1440](../screenshots/TXN-02/loading-1440.jpg), [loading-390-touch](../screenshots/TXN-02/loading-390-touch.jpg), [not-found-1440](../screenshots/TXN-02/not-found-1440.jpg), [not-found-390-touch](../screenshots/TXN-02/not-found-390-touch.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Snapshots are absent for a user without accounts.view
- Account numbers are links only with accounts.view
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
