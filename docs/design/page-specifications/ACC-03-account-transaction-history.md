# ACC-03 — Account transaction history

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Accounts |
| Kind | page |
| Route or entry point | /accounts/:id?section=transactions |
| Opens over | — |
| Required permissions | `accounts.view` + `transactions.view` |
| Default roles that qualify | System Administrator, Bank Manager, Bank Teller, Customer Service Officer, Auditor |
| Business rules | BR-RBAC-08, BR-FIN-08, BR-ACC-06 |
| API contracts | API-17, API-22, API-10 |
| Prototype | [open](../prototype/app.html#/ACC-03) |

## Purpose and entry

Review the money movements of one account.

Entry: The Transaction history tab of account details.

## Page anatomy

- Account header and tabs
- Current balance summary
- Type and date filters
- Transaction table
- Pagination

## Visual hierarchy

Balance, then type, date, and amount of each transaction.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Header and actions, tabs, balance and information beside the account holder. |
| Tablet (768–1023px) | Single column: balance, information, holder. |
| Mobile (below 768px) | Actions fill the width; balance stays first; the amount scales to its card. |
| Wide and UltraWide (1920px and above) | Content keeps a readable width. |

## Components and tokens

- Tabs
- Subject
- FilterBar
- DataTable
- Money
- Pagination

Catalog sections: [actions-and-navigation](../component-catalog/actions-and-navigation.md), [financial-and-audit](../component-catalog/financial-and-audit.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [data-display](../component-catalog/data-display.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Transaction: id, transactionNumber, type, source, destination, amountMinor, performedBy, createdAt

## User actions

- Open row — transactions.view — opens TXN-02
- Other account number — accounts.view — opens ACC-02

## Validation

- from and to are Asia/Jerusalem business dates with from not after to

## Interaction

- Type, dates, sort (createdAt, amountMinor), order, and page live in the URL
- A filter change returns to page 1

## States

| State | Behaviour |
|---|---|
| `default` | Newest transactions first |
| `loading` | Header and tabs stay; table skeleton |
| `empty` | No money has moved on this account |
| `no-results` | Filters match nothing; offers to clear them |
| `error` | History request failed; header and tabs stay usable |
| `updating` | Previous rows stay visible and are marked as updating |

Success: Not applicable: read-only.

## Accessibility

- Direction is readable from the From and To columns, not from color

## Visual references

- Wireframes: [desktop wireframe](../wireframes/ACC-03-account-transaction-history-desktop.svg), [mobile wireframe](../wireframes/ACC-03-account-transaction-history-mobile.svg)
- High fidelity: [default-1440](../screenshots/ACC-03/default-1440.jpg), [default-390](../screenshots/ACC-03/default-390.jpg), [empty-1440](../screenshots/ACC-03/empty-1440.jpg), [error-1440](../screenshots/ACC-03/error-1440.jpg), [loading-1440](../screenshots/ACC-03/loading-1440.jpg), [no-results-1440](../screenshots/ACC-03/no-results-1440.jpg), [updating-1440](../screenshots/ACC-03/updating-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- The tab and API-22 are absent without transactions.view
- The holder-status reason above the tabs reads API-10 only with customers.view
- Closed accounts keep their history
- No edit or delete control exists
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
