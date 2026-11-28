# EMP-D1 — Add employee

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Employees |
| Kind | dialog |
| Route or entry point | dialog on /employees |
| Opens over | EMP-01 |
| Required permissions | `employees.create` + `employees.assignRole` |
| Default roles that qualify | System Administrator |
| Business rules | BR-EMP-01, BR-EMP-02, BR-EMP-05, BR-RBAC-03, BR-AUTH-07 |
| API contracts | API-30, API-34 |
| Prototype | [open](../prototype/app.html#/EMP-D1) |

## Purpose and entry

Create an employee with one assignable role and start activation.

Entry: Add employee on the employee list.

## Page anatomy

- Title
- Error summary
- Identity fields
- Role
- Activation explanation
- Cancel and Add employee

## Visual hierarchy

Identity, then role, then what happens next.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Centred 600px dialog over the employee list; footer actions at the end. |
| Tablet (768–1023px) | Same dialog, limited to the viewport height with a scrolling body. |
| Mobile (below 768px) | Bottom sheet with a scrolling body and a reachable footer. |
| Wide and UltraWide (1920px and above) | Same fixed dialog width, centred. |

## Components and tokens

- Dialog
- TextField
- Select
- ErrorSummary
- Alert

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [forms-and-selection](../component-catalog/forms-and-selection.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Request: firstName, lastName, email, phone, roleId
- Assignable roles: id, name, description

## User actions

- Add employee — employees.create and employees.assignRole — creates and opens EMP-02

## Validation

- First and last name: required, 1 to 50.
- Email: required, valid, at most 254, unique (server).
- Phone: required, optional + and 7 to 15 digits.
- Role: required, from the assignable list.

## Interaction

- Focus starts on First name.
- Closing a changed form asks for confirmation.
- Submit is disabled while sending.

## States

| State | Behaviour |
|---|---|
| `default` | Empty form with assignable roles only |
| `validation` | Error summary and linked field errors |
| `duplicate-email` | DUPLICATE_EMAIL on the email field |
| `privilege-escalation` | The chosen role exceeds the actor authority; choose another role |
| `role-not-found` | ROLE_NOT_FOUND with a reload action |
| `roles-loading` | Role field disabled while assignable roles load |
| `roles-error` | Roles failed to load; submit disabled, retry offered |
| `concurrent` | CONCURRENT_MODIFICATION; the form stays and may be resubmitted |
| `submitting` | Controls disabled, Escape and overlay click ignored |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN; verify before any resubmission |

Success: Activation status opens with a toast; the list is refreshed.

## Accessibility

- Dialog is labelled by its title, traps focus, and returns focus to the trigger.
- Server errors are announced through role="alert" or role="status".

## Visual references

- Wireframes: [desktop wireframe](../wireframes/EMP-D1-add-employee-desktop.svg), [mobile wireframe](../wireframes/EMP-D1-add-employee-mobile.svg)
- High fidelity: [concurrent-1440](../screenshots/EMP-D1/concurrent-1440.jpg), [default-1440](../screenshots/EMP-D1/default-1440.jpg), [default-390](../screenshots/EMP-D1/default-390.jpg), [duplicate-email-1440](../screenshots/EMP-D1/duplicate-email-1440.jpg), [outcome-unknown-1440](../screenshots/EMP-D1/outcome-unknown-1440.jpg), [privilege-escalation-1440](../screenshots/EMP-D1/privilege-escalation-1440.jpg), [role-not-found-1440](../screenshots/EMP-D1/role-not-found-1440.jpg), [roles-error-1440](../screenshots/EMP-D1/roles-error-1440.jpg), [roles-loading-1440](../screenshots/EMP-D1/roles-loading-1440.jpg), [submitting-1440](../screenshots/EMP-D1/submitting-1440.jpg), [validation-1440](../screenshots/EMP-D1/validation-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Not reachable without both permissions.
- No password or status field exists.
- DUPLICATE_EMAIL is shown on the email field.
- Role options come from the assignable mode only.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
