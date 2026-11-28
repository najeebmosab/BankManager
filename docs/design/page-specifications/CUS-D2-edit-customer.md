# CUS-D2 — Edit customer

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Customers |
| Kind | dialog |
| Route or entry point | dialog on /customers/:id |
| Opens over | CUS-02 |
| Required permissions | `customers.view` + `customers.update` |
| Default roles that qualify | System Administrator, Bank Manager, Customer Service Officer |
| Business rules | BR-CUS-02, BR-AUD-03 |
| API contracts | API-10, API-12 |
| Prototype | [open](../prototype/app.html#/CUS-D2) |

## Purpose and entry

Correct or update customer information.

Entry: Edit on the profile or in a list row menu.

## Page anatomy

- Title with name and number
- Server alert
- Error summary
- Form
- Footer

## Visual hierarchy

Whose record is edited, then the fields, then Save changes.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Medium dialog; fields in two columns, address full width. |
| Tablet (768–1023px) | Same as desktop. |
| Mobile (below 768px) | Bottom sheet with one column, scrolling body, footer always reachable. |
| Wide and UltraWide (1920px and above) | Same dialog size, centered. |

## Components and tokens

- Dialog
- FormField
- ErrorSummary
- Alert
- Button

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Customer detail form for prefill; request holds changed fields only

## User actions

- Save changes — customers.update — updates the record and closes

## Validation

- First and last name: required, 1 to 50 characters
- National ID: required, exactly 9 digits, unique
- Date of birth: required, real date in the past, not more than 120 years ago
- Email: required, valid, at most 254 characters
- Phone: required, 7 to 15 digits with optional leading +
- Address: required, 1 to 200 characters

## Interaction

- The record is fetched before editing (the list form has no full national ID)
- Saving with no change sends nothing and says so
- Closing a dirty form asks for confirmation
- On CONCURRENT_MODIFICATION or an unknown outcome the record is refetched before sending again

## States

| State | Behaviour |
|---|---|
| `default` | Form filled with the current record |
| `loading` | Record is being fetched before the form is shown |
| `load-error` | Record could not be fetched; retry |
| `validation-errors` | Inline messages and an error summary; focus goes to the first error |
| `duplicate-national-id` | DUPLICATE_NATIONAL_ID shown on the national ID field; other input is kept |
| `submitting` | Request in progress: controls disabled, the dialog cannot be dismissed |
| `concurrent` | CONCURRENT_MODIFICATION: nothing saved; the user reviews and tries again |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN: no resubmit control until the record is refetched |
| `outcome-checked` | Refetch shows no change, so resubmitting is offered (if it was saved, the dialog closes with a success toast) |
| `server-error` | Request failed (for create also IDENTIFIER_GENERATION_FAILED); input kept |

Success: Toast "Customer updated" and refreshed profile or row.

## Accessibility

- Errors are linked to fields with aria-describedby and aria-invalid
- Server alerts are announced; the error summary lists every problem

## Visual references

- Wireframes: [desktop wireframe](../wireframes/CUS-D2-edit-customer-desktop.svg), [mobile wireframe](../wireframes/CUS-D2-edit-customer-mobile.svg)
- High fidelity: [concurrent-1440](../screenshots/CUS-D2/concurrent-1440.jpg), [default-1440](../screenshots/CUS-D2/default-1440.jpg), [default-390](../screenshots/CUS-D2/default-390.jpg), [duplicate-national-id-1440](../screenshots/CUS-D2/duplicate-national-id-1440.jpg), [load-error-1440](../screenshots/CUS-D2/load-error-1440.jpg), [loading-1440](../screenshots/CUS-D2/loading-1440.jpg), [outcome-checked-1440](../screenshots/CUS-D2/outcome-checked-1440.jpg), [outcome-unknown-1440](../screenshots/CUS-D2/outcome-unknown-1440.jpg), [server-error-1440](../screenshots/CUS-D2/server-error-1440.jpg), [submitting-1440](../screenshots/CUS-D2/submitting-1440.jpg), [validation-errors-1440](../screenshots/CUS-D2/validation-errors-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Only changed fields are sent, and never customerNumber or status
- A duplicate national ID is shown on the field and keeps all input
- An unknown outcome never resubmits without a refetch
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
