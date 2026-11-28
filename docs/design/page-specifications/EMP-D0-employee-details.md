# EMP-D0 — Employee details

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Employees |
| Kind | dialog |
| Route or entry point | dialog on /employees |
| Opens over | EMP-01 |
| Required permissions | `employees.view` |
| Default roles that qualify | System Administrator, Bank Manager |
| Business rules | BR-EMP-03, BR-EMP-04, BR-EMP-05 |
| API contracts | API-29 |
| Prototype | [open](../prototype/app.html#/EMP-D0) |

## Purpose and entry

Show one employee and the actions the actor may take on them.

Entry: Row in the employee list.

## Page anatomy

- Title
- Employee summary and status
- Authority note
- Details
- Actions

## Visual hierarchy

Identity and status, then details, then actions.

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
- DescriptionList
- Alert

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [financial-and-audit](../component-catalog/financial-and-audit.md), [data-display](../component-catalog/data-display.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Employee: all DTO fields including allowedActions

## User actions

- Edit — allowedActions.update — EMP-D2
- Change role — allowedActions.assignRole — EMP-D3
- Deactivate or Activate — allowedActions.changeStatus — EMP-D4 or EMP-D5

## Validation

No input is accepted.

## Interaction

- Escape closes; no unsaved data exists.
- Actions replace this dialog with the chosen one.

## States

| State | Behaviour |
|---|---|
| `default` | Details with the actions allowed for this target |
| `own-record` | Own record: no role or status actions, link to My profile |
| `no-authority` | Target outside the actor authority: read-only with the reason |
| `loading` | Skeleton rows |
| `not-found` | EMPLOYEE_NOT_FOUND |
| `error` | Error state with retry and request ID |

Success: Not applicable: read-only.

## Accessibility

- Dialog is labelled by its title, traps focus, and returns focus to the trigger.
- Server errors are announced through role="alert" or role="status".

## Visual references

- Wireframes: [desktop wireframe](../wireframes/EMP-D0-employee-details-desktop.svg), [mobile wireframe](../wireframes/EMP-D0-employee-details-mobile.svg)
- High fidelity: [default-1440](../screenshots/EMP-D0/default-1440.jpg), [default-390](../screenshots/EMP-D0/default-390.jpg), [error-1440](../screenshots/EMP-D0/error-1440.jpg), [loading-1440](../screenshots/EMP-D0/loading-1440.jpg), [no-authority-1440](../screenshots/EMP-D0/no-authority-1440.jpg), [not-found-1440](../screenshots/EMP-D0/not-found-1440.jpg), [own-record-1440](../screenshots/EMP-D0/own-record-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Only actions listed in allowedActions appear.
- The email is displayed and never editable.
- No password, token, or session data is shown.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
