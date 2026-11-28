# EMP-D2 — Edit employee

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Employees |
| Kind | dialog |
| Route or entry point | dialog on /employees |
| Opens over | EMP-01 |
| Required permissions | `employees.update` |
| Default roles that qualify | System Administrator, Bank Manager |
| Business rules | BR-EMP-03, BR-EMP-05, BR-CON-06 |
| API contracts | API-29, API-31 |
| Prototype | [open](../prototype/app.html#/EMP-D2) |

## Purpose and entry

Change an employee name or phone within the actor authority.

Entry: Row menu or employee details.

## Page anatomy

- Title
- Employee summary
- Name and phone fields
- Read-only email
- Cancel and Save changes

## Visual hierarchy

Who is being edited, then the editable fields.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Centred 600px dialog over the employee list; footer actions at the end. |
| Tablet (768–1023px) | Same dialog, limited to the viewport height with a scrolling body. |
| Mobile (below 768px) | Bottom sheet with a scrolling body and a reachable footer. |
| Wide and UltraWide (1920px and above) | Same fixed dialog width, centred. |

## Components and tokens

- Dialog
- SubjectSummary
- TextField
- Alert

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [financial-and-audit](../component-catalog/financial-and-audit.md), [forms-and-selection](../component-catalog/forms-and-selection.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Employee: firstName, lastName, phone, email (read-only)

## User actions

- Save changes — employees.update and allowedActions.update — updates and closes

## Validation

- First and last name: required, 1 to 50.
- Phone: required, optional + and 7 to 15 digits.
- Only changed fields are sent; at least one is required; email is never sent.

## Interaction

- Unsaved changes are confirmed before closing.
- Outcome unknown requires reload and verification.

## States

| State | Behaviour |
|---|---|
| `default` | Form prefilled; email read-only |
| `validation` | Linked field errors |
| `privilege-escalation` | PRIVILEGE_ESCALATION_DENIED; only Close is offered |
| `concurrent` | CONCURRENT_MODIFICATION; the form stays and may be resubmitted |
| `submitting` | Controls disabled, Escape and overlay click ignored |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN; verify before any resubmission |

Success: Toast, dialog closes, list refreshes.

## Accessibility

- Dialog is labelled by its title, traps focus, and returns focus to the trigger.
- Server errors are announced through role="alert" or role="status".
- The read-only email explains why it cannot change.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/EMP-D2-edit-employee-desktop.svg), [mobile wireframe](../wireframes/EMP-D2-edit-employee-mobile.svg)
- High fidelity: [concurrent-1440](../screenshots/EMP-D2/concurrent-1440.jpg), [default-1440](../screenshots/EMP-D2/default-1440.jpg), [default-390](../screenshots/EMP-D2/default-390.jpg), [outcome-unknown-1440](../screenshots/EMP-D2/outcome-unknown-1440.jpg), [privilege-escalation-1440](../screenshots/EMP-D2/privilege-escalation-1440.jpg), [submitting-1440](../screenshots/EMP-D2/submitting-1440.jpg), [validation-1440](../screenshots/EMP-D2/validation-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- The request body never contains email.
- PRIVILEGE_ESCALATION_DENIED leaves the record unchanged and reloads permissions.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
