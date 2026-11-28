# ACC-01 — Account list

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Accounts |
| Kind | page |
| Route or entry point | /accounts |
| Opens over | — |
| Required permissions | `accounts.view` |
| Default roles that qualify | System Administrator, Bank Manager, Bank Teller, Customer Service Officer, Auditor |
| Business rules | BR-ACC-01, BR-ACC-06, BR-RBAC-08 |
| API contracts | API-16 |
| Prototype | [open](../prototype/app.html#/ACC-01) |

## Purpose and entry

Find accounts and start account work.

Entry: Sidebar item Accounts or the breadcrumb of an account.

## Page anatomy

- Page header with Open account
- Filter bar: account number search, status, type, customer chip
- Account table (record list on narrow screens)
- Pagination

## Visual hierarchy

Account number and holder, then status and balance.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Filters in one row; balance right aligned in the last column. |
| Tablet (768–1023px) | Type and opened columns hide first. |
| Mobile (below 768px) | Filters behind a Filters button; records lead with number, status, and balance. |
| Wide and UltraWide (1920px and above) | All columns within the wide page width. |

## Components and tokens

- PageHeader
- FilterBar
- DataTable
- StatusBadge
- Money
- Pagination

Catalog sections: [application-shell](../component-catalog/application-shell.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [data-display](../component-catalog/data-display.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Account: id, accountNumber, customer (only with customers.view), accountType, balanceMinor, status, createdAt

## User actions

- Open account — accounts.create and customers.view — opens ACC-D1
- Open row — accounts.view — opens ACC-02
- Deposit, Withdraw, Transfer — matching transactions permission and accounts.view, active account — opens TXN-D1 to D3; the list has no customer status, so the server decides CUSTOMER_NOT_ACTIVE (Q-01)
- Freeze, Unfreeze, Close — accounts.freeze, unfreeze, close — opens ACC-D2 to D4 for the matching status

## Validation

- search is at most 100 characters

## Interaction

- Search (account number), status, type, customerId, sort (createdAt, accountNumber, balanceMinor), order, and page live in the URL
- A filter change returns to page 1 and keeps previous rows marked as updating
- The customerId filter arrives from links; there is no customer picker in the filter bar

## States

| State | Behaviour |
|---|---|
| `default` | First page, newest accounts first |
| `customer-filtered` | Filtered by one customer (customerId), shown as a removable chip |
| `loading` | Table skeleton below the filter bar |
| `empty` | No accounts exist; the open action needs accounts.create and customers.view |
| `no-results` | Search or filters match nothing; offers to clear them |
| `error` | List request failed; retry and request ID |
| `updating` | A filter changed: previous rows stay visible and are marked as updating |

Success: Not applicable: read-only list.

## Accessibility

- Sortable headers are buttons with aria-sort
- Row link name includes the number

## Visual references

- Wireframes: [desktop wireframe](../wireframes/ACC-01-account-list-desktop.svg), [mobile wireframe](../wireframes/ACC-01-account-list-mobile.svg)
- High fidelity: [customer-filtered-1440](../screenshots/ACC-01/customer-filtered-1440.jpg), [default-1440](../screenshots/ACC-01/default-1440.jpg), [default-390](../screenshots/ACC-01/default-390.jpg), [empty-1440](../screenshots/ACC-01/empty-1440.jpg), [error-1440](../screenshots/ACC-01/error-1440.jpg), [loading-1440](../screenshots/ACC-01/loading-1440.jpg), [no-results-1440](../screenshots/ACC-01/no-results-1440.jpg), [updating-1440](../screenshots/ACC-01/updating-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- The customer column is absent without customers.view
- No money action appears for a frozen or closed account
- No date filter is offered, because API-16 has none
- The largest balance (ILS 10,000,000.00) does not break the 320 px layout
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
