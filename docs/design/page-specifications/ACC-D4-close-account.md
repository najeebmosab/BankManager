# ACC-D4 — Close account

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Accounts |
| Kind | dialog |
| Route or entry point | dialog on /accounts/:id |
| Opens over | ACC-02 |
| Required permissions | `accounts.view` + `accounts.close` |
| Default roles that qualify | System Administrator, Bank Manager, Customer Service Officer |
| Business rules | BR-ACC-04, BR-ACC-05, BR-ACC-06, BR-ACC-07, BR-CON-03 |
| API contracts | API-21, API-10 |
| Prototype | [open](../prototype/app.html#/ACC-D4) |

## Purpose and entry

Permanently close an active account with a zero balance.

Entry: Close account permanently on account details or in a list row menu, offered only for active accounts.

## Page anatomy

- Title
- Server alert
- Account summary
- Consequence
- Footer

## Visual hierarchy

Which account, then the consequence, then the confirming action.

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
- Money
- Alert
- Button

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [financial-and-audit](../component-catalog/financial-and-audit.md), [data-display](../component-catalog/data-display.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Account: accountNumber, accountType, balanceMinor, status, customer when permitted

## User actions

- Close account permanently — accounts.close — sets status to closed and closedAt

## Validation

- Account status must be active
- Balance must be exactly 0

## Interaction

- No request body is sent
- Escape and overlay close the dialog except while the request runs
- On 409 or an unknown outcome the account is refetched and the dialog reflects the current state

## States

| State | Behaviour |
|---|---|
| `default` | Eligible account: permanence warning and confirmation |
| `blocked-balance` | ACCOUNT_BALANCE_NOT_ZERO or a known non-zero balance: explanation and permitted ways to empty it |
| `blocked-frozen` | Frozen account: must be unfrozen first; Unfreeze offered with permission |
| `invalid-transition` | Already closed; explained, no submit |
| `submitting` | Request in progress: controls disabled, the dialog cannot be dismissed |
| `concurrent` | CONCURRENT_MODIFICATION: nothing saved; the user reviews and tries again |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN: no resubmit control until the record is refetched |
| `outcome-checked` | Refetch shows no change, so resubmitting is offered (if it was saved, the dialog closes with a success toast) |

Success: Toast "Account closed", updated status and actions.

## Accessibility

- alertdialog with labelled title and description

## Visual references

- Wireframes: [desktop wireframe](../wireframes/ACC-D4-close-account-desktop.svg), [mobile wireframe](../wireframes/ACC-D4-close-account-mobile.svg)
- High fidelity: [blocked-balance-1440](../screenshots/ACC-D4/blocked-balance-1440.jpg), [blocked-frozen-1440](../screenshots/ACC-D4/blocked-frozen-1440.jpg), [concurrent-1440](../screenshots/ACC-D4/concurrent-1440.jpg), [default-1440](../screenshots/ACC-D4/default-1440.jpg), [default-390](../screenshots/ACC-D4/default-390.jpg), [invalid-transition-1440](../screenshots/ACC-D4/invalid-transition-1440.jpg), [outcome-checked-1440](../screenshots/ACC-D4/outcome-checked-1440.jpg), [outcome-unknown-1440](../screenshots/ACC-D4/outcome-unknown-1440.jpg), [submitting-1440](../screenshots/ACC-D4/submitting-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Customer status does not block this change
- A non-zero or frozen account shows the blocked view and no submit control
- The blocked view reads the holder status of this account only (API-10, with customers.view)
- The permanence warning is visible before confirmation
- A balance received after the dialog opened leads to the blocked view, not a silent failure
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
