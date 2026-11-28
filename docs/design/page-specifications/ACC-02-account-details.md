# ACC-02 — Account details

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Accounts |
| Kind | page |
| Route or entry point | /accounts/:id |
| Opens over | — |
| Required permissions | `accounts.view` |
| Default roles that qualify | System Administrator, Bank Manager, Bank Teller, Customer Service Officer, Auditor |
| Business rules | BR-ACC-05, BR-ACC-06, BR-ACC-07, BR-CUS-05, BR-FIN-03, BR-RBAC-08 |
| API contracts | API-17, API-10 |
| Prototype | [open](../prototype/app.html#/ACC-02) |

## Purpose and entry

See the balance and status of one account and act on it.

Entry: A row of the account list, a customer profile, or a transaction.

## Page anatomy

- Back link and header: account number, status, type, lifecycle actions
- Reason banner when money actions are unavailable
- Section tabs
- Balance card with money actions
- Account information card
- Account holder card (customers.view)

## Visual hierarchy

Account number and status, then balance, then actions and information.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Header and actions, tabs, balance and information beside the account holder. |
| Tablet (768–1023px) | Single column: balance, information, holder. |
| Mobile (below 768px) | Actions fill the width; balance stays first; the amount scales to its card. |
| Wide and UltraWide (1920px and above) | Content keeps a readable width. |

## Components and tokens

- PageHeader
- StatusBadge
- Alert
- Tabs
- Card
- Money
- Details

Catalog sections: [application-shell](../component-catalog/application-shell.md), [data-display](../component-catalog/data-display.md), [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Account: all DTO fields
- Customer status from API-10, only with customers.view

## User actions

- Deposit, Withdraw, Transfer — matching transactions permission and accounts.view, active account and active customer — opens TXN-D1 to D3 with the account preselected
- Freeze — accounts.freeze, active account — opens ACC-D2
- Unfreeze — accounts.unfreeze, frozen account — opens ACC-D3
- Close account — accounts.close, active account — opens ACC-D4
- Open customer — customers.view — opens CUS-02

## Validation

No input is accepted.

## Interaction

- Unavailable money actions are replaced by a text reason, not by silent disabled buttons
- Freeze, unfreeze, and close do not depend on customer status
- Without customers.view the holder status is unknown: money actions are offered and the server decides

## States

| State | Behaviour |
|---|---|
| `default` | Active account of an active customer with permitted actions |
| `long-content` | Longest customer name and the maximum balance |
| `loading` | Detail skeleton |
| `error` | Request failed; retry and request ID |
| `not-found` | ACCOUNT_NOT_FOUND with a link back to the list |

Success: Not applicable: read-only. Dialog successes refresh balance and status.

## Accessibility

- Balance has a visible heading and currency text
- Reasons are readable text next to where the actions would be

## Visual references

- Wireframes: [desktop wireframe](../wireframes/ACC-02-account-details-desktop.svg), [mobile wireframe](../wireframes/ACC-02-account-details-mobile.svg)
- High fidelity: [default-1440](../screenshots/ACC-02/default-1440.jpg), [default-390](../screenshots/ACC-02/default-390.jpg), [error-1440](../screenshots/ACC-02/error-1440.jpg), [loading-1440](../screenshots/ACC-02/loading-1440.jpg), [long-content-1440](../screenshots/ACC-02/long-content-1440.jpg), [not-found-1440](../screenshots/ACC-02/not-found-1440.jpg)
- Every viewport: [320x568](../responsive-layouts/captures/ACC-02/320x568.jpg), [360x800](../responsive-layouts/captures/ACC-02/360x800.jpg), [375x667](../responsive-layouts/captures/ACC-02/375x667.jpg), [390x844](../responsive-layouts/captures/ACC-02/390x844.jpg), [414x896](../responsive-layouts/captures/ACC-02/414x896.jpg), [430x932](../responsive-layouts/captures/ACC-02/430x932.jpg), [480x854](../responsive-layouts/captures/ACC-02/480x854.jpg), [600x960](../responsive-layouts/captures/ACC-02/600x960.jpg), [640x900](../responsive-layouts/captures/ACC-02/640x900.jpg), [768x1024](../responsive-layouts/captures/ACC-02/768x1024.jpg), [820x1180](../responsive-layouts/captures/ACC-02/820x1180.jpg), [1024x768](../responsive-layouts/captures/ACC-02/1024x768.jpg), [1280x720](../responsive-layouts/captures/ACC-02/1280x720.jpg), [1366x768](../responsive-layouts/captures/ACC-02/1366x768.jpg), [1440x900](../responsive-layouts/captures/ACC-02/1440x900.jpg), [1536x864](../responsive-layouts/captures/ACC-02/1536x864.jpg), [1920x1080](../responsive-layouts/captures/ACC-02/1920x1080.jpg), [2560x1440](../responsive-layouts/captures/ACC-02/2560x1440.jpg), [3440x1440](../responsive-layouts/captures/ACC-02/3440x1440.jpg), [3840x2160](../responsive-layouts/captures/ACC-02/3840x2160.jpg)

## Implementation acceptance criteria

- No control edits a balance
- Money actions appear only for an active account, and for an active customer whenever its status is known (customers.view)
- The history tab is absent without transactions.view
- No customer data is shown or requested without customers.view
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
