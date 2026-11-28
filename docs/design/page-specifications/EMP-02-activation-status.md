# EMP-02 — Activation status

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Employees |
| Kind | state |
| Route or entry point | /employees (shown after adding an employee) |
| Opens over | — |
| Required permissions | `employees.view` |
| Default roles that qualify | System Administrator, Bank Manager |
| Business rules | BR-EMP-02, BR-EMP-06, BR-AUTH-07, BR-AUTH-08 |
| API contracts | API-29, API-30 |
| Prototype | [open](../prototype/app.html#/EMP-02) |

## Purpose and entry

Explain whether a new employee can sign in yet and what has to happen next.

Entry: Successful submission of Add employee.

## Page anatomy

- Page header with back link
- Employee summary
- Progress steps
- Explanation
- Details
- Navigation actions

## Visual hierarchy

Status explanation first, then identity details.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Single narrow column. |
| Tablet (768–1023px) | Single column. |
| Mobile (below 768px) | Single column; actions wrap. |
| Wide and UltraWide (1920px and above) | Same narrow column. |

## Components and tokens

- PageHeader
- Card
- Steps
- Alert
- DescriptionList

Catalog sections: [application-shell](../component-catalog/application-shell.md), [data-display](../component-catalog/data-display.md), [financial-and-audit](../component-catalog/financial-and-audit.md), [feedback-and-overlays](../component-catalog/feedback-and-overlays.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Employee: firstName, lastName, employeeNumber, email, role.name, status, activationPending, createdAt

## User actions

- View employee — employees.view — opens EMP-D0
- Back to employees — employees.view — opens EMP-01

## Validation

No input is accepted.

## Interaction

- No resend control exists: links are reissued only through the forgot-password flow (OI-02).
- The screen never claims delivery or expiry, which the Employee DTO does not report.

## States

| State | Behaviour |
|---|---|
| `default` | Awaiting activation: the employee has not yet set a password |
| `activated` | Activation is complete and the employee can sign in |
| `inactive` | Deactivated before activation: pending links were cleared |

Success: The administrator knows the employee must set a password and how to recover an expired link.

## Accessibility

- The current step is marked with aria-current.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/EMP-02-activation-status-desktop.svg), [mobile wireframe](../wireframes/EMP-02-activation-status-mobile.svg)
- High fidelity: [activated-1440](../screenshots/EMP-02/activated-1440.jpg), [default-1440](../screenshots/EMP-02/default-1440.jpg), [default-390](../screenshots/EMP-02/default-390.jpg), [inactive-1440](../screenshots/EMP-02/inactive-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- No password or token is shown.
- The state follows status and activationPending.
- No resend action is present.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
