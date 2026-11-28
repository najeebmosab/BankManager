# EMP-D5 — Activate employee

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
| Business rules | BR-EMP-03, BR-EMP-06, BR-EMP-09, BR-CON-07 |
| API contracts | API-32 |
| Prototype | [open](../prototype/app.html#/EMP-D5) |

## Purpose and entry

Confirm that an inactive employee becomes active again.

Entry: Row menu or employee details of an inactive employee.

## Page anatomy

- Title and description
- Employee summary
- What changes
- Cancel and Activate

## Visual hierarchy

Who, then what the employee must still do.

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

- Employee: name, employeeNumber, role, status, activationPending
- Request: status active

## User actions

- Activate — employees.manageStatus and allowedActions.changeStatus — sets active

## Validation

No input is accepted.

## Interaction

- Blocking errors leave only Close.

## States

| State | Behaviour |
|---|---|
| `default` | Reactivation of a previously activated employee |
| `never-activated` | Explains that a new activation link must be requested |
| `privilege-escalation` | PRIVILEGE_ESCALATION_DENIED; only Close is offered |
| `invalid-transition` | INVALID_STATUS_TRANSITION with a reload action |
| `concurrent` | CONCURRENT_MODIFICATION; the form stays and may be resubmitted |
| `submitting` | Controls disabled, Escape and overlay click ignored |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN; verify before any resubmission |

Success: Toast, dialog closes; status shows Active or Awaiting activation.

## Accessibility

- Dialog is labelled by its title, traps focus, and returns focus to the trigger.
- Server errors are announced through role="alert" or role="status".

## Visual references

- Wireframes: [desktop wireframe](../wireframes/EMP-D5-activate-employee-desktop.svg), [mobile wireframe](../wireframes/EMP-D5-activate-employee-mobile.svg)
- High fidelity: [concurrent-1440](../screenshots/EMP-D5/concurrent-1440.jpg), [default-1440](../screenshots/EMP-D5/default-1440.jpg), [default-390](../screenshots/EMP-D5/default-390.jpg), [invalid-transition-1440](../screenshots/EMP-D5/invalid-transition-1440.jpg), [never-activated-1440](../screenshots/EMP-D5/never-activated-1440.jpg), [outcome-unknown-1440](../screenshots/EMP-D5/outcome-unknown-1440.jpg), [privilege-escalation-1440](../screenshots/EMP-D5/privilege-escalation-1440.jpg), [submitting-1440](../screenshots/EMP-D5/submitting-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- A never-activated employee is told to request a new link.
- INVALID_STATUS_TRANSITION offers a reload.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
