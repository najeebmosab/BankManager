# EMP-D4 — Deactivate employee

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Employees |
| Kind | dialog |
| Route or entry point | dialog on /employees |
| Opens over | EMP-01 |
| Required permissions | `employees.manageStatus` |
| Default roles that qualify | System Administrator, Bank Manager |
| Business rules | BR-EMP-03, BR-EMP-04, BR-EMP-06, BR-EMP-09, BR-RBAC-06, BR-CON-07, BR-CON-08 |
| API contracts | API-32 |
| Prototype | [open](../prototype/app.html#/EMP-D4) |

## Purpose and entry

Confirm removal of an employee’s ability to sign in.

Entry: Row menu or employee details.

## Page anatomy

- Title and description
- Employee summary
- Consequences
- Cancel and Deactivate

## Visual hierarchy

Who, then consequences, then the destructive action.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Centred small dialog over the employee list; footer actions at the end. |
| Tablet (768–1023px) | Same dialog, limited to the viewport height with a scrolling body. |
| Mobile (below 768px) | Bottom sheet with a scrolling body and a reachable footer. |
| Wide and UltraWide (1920px and above) | Same fixed dialog width, centred. |

## Components and tokens

- ConfirmDialog
- SubjectSummary
- Alert

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [financial-and-audit](../component-catalog/financial-and-audit.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Employee: name, employeeNumber, role, status
- Request: status inactive

## User actions

- Deactivate — employees.manageStatus and allowedActions.changeStatus — sets inactive

## Validation

No input is accepted.

## Interaction

- Alert dialog; no action is triggered by opening it.
- Blocking errors leave only Close.

## States

| State | Behaviour |
|---|---|
| `default` | Consequences and a destructive confirmation |
| `self` | SELF_OPERATION_FORBIDDEN on the own record; only Close is offered |
| `privilege-escalation` | PRIVILEGE_ESCALATION_DENIED; only Close is offered |
| `last-administrator` | LAST_ADMINISTRATOR; only Close is offered |
| `invalid-transition` | INVALID_STATUS_TRANSITION with a reload action |
| `concurrent` | CONCURRENT_MODIFICATION; the form stays and may be resubmitted |
| `submitting` | Controls disabled, Escape and overlay click ignored |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN; verify before any resubmission |

Success: Toast, dialog closes, status shows Inactive.

## Accessibility

- Dialog is labelled by its title, traps focus, and returns focus to the trigger.
- Server errors are announced through role="alert" or role="status".
- Uses the alertdialog role.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/EMP-D4-deactivate-employee-desktop.svg), [mobile wireframe](../wireframes/EMP-D4-deactivate-employee-mobile.svg)
- High fidelity: [concurrent-1440](../screenshots/EMP-D4/concurrent-1440.jpg), [default-1440](../screenshots/EMP-D4/default-1440.jpg), [default-390](../screenshots/EMP-D4/default-390.jpg), [invalid-transition-1440](../screenshots/EMP-D4/invalid-transition-1440.jpg), [last-administrator-1440](../screenshots/EMP-D4/last-administrator-1440.jpg), [outcome-unknown-1440](../screenshots/EMP-D4/outcome-unknown-1440.jpg), [privilege-escalation-1440](../screenshots/EMP-D4/privilege-escalation-1440.jpg), [self-1440](../screenshots/EMP-D4/self-1440.jpg), [submitting-1440](../screenshots/EMP-D4/submitting-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Never offered on the own record.
- The last active administrator cannot be deactivated and the reason is shown.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
