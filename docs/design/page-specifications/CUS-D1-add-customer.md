# CUS-D1 — Add customer

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Customers |
| Kind | dialog |
| Route or entry point | dialog on /customers |
| Opens over | CUS-01 |
| Required permissions | `customers.create` |
| Default roles that qualify | System Administrator, Bank Manager, Customer Service Officer |
| Business rules | BR-ID-01, BR-CUS-01, BR-CUS-02 |
| API contracts | API-11, API-09 |
| Prototype | [open](../prototype/app.html#/CUS-D1) |

## Purpose and entry

Register a new customer.

Entry: Add customer on the customer list.

## Page anatomy

- Title and description
- Server alert
- Error summary
- Form
- Footer

## Visual hierarchy

Identity fields first, then contact fields, then the primary action.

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

- Request: firstName, lastName, nationalId, email, phone, dateOfBirth, address

## User actions

- Add customer — customers.create — creates and opens the new profile

## Validation

- First and last name: required, 1 to 50 characters
- National ID: required, exactly 9 digits, unique
- Date of birth: required, real date in the past, not more than 120 years ago
- Email: required, valid, at most 254 characters
- Phone: required, 7 to 15 digits with optional leading +
- Address: required, 1 to 200 characters

## Interaction

- Focus starts on First name; closing a dirty form asks for confirmation
- Submit and close controls are disabled while the request runs
- After TRANSACTION_OUTCOME_UNKNOWN the client searches by national ID before offering to send again
- Without customers.view the new profile is not opened; only the toast is shown

## States

| State | Behaviour |
|---|---|
| `default` | Empty form |
| `validation-errors` | Inline messages and an error summary; focus goes to the first error |
| `duplicate-national-id` | DUPLICATE_NATIONAL_ID shown on the national ID field; other input is kept |
| `submitting` | Request in progress: controls disabled, the dialog cannot be dismissed |
| `concurrent` | CONCURRENT_MODIFICATION: nothing saved; the user reviews and tries again |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN: no resubmit control until the record is refetched |
| `outcome-checked` | Refetch shows no change, so resubmitting is offered (if it was saved, the dialog closes with a success toast) |
| `server-error` | Request failed (for create also IDENTIFIER_GENERATION_FAILED); input kept |

Success: Toast "Customer added", list refreshed, new profile opened.

## Accessibility

- Errors are linked to fields with aria-describedby and aria-invalid
- Server alerts are announced; the error summary lists every problem

## Visual references

- Wireframes: [desktop wireframe](../wireframes/CUS-D1-add-customer-desktop.svg), [mobile wireframe](../wireframes/CUS-D1-add-customer-mobile.svg)
- High fidelity: [concurrent-1440](../screenshots/CUS-D1/concurrent-1440.jpg), [default-1440](../screenshots/CUS-D1/default-1440.jpg), [default-390](../screenshots/CUS-D1/default-390.jpg), [duplicate-national-id-1440](../screenshots/CUS-D1/duplicate-national-id-1440.jpg), [outcome-checked-1440](../screenshots/CUS-D1/outcome-checked-1440.jpg), [outcome-unknown-1440](../screenshots/CUS-D1/outcome-unknown-1440.jpg), [server-error-1440](../screenshots/CUS-D1/server-error-1440.jpg), [submitting-1440](../screenshots/CUS-D1/submitting-1440.jpg), [validation-errors-1440](../screenshots/CUS-D1/validation-errors-1440.jpg)
- Every viewport: [320x568](../responsive-layouts/captures/CUS-D1/320x568.jpg), [360x800](../responsive-layouts/captures/CUS-D1/360x800.jpg), [375x667](../responsive-layouts/captures/CUS-D1/375x667.jpg), [390x844](../responsive-layouts/captures/CUS-D1/390x844.jpg), [414x896](../responsive-layouts/captures/CUS-D1/414x896.jpg), [430x932](../responsive-layouts/captures/CUS-D1/430x932.jpg), [480x854](../responsive-layouts/captures/CUS-D1/480x854.jpg), [600x960](../responsive-layouts/captures/CUS-D1/600x960.jpg), [640x900](../responsive-layouts/captures/CUS-D1/640x900.jpg), [768x1024](../responsive-layouts/captures/CUS-D1/768x1024.jpg), [820x1180](../responsive-layouts/captures/CUS-D1/820x1180.jpg), [1024x768](../responsive-layouts/captures/CUS-D1/1024x768.jpg), [1280x720](../responsive-layouts/captures/CUS-D1/1280x720.jpg), [1366x768](../responsive-layouts/captures/CUS-D1/1366x768.jpg), [1440x900](../responsive-layouts/captures/CUS-D1/1440x900.jpg), [1536x864](../responsive-layouts/captures/CUS-D1/1536x864.jpg), [1920x1080](../responsive-layouts/captures/CUS-D1/1920x1080.jpg), [2560x1440](../responsive-layouts/captures/CUS-D1/2560x1440.jpg), [3440x1440](../responsive-layouts/captures/CUS-D1/3440x1440.jpg), [3840x2160](../responsive-layouts/captures/CUS-D1/3840x2160.jpg)

## Implementation acceptance criteria

- customerNumber and status are never sent
- A duplicate national ID is shown on the field and keeps all input
- No second request can start while one is running
- An unknown outcome never resubmits without a check
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
