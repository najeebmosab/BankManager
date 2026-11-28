# DSH-01 — Overview

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Dashboard |
| Kind | page |
| Route or entry point | / |
| Opens over | — |
| Required permissions | `dashboard.view` |
| Default roles that qualify | System Administrator, Bank Manager, Bank Teller, Customer Service Officer, Auditor |
| Business rules | BR-RPT-01, BR-RPT-02, BR-RPT-03, BR-RPT-05, BR-RPT-06, BR-FIN-01 |
| API contracts | API-40, API-41, API-42 |
| Prototype | [open](../prototype/app.html#/DSH-01) |

## Purpose and entry

Show the current position and today’s activity, limited to what the role may see.

Entry: Landing page after sign-in with dashboard.view, or the Overview navigation item.

## Page anatomy

- Page header with the load time
- Quick actions
- Current figures: total balances, customers, active accounts
- Today: deposits, withdrawals, transfers (separate)
- Activity chart with 7, 30, and 90 day range, and its data table
- Customers by status
- Recent transactions with a link to all

## Visual hierarchy

Total balances and current figures, then today, then trend and recent records.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Three figure cards per row; chart with the status card beside it when the content is wide enough; full-width recent table. |
| Tablet (768–1023px) | Cards wrap; chart and status card stack; lower-priority table columns hide. |
| Mobile (below 768px) | One column; quick actions wrap; recent transactions become records. |
| Wide and UltraWide (1920px and above) | Content grows to the wide maximum; chart takes two thirds beside the status card. |

## Components and tokens

- PageHeader
- QuickActions
- StatCard
- ActivityChart
- Distribution
- DataTable
- TransactionBadge
- Skeleton
- ErrorState
- EmptyState

Catalog sections: [application-shell](../component-catalog/application-shell.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md), [data-display](../component-catalog/data-display.md), [feedback-and-overlays](../component-catalog/feedback-and-overlays.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Summary: totalBalanceMinor, customers.total and byStatus, activeAccounts, today.deposits/withdrawals/transfers (count, amountMinor); each field optional.
- Activity: one entry per business date with deposits, withdrawals, transfers.
- Recent: Transaction[] (limit 10): number, type, source, destination, amountMinor, createdAt, performedBy.

## User actions

- Deposit — transactions.deposit and accounts.view — opens the deposit dialog
- Withdraw — transactions.withdraw and accounts.view — opens the withdrawal dialog
- Transfer — transactions.transfer and accounts.view — opens the transfer dialog
- New customer — customers.create — opens the add-customer dialog
- Open account — accounts.create and customers.view — opens the open-account dialog
- Choose range — transactions.view — reloads the series for 7, 30, or 90 days
- Open a recent transaction — transactions.view — opens its details
- View all transactions — transactions.view — opens the list

## Validation

- The range is one of 7, 30, 90; any other value falls back to 30.

## Interaction

- Summary, activity, and recent transactions load and fail independently.
- The range lives in the URL.
- Blocks enter with a short stagger; reduced motion removes it.
- After a completed transaction the figures are refetched.

## States

| State | Behaviour |
|---|---|
| `default` | All permitted elements from stored data. |
| `loading` | Skeletons shaped like the permitted elements. |
| `empty` | No records: zero figures and explained empty chart and list. |
| `error` | Nothing could be loaded: retry and request ID. |
| `partial-error` | The activity series failed; the other elements stay usable. |
| `out-of-range` | AGGREGATE_OUT_OF_RANGE on the summary: no figure is shown or approximated. |
| `proposed-distribution` | PROPOSED only: account distribution is not provided by API-40 to API-42. |

Success: Not applicable: read-only; dialogs report their own result.

## Accessibility

- The chart is paired with a data table and series differ by pattern as well as colour.
- The current range is exposed with aria-current.
- Quick actions are a labelled navigation group.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/DSH-01-overview-desktop.svg), [mobile wireframe](../wireframes/DSH-01-overview-mobile.svg)
- High fidelity: [default-1440](../screenshots/DSH-01/default-1440.jpg), [default-390](../screenshots/DSH-01/default-390.jpg), [empty-1440](../screenshots/DSH-01/empty-1440.jpg), [error-1440](../screenshots/DSH-01/error-1440.jpg), [loading-1440](../screenshots/DSH-01/loading-1440.jpg), [out-of-range-1440](../screenshots/DSH-01/out-of-range-1440.jpg), [partial-error-1440](../screenshots/DSH-01/partial-error-1440.jpg), [proposed-distribution-1440](../screenshots/DSH-01/proposed-distribution-1440.jpg)
- Every viewport: [320x568](../responsive-layouts/captures/DSH-01/320x568.jpg), [360x800](../responsive-layouts/captures/DSH-01/360x800.jpg), [375x667](../responsive-layouts/captures/DSH-01/375x667.jpg), [390x844](../responsive-layouts/captures/DSH-01/390x844.jpg), [414x896](../responsive-layouts/captures/DSH-01/414x896.jpg), [430x932](../responsive-layouts/captures/DSH-01/430x932.jpg), [480x854](../responsive-layouts/captures/DSH-01/480x854.jpg), [600x960](../responsive-layouts/captures/DSH-01/600x960.jpg), [640x900](../responsive-layouts/captures/DSH-01/640x900.jpg), [768x1024](../responsive-layouts/captures/DSH-01/768x1024.jpg), [820x1180](../responsive-layouts/captures/DSH-01/820x1180.jpg), [1024x768](../responsive-layouts/captures/DSH-01/1024x768.jpg), [1280x720](../responsive-layouts/captures/DSH-01/1280x720.jpg), [1366x768](../responsive-layouts/captures/DSH-01/1366x768.jpg), [1440x900](../responsive-layouts/captures/DSH-01/1440x900.jpg), [1536x864](../responsive-layouts/captures/DSH-01/1536x864.jpg), [1920x1080](../responsive-layouts/captures/DSH-01/1920x1080.jpg), [2560x1440](../responsive-layouts/captures/DSH-01/2560x1440.jpg), [3440x1440](../responsive-layouts/captures/DSH-01/3440x1440.jpg), [3840x2160](../responsive-layouts/captures/DSH-01/3840x2160.jpg)

## Implementation acceptance criteria

- Each element appears only with its BR-RPT-05 permission and the grid reflows without gaps.
- Without transactions.view neither the activity nor the recent request is sent.
- Transfers are never added to deposits or withdrawals.
- No figure is hard-coded; all derive from API responses.
- Account distribution is not shown unless it is approved and added to the API.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
