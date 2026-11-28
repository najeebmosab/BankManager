# CUS-04 — Customer profile: transactions

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Customers |
| Kind | page |
| Route or entry point | /customers/:id?section=transactions |
| Opens over | — |
| Required permissions | `customers.view` + `transactions.view` |
| Default roles that qualify | System Administrator, Bank Manager, Bank Teller, Customer Service Officer, Auditor |
| Business rules | BR-RBAC-08, BR-FIN-08 |
| API contracts | API-10, API-15 |
| Prototype | [open](../prototype/app.html#/CUS-04) |

## Purpose and entry

Review every transaction that touched an account of this customer.

Entry: The Transactions tab of the customer profile.

## Page anatomy

- Profile header and tabs
- Type and date filters
- Transaction table
- Pagination

## Visual hierarchy

Type and amount first, then accounts, performer, and date.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Header and actions, tabs, then the section content. |
| Tablet (768–1023px) | Actions wrap under the name; tabs wrap if needed. |
| Mobile (below 768px) | Actions fill the width; tabs wrap to two lines; tables become record lists. |
| Wide and UltraWide (1920px and above) | Content keeps a readable width and does not stretch values apart. |

## Components and tokens

- Tabs
- FilterBar
- DataTable
- StatusBadge
- Money
- Pagination

Catalog sections: [actions-and-navigation](../component-catalog/actions-and-navigation.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [data-display](../component-catalog/data-display.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Transaction: id, transactionNumber, type, source, destination, amountMinor, performedBy, createdAt

## User actions

- Open row — transactions.view — opens TXN-02
- Account number link — accounts.view — opens ACC-02

## Validation

- from and to are Asia/Jerusalem business dates with from not after to

## Interaction

- A tab is present only when the role holds all its permissions; a hidden section sends no request
- Type, dates, sort (createdAt, amountMinor), and page live in the URL; filter changes return to page 1

## States

| State | Behaviour |
|---|---|
| `default` | First page of transactions |
| `loading` | Header and tabs stay; the section shows a table skeleton |
| `empty` | This customer has no transactions |
| `no-results` | Filters match nothing; offers to clear them |
| `error` | Section request failed; header and tabs stay usable |
| `updating` | Previous rows stay visible and are marked as updating |

Success: Not applicable: read-only.

## Accessibility

- Amount column is right aligned and each type has icon and text

## Visual references

- Wireframes: [desktop wireframe](../wireframes/CUS-04-customer-profile-transactions-desktop.svg), [mobile wireframe](../wireframes/CUS-04-customer-profile-transactions-mobile.svg)
- High fidelity: [default-1440](../screenshots/CUS-04/default-1440.jpg), [default-390](../screenshots/CUS-04/default-390.jpg), [empty-1440](../screenshots/CUS-04/empty-1440.jpg), [error-1440](../screenshots/CUS-04/error-1440.jpg), [loading-1440](../screenshots/CUS-04/loading-1440.jpg), [no-results-1440](../screenshots/CUS-04/no-results-1440.jpg), [updating-1440](../screenshots/CUS-04/updating-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- The tab and API-15 are absent without transactions.view
- Account numbers are plain text without accounts.view
- No edit or delete control exists
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
