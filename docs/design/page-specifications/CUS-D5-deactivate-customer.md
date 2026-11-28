# CUS-D5 — Deactivate customer

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Customers |
| Kind | dialog |
| Route or entry point | dialog on /customers/:id |
| Opens over | CUS-02 |
| Required permissions | `customers.view` + `customers.manageStatus` |
| Default roles that qualify | System Administrator, Bank Manager, Customer Service Officer |
| Business rules | BR-CUS-03, BR-CUS-04, BR-CON-02, BR-RBAC-08 |
| API contracts | API-13, API-14 |
| Prototype | [open](../prototype/app.html#/CUS-D5) |

## Purpose and entry

Make a customer with no open account inactive.

Entry: Deactivate customer on the profile or in a list row menu, offered only when allowed.

## Page anatomy

- Title
- Server alert
- Customer summary
- Consequence
- Footer

## Visual hierarchy

Who is affected, then the consequence, then the confirming action.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Small confirmation dialog. |
| Tablet (768–1023px) | Same as desktop. |
| Mobile (below 768px) | Bottom sheet with a reachable footer. |
| Wide and UltraWide (1920px and above) | Same dialog size, centered. |

## Components and tokens

- AlertDialog
- Subject
- StatusBadge
- Alert
- Button

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [financial-and-audit](../component-catalog/financial-and-audit.md), [data-display](../component-catalog/data-display.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Customer: names, customerNumber, status
- Account (only with accounts.view): accountNumber, status, balanceMinor

## User actions

- Deactivate customer — customers.manageStatus — sets status to inactive

## Validation

- Allowed only from: active

## Interaction

- Escape and overlay close the dialog except while the request runs
- Focus returns to the control that opened the dialog
- On 409 or an unknown outcome the customer is refetched and the dialog reflects the current status
- The blocked view appears when the server rejects the request; open accounts are then fetched only with accounts.view

## States

| State | Behaviour |
|---|---|
| `default` | Confirmation of an allowed transition |
| `blocked-open-accounts` | CUSTOMER_HAS_OPEN_ACCOUNTS; open accounts are listed when the role has accounts.view |
| `blocked-no-account-access` | Same rejection for a role without accounts.view: no list and no account data |
| `invalid-transition` | Suspended to inactive is not allowed; explains reactivating first |
| `submitting` | Request in progress: controls disabled, the dialog cannot be dismissed |
| `concurrent` | CONCURRENT_MODIFICATION: nothing saved; the user reviews and tries again |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN: no resubmit control until the record is refetched |
| `outcome-checked` | Refetch shows no change, so resubmitting is offered (if it was saved, the dialog closes with a success toast) |

Success: Toast "Customer deactivated", updated status badge and actions.

## Accessibility

- alertdialog with labelled title and description; status uses icon and text

## Visual references

- Wireframes: [desktop wireframe](../wireframes/CUS-D5-deactivate-customer-desktop.svg), [mobile wireframe](../wireframes/CUS-D5-deactivate-customer-mobile.svg)
- High fidelity: [blocked-no-account-access-1440](../screenshots/CUS-D5/blocked-no-account-access-1440.jpg), [blocked-open-accounts-1440](../screenshots/CUS-D5/blocked-open-accounts-1440.jpg), [concurrent-1440](../screenshots/CUS-D5/concurrent-1440.jpg), [default-1440](../screenshots/CUS-D5/default-1440.jpg), [default-390](../screenshots/CUS-D5/default-390.jpg), [invalid-transition-1440](../screenshots/CUS-D5/invalid-transition-1440.jpg), [outcome-checked-1440](../screenshots/CUS-D5/outcome-checked-1440.jpg), [outcome-unknown-1440](../screenshots/CUS-D5/outcome-unknown-1440.jpg), [submitting-1440](../screenshots/CUS-D5/submitting-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- The request sends only the target status
- A disallowed or no-op transition is explained and has no submit control
- With an active or frozen account the status does not change and the blocked view is shown
- Account numbers and balances are shown only with accounts.view
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
