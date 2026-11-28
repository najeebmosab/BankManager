# ACC-04 — Account unavailable-state explanations

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Accounts |
| Kind | state |
| Route or entry point | on /accounts/:id |
| Opens over | — |
| Required permissions | `accounts.view` |
| Default roles that qualify | System Administrator, Bank Manager, Bank Teller, Customer Service Officer, Auditor |
| Business rules | BR-ACC-03, BR-ACC-04, BR-ACC-05, BR-ACC-07, BR-CUS-05 |
| API contracts | API-17, API-10 |
| Prototype | [open](../prototype/app.html#/ACC-04) |

## Purpose and entry

Explain why money or lifecycle actions are unavailable on an account.

Entry: Opening a frozen or closed account, or an account of a non-active customer.

## Page anatomy

- Header with status and the still-allowed lifecycle actions
- Reason banner
- Balance card with a one-line reason in place of money actions
- Information and holder cards

## Visual hierarchy

Status and reason before balance.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Header and actions, tabs, balance and information beside the account holder. |
| Tablet (768–1023px) | Single column: balance, information, holder. |
| Mobile (below 768px) | Actions fill the width; balance stays first; the amount scales to its card. |
| Wide and UltraWide (1920px and above) | Content keeps a readable width. |

## Components and tokens

- Alert
- StatusBadge
- Card
- Money
- Details

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [data-display](../component-catalog/data-display.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Account.status, closedAt; customer status with customers.view

## User actions

- Unfreeze — accounts.unfreeze, frozen account — opens ACC-D3
- Freeze and Close — their permissions, active account of any customer status

## Validation

No input is accepted.

## Interaction

- Reason priority: account status first, then customer status
- Roles without any transactions action permission see no money line

## States

| State | Behaviour |
|---|---|
| `frozen` | Banner and text replace money actions; unfreeze offered with permission |
| `closed` | Permanent: no actions at all, closing date shown, history kept |
| `customer-suspended` | Holder suspended (known only with customers.view): money actions replaced by the reason; lifecycle actions remain |
| `customer-inactive` | Holder inactive (known only with customers.view): same treatment as suspended |

Success: Not applicable: explanatory state.

## Accessibility

- Reason is text with an icon, never color alone

## Visual references

- Wireframes: [desktop wireframe](../wireframes/ACC-04-account-unavailable-state-explanations-desktop.svg), [mobile wireframe](../wireframes/ACC-04-account-unavailable-state-explanations-mobile.svg)
- High fidelity: [closed-1440](../screenshots/ACC-04/closed-1440.jpg), [customer-inactive-1440](../screenshots/ACC-04/customer-inactive-1440.jpg), [customer-suspended-1440](../screenshots/ACC-04/customer-suspended-1440.jpg), [default-1440](../screenshots/ACC-04/default-1440.jpg), [default-390](../screenshots/ACC-04/default-390.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Each unavailable case shows a text reason
- A closed account offers no action
- A frozen account does not offer Close and says it must be unfrozen first
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
