# ACC-D1 — Open account

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Accounts |
| Kind | dialog |
| Route or entry point | dialog on /accounts or /customers/:id |
| Opens over | ACC-01 |
| Required permissions | `accounts.create` + `customers.view` |
| Default roles that qualify | System Administrator, Bank Manager, Customer Service Officer |
| Business rules | BR-ID-01, BR-ACC-01, BR-ACC-02, BR-CON-02 |
| API contracts | API-09, API-14, API-18 |
| Prototype | [open](../prototype/app.html#/ACC-D1) |

## Purpose and entry

Open a current or savings account for an active customer.

Entry: Open account on the account list or on the accounts tab of an active customer.

## Page anatomy

- Title and description
- Server alert
- Customer search and selection, or the fixed customer
- Account type
- Footer

## Visual hierarchy

Customer first, then type, then Open account.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Medium dialog, one column. |
| Tablet (768–1023px) | Same as desktop. |
| Mobile (below 768px) | Bottom sheet with scrolling body and reachable footer. |
| Wide and UltraWide (1920px and above) | Same dialog size, centered. |

## Components and tokens

- Dialog
- FormField
- Select
- Subject
- Alert
- Button

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [financial-and-audit](../component-catalog/financial-and-audit.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Customer search: API-09 with status=active; CustomerSummary fields
- Request: customerId, accountType

## User actions

- Open account — accounts.create and customers.view — creates the account and opens ACC-02

## Validation

- Customer is required and must be active
- Account type is required: current or savings
- No balance, currency, number, or status is ever sent

## Interaction

- Search is debounced, never placed in the URL, and filters the customer list
- Match count is announced
- Closing a dirty form asks for confirmation
- After an unknown outcome the customer accounts are refetched before sending again

## States

| State | Behaviour |
|---|---|
| `default` | Customer search and selection, then account type |
| `preselected` | Opened from a customer profile: the customer is fixed |
| `no-matches` | Search finds no active customer |
| `customer-not-active` | CUSTOMER_NOT_ACTIVE: the customer was suspended or deactivated; choose another |
| `customer-not-found` | CUSTOMER_NOT_FOUND: search again |
| `submitting` | Request in progress: controls disabled, the dialog cannot be dismissed |
| `concurrent` | CONCURRENT_MODIFICATION: nothing saved; the user reviews and tries again |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN: no resubmit control until the record is refetched |
| `outcome-checked` | Refetch shows no change, so resubmitting is offered (if it was saved, the dialog closes with a success toast) |
| `server-error` | Request failed (also IDENTIFIER_GENERATION_FAILED); input kept |

Success: Toast with the zero balance and the new account details.

## Accessibility

- Search and selection are separately labelled native controls

## Visual references

- Wireframes: [desktop wireframe](../wireframes/ACC-D1-open-account-desktop.svg), [mobile wireframe](../wireframes/ACC-D1-open-account-mobile.svg)
- High fidelity: [concurrent-1440](../screenshots/ACC-D1/concurrent-1440.jpg), [customer-not-active-1440](../screenshots/ACC-D1/customer-not-active-1440.jpg), [customer-not-found-1440](../screenshots/ACC-D1/customer-not-found-1440.jpg), [default-1440](../screenshots/ACC-D1/default-1440.jpg), [default-390](../screenshots/ACC-D1/default-390.jpg), [no-matches-1440](../screenshots/ACC-D1/no-matches-1440.jpg), [outcome-checked-1440](../screenshots/ACC-D1/outcome-checked-1440.jpg), [outcome-unknown-1440](../screenshots/ACC-D1/outcome-unknown-1440.jpg), [preselected-1440](../screenshots/ACC-D1/preselected-1440.jpg), [server-error-1440](../screenshots/ACC-D1/server-error-1440.jpg), [submitting-1440](../screenshots/ACC-D1/submitting-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Only active customers can be selected
- CUSTOMER_NOT_ACTIVE and CUSTOMER_NOT_FOUND keep the dialog open with a message
- The new account shows a balance of 0
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
