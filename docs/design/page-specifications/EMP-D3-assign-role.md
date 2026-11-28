# EMP-D3 — Assign role

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Employees |
| Kind | dialog |
| Route or entry point | dialog on /employees |
| Opens over | EMP-01 |
| Required permissions | `employees.assignRole` |
| Default roles that qualify | System Administrator |
| Business rules | BR-EMP-03, BR-EMP-04, BR-RBAC-02, BR-RBAC-03, BR-RBAC-06, BR-CON-05, BR-CON-07 |
| API contracts | API-33, API-34 |
| Prototype | [open](../prototype/app.html#/EMP-D3) |

## Purpose and entry

Replace the one role of another employee.

Entry: Row menu or employee details.

## Page anatomy

- Title
- Employee with current role
- New role select
- Effect explanation
- Cancel and Assign role

## Visual hierarchy

Current role, then new role, then effect.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Centred small dialog over the employee list; footer actions at the end. |
| Tablet (768–1023px) | Same dialog, limited to the viewport height with a scrolling body. |
| Mobile (below 768px) | Bottom sheet with a scrolling body and a reachable footer. |
| Wide and UltraWide (1920px and above) | Same fixed dialog width, centred. |

## Components and tokens

- Dialog
- SubjectSummary
- Select
- Alert

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [financial-and-audit](../component-catalog/financial-and-audit.md), [forms-and-selection](../component-catalog/forms-and-selection.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Employee: name, employeeNumber, role
- Assignable roles: id, name

## User actions

- Assign role — employees.assignRole and allowedActions.assignRole — updates and closes

## Validation

- A role other than the current one must be chosen.

## Interaction

- Blocking errors replace the form and leave only Close.

## States

| State | Behaviour |
|---|---|
| `default` | Current role and the other assignable roles |
| `self` | SELF_OPERATION_FORBIDDEN on the own record; only Close is offered |
| `privilege-escalation` | PRIVILEGE_ESCALATION_DENIED; only Close is offered |
| `last-administrator` | LAST_ADMINISTRATOR; only Close is offered |
| `role-not-found` | ROLE_NOT_FOUND with a reload action |
| `roles-error` | Roles failed to load; submit disabled |
| `concurrent` | CONCURRENT_MODIFICATION; the form stays and may be resubmitted |
| `submitting` | Controls disabled, Escape and overlay click ignored |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN; verify before any resubmission |

Success: Toast, dialog closes, list refreshes.

## Accessibility

- Dialog is labelled by its title, traps focus, and returns focus to the trigger.
- Server errors are announced through role="alert" or role="status".

## Visual references

- Wireframes: [desktop wireframe](../wireframes/EMP-D3-assign-role-desktop.svg), [mobile wireframe](../wireframes/EMP-D3-assign-role-mobile.svg)
- High fidelity: [concurrent-1440](../screenshots/EMP-D3/concurrent-1440.jpg), [default-1440](../screenshots/EMP-D3/default-1440.jpg), [default-390](../screenshots/EMP-D3/default-390.jpg), [last-administrator-1440](../screenshots/EMP-D3/last-administrator-1440.jpg), [outcome-unknown-1440](../screenshots/EMP-D3/outcome-unknown-1440.jpg), [privilege-escalation-1440](../screenshots/EMP-D3/privilege-escalation-1440.jpg), [role-not-found-1440](../screenshots/EMP-D3/role-not-found-1440.jpg), [roles-error-1440](../screenshots/EMP-D3/roles-error-1440.jpg), [self-1440](../screenshots/EMP-D3/self-1440.jpg), [submitting-1440](../screenshots/EMP-D3/submitting-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Never offered on the own record.
- LAST_ADMINISTRATOR, SELF_OPERATION_FORBIDDEN, PRIVILEGE_ESCALATION_DENIED, and ROLE_NOT_FOUND have distinct messages.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
