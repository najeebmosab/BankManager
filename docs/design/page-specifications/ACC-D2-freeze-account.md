# ACC-D2 — Freeze account

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Accounts |
| Kind | dialog |
| Route or entry point | dialog on /accounts/:id |
| Opens over | ACC-02 |
| Required permissions | `accounts.view` + `accounts.freeze` |
| Default roles that qualify | System Administrator, Bank Manager, Customer Service Officer |
| Business rules | BR-ACC-03, BR-ACC-07, BR-CON-03 |
| API contracts | API-19 |
| Prototype | [open](../prototype/app.html#/ACC-D2) |

## Purpose and entry

Block every financial operation on an active account.

Entry: Freeze account on account details or in a list row menu, offered only for active accounts.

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

- Freeze account — accounts.freeze — sets status to frozen

## Validation

- Account status must be active

## Interaction

- No request body is sent
- Escape and overlay close the dialog except while the request runs
- On 409 or an unknown outcome the account is refetched and the dialog reflects the current state

## States

| State | Behaviour |
|---|---|
| `default` | Confirmation for an active account |
| `invalid-transition` | Account already frozen (no-op) or closed; explained, no submit |
| `submitting` | Request in progress: controls disabled, the dialog cannot be dismissed |
| `concurrent` | CONCURRENT_MODIFICATION: nothing saved; the user reviews and tries again |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN: no resubmit control until the record is refetched |
| `outcome-checked` | Refetch shows no change, so resubmitting is offered (if it was saved, the dialog closes with a success toast) |

Success: Toast "Account frozen", updated status and actions.

## Accessibility

- alertdialog with labelled title and description

## Visual references

- Wireframes: [desktop wireframe](../wireframes/ACC-D2-freeze-account-desktop.svg), [mobile wireframe](../wireframes/ACC-D2-freeze-account-mobile.svg)
- High fidelity: [concurrent-1440](../screenshots/ACC-D2/concurrent-1440.jpg), [default-1440](../screenshots/ACC-D2/default-1440.jpg), [default-390](../screenshots/ACC-D2/default-390.jpg), [invalid-transition-1440](../screenshots/ACC-D2/invalid-transition-1440.jpg), [outcome-checked-1440](../screenshots/ACC-D2/outcome-checked-1440.jpg), [outcome-unknown-1440](../screenshots/ACC-D2/outcome-unknown-1440.jpg), [submitting-1440](../screenshots/ACC-D2/submitting-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Customer status does not block this change
- A non-active account shows the explanation and no submit control
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
