# CUS-03 — Customer profile: accounts

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Customers |
| Kind | page |
| Route or entry point | /customers/:id?section=accounts |
| Opens over | — |
| Required permissions | `customers.view` + `accounts.view` |
| Default roles that qualify | System Administrator, Bank Manager, Bank Teller, Customer Service Officer, Auditor |
| Business rules | BR-ACC-01, BR-ACC-02, BR-CUS-05, BR-RBAC-08 |
| API contracts | API-10, API-14 |
| Prototype | [open](../prototype/app.html#/CUS-03) |

## Purpose and entry

See the accounts of one customer and open a new one.

Entry: The Accounts tab of the customer profile.

## Page anatomy

- Profile header and tabs
- Open account action or the reason it is unavailable
- Status filter
- Accounts table
- Pagination

## Visual hierarchy

Account number and balance first, then status.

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

- Account: id, accountNumber, accountType, balanceMinor, status, createdAt

## User actions

- Open account — accounts.create with customers.view, active customer — opens ACC-D1 with the customer preselected
- Open row — accounts.view — opens ACC-02

## Validation

No input is accepted.

## Interaction

- A tab is present only when the role holds all its permissions; a hidden section sends no request
- Status filter, sort (createdAt only), and page live in the URL; filter changes return to page 1

## States

| State | Behaviour |
|---|---|
| `default` | First page of accounts |
| `loading` | Header and tabs stay; the section shows a table skeleton |
| `empty` | This customer has no accounts |
| `no-results` | Filters match nothing; offers to clear them |
| `error` | Section request failed; header and tabs stay usable |
| `updating` | Previous rows stay visible and are marked as updating |

Success: Not applicable: read-only. A new account appears after ACC-D1.

## Accessibility

- Table caption names the customer

## Visual references

- Wireframes: [desktop wireframe](../wireframes/CUS-03-customer-profile-accounts-desktop.svg), [mobile wireframe](../wireframes/CUS-03-customer-profile-accounts-mobile.svg)
- High fidelity: [default-1440](../screenshots/CUS-03/default-1440.jpg), [default-390](../screenshots/CUS-03/default-390.jpg), [empty-1440](../screenshots/CUS-03/empty-1440.jpg), [error-1440](../screenshots/CUS-03/error-1440.jpg), [loading-1440](../screenshots/CUS-03/loading-1440.jpg), [no-results-1440](../screenshots/CUS-03/no-results-1440.jpg), [updating-1440](../screenshots/CUS-03/updating-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- The tab and API-14 are absent without accounts.view
- Open account is never offered for a suspended or inactive customer, and the reason is shown in text
- Balances are formatted from integer agorot
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
