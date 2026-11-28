# TXN-01 — Transactions list

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Transactions |
| Kind | page |
| Route or entry point | /transactions |
| Opens over | — |
| Required permissions | `transactions.view` |
| Default roles that qualify | System Administrator, Bank Manager, Bank Teller, Customer Service Officer, Auditor |
| Business rules | BR-FIN-08, BR-RBAC-08, BR-IDM-07 |
| API contracts | API-23 |
| Prototype | [open](../prototype/app.html#/TXN-01) |

## Purpose and entry

Find and review financial records, and start a permitted financial operation.

Entry: Sidebar “Transactions”; dashboard recent transactions.

## Page anatomy

- Page header with Deposit, Withdraw, Transfer
- Shell warning above the page while an operation is unresolved
- Search, type and date filters, active filter chips
- Table or record list
- Pagination

## Visual hierarchy

Operation buttons, then amount and type in each row, then accounts, employee, and time.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | All seven columns from 80rem of table width; Employee hides below it, Source and Destination below 62rem. |
| Tablet (768–1023px) | Number, type, amount, date; hidden values are in the details dialog opened from the row. |
| Mobile (below 768px) | Record list showing every column as labelled values; filters behind a Filters button; actions fill the width. |
| Wide and UltraWide (1920px and above) | Content width capped at 112rem and centered. |

## Components and tokens

- PageHeader
- Alert
- FilterBar
- DateRange
- DataTable
- StatusBadge
- Pagination
- EmptyState
- ErrorState
- LoadingSkeleton

Catalog sections: [application-shell](../component-catalog/application-shell.md), [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [data-display](../component-catalog/data-display.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Transaction: transactionNumber, type, source, destination, amountMinor, performedBy, createdAt

## User actions

- Deposit — transactions.deposit + accounts.view — opens TXN-D1
- Withdraw — transactions.withdraw + accounts.view — opens TXN-D2
- Transfer — transactions.transfer + accounts.view — opens TXN-D3
- Open a row — transactions.view — opens TXN-02

## Validation

- Search at most 100 characters
- From must not be after To (BR-RPT-03)

## Interaction

- Search is debounced about 300 ms; any filter change returns to page 1
- Sort buttons only on Amount and Date (API allowlist); aria-sort reflects the state
- Filters, sort, and page live in the URL
- Table updates are not animated

## States

| State | Behaviour |
|---|---|
| `default` | Page of 20 transactions, newest first. |
| `loading` | Table skeleton matching the final rows. |
| `empty` | No transaction exists yet; offers the permitted operation. |
| `no-results` | Search or filters match nothing; offers to clear them. |
| `error` | Retryable load failure with request ID. |
| `updating` | Filters changed: previous rows stay visible and are marked as updating. |
| `unresolved` | The signed-in employee has an unresolved operation; the shell warning above the page links to recovery. |

Success: Not applicable: read-only list.

## Accessibility

- The row number is a link naming the transaction
- Amounts are right-aligned with tabular figures
- Type uses icon and text, never colour alone

## Visual references

- Wireframes: [desktop wireframe](../wireframes/TXN-01-transactions-list-desktop.svg), [mobile wireframe](../wireframes/TXN-01-transactions-list-mobile.svg)
- High fidelity: [default-1440](../screenshots/TXN-01/default-1440.jpg), [default-390-touch](../screenshots/TXN-01/default-390-touch.jpg), [default-390](../screenshots/TXN-01/default-390.jpg), [empty-1440](../screenshots/TXN-01/empty-1440.jpg), [empty-390-touch](../screenshots/TXN-01/empty-390-touch.jpg), [error-1440](../screenshots/TXN-01/error-1440.jpg), [error-390-touch](../screenshots/TXN-01/error-390-touch.jpg), [loading-1440](../screenshots/TXN-01/loading-1440.jpg), [loading-390-touch](../screenshots/TXN-01/loading-390-touch.jpg), [no-results-1440](../screenshots/TXN-01/no-results-1440.jpg), [no-results-390-touch](../screenshots/TXN-01/no-results-390-touch.jpg), [unresolved-1440](../screenshots/TXN-01/unresolved-1440.jpg), [unresolved-390-touch](../screenshots/TXN-01/unresolved-390-touch.jpg), [updating-1440](../screenshots/TXN-01/updating-1440.jpg), [updating-390-touch](../screenshots/TXN-01/updating-390-touch.jpg)
- Every viewport: [320x568](../responsive-layouts/captures/TXN-01/320x568.jpg), [360x800](../responsive-layouts/captures/TXN-01/360x800.jpg), [375x667](../responsive-layouts/captures/TXN-01/375x667.jpg), [390x844](../responsive-layouts/captures/TXN-01/390x844.jpg), [414x896](../responsive-layouts/captures/TXN-01/414x896.jpg), [430x932](../responsive-layouts/captures/TXN-01/430x932.jpg), [480x854](../responsive-layouts/captures/TXN-01/480x854.jpg), [600x960](../responsive-layouts/captures/TXN-01/600x960.jpg), [640x900](../responsive-layouts/captures/TXN-01/640x900.jpg), [768x1024](../responsive-layouts/captures/TXN-01/768x1024.jpg), [820x1180](../responsive-layouts/captures/TXN-01/820x1180.jpg), [1024x768](../responsive-layouts/captures/TXN-01/1024x768.jpg), [1280x720](../responsive-layouts/captures/TXN-01/1280x720.jpg), [1366x768](../responsive-layouts/captures/TXN-01/1366x768.jpg), [1440x900](../responsive-layouts/captures/TXN-01/1440x900.jpg), [1536x864](../responsive-layouts/captures/TXN-01/1536x864.jpg), [1920x1080](../responsive-layouts/captures/TXN-01/1920x1080.jpg), [2560x1440](../responsive-layouts/captures/TXN-01/2560x1440.jpg), [3440x1440](../responsive-layouts/captures/TXN-01/3440x1440.jpg), [3840x2160](../responsive-layouts/captures/TXN-01/3840x2160.jpg)

## Implementation acceptance criteria

- Operation buttons are absent without both permissions
- No edit or delete control exists
- At 320px every column value remains readable without page scrolling
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
