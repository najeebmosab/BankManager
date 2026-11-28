# ROL-02 — Role details

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Roles |
| Kind | page |
| Route or entry point | /roles?role=:id |
| Opens over | — |
| Required permissions | `roles.view` |
| Default roles that qualify | System Administrator |
| Business rules | BR-RBAC-04, BR-RBAC-05, BR-RBAC-09 |
| API contracts | API-35, API-36 |
| Prototype | [open](../prototype/app.html#/ROL-02) |

## Purpose and entry

Show what one role grants and whether it can be changed or deleted.

Entry: Row in the role list or a matrix column.

## Page anatomy

- Back link and header with actions
- Protection or availability notice
- Summary
- Permissions by module

## Visual hierarchy

Name and protection, then usage, then permissions.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Permission groups flow in several columns. |
| Tablet (768–1023px) | Same order in a narrower column; the sidebar is collapsible. |
| Mobile (below 768px) | One column of groups. |
| Wide and UltraWide (1920px and above) | Wide page limit with additional columns. |

## Components and tokens

- PageHeader
- Badge
- Alert
- DescriptionList
- PermissionGroup

Catalog sections: [application-shell](../component-catalog/application-shell.md), [data-display](../component-catalog/data-display.md), [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [forms-and-selection](../component-catalog/forms-and-selection.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Role: all DTO fields including allowedActions
- Permission: key, name, module, description

## User actions

- Edit role — allowedActions.update — ROL-D2
- Delete role — allowedActions.delete — ROL-D3; disabled while employees are assigned
- View assigned employees — employees.view — EMP-01 filtered by roleId

## Validation

No input is accepted.

## Interaction

- The disabled delete button is described by a visible reason.

## States

| State | Behaviour |
|---|---|
| `default` | Assigned custom or default role: delete disabled with the reason |
| `protected` | System Administrator: read-only |
| `unassigned` | Unassigned role: delete available |
| `loading` | Skeleton |
| `not-found` | ROLE_NOT_FOUND |
| `error` | Error state with retry and request ID |

Success: Not applicable: read-only.

## Accessibility

- Module groups have headings.
- The disabled control references its reason.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/ROL-02-role-details-desktop.svg), [mobile wireframe](../wireframes/ROL-02-role-details-mobile.svg)
- High fidelity: [default-1440](../screenshots/ROL-02/default-1440.jpg), [default-390](../screenshots/ROL-02/default-390.jpg), [error-1440](../screenshots/ROL-02/error-1440.jpg), [loading-1440](../screenshots/ROL-02/loading-1440.jpg), [not-found-1440](../screenshots/ROL-02/not-found-1440.jpg), [protected-1440](../screenshots/ROL-02/protected-1440.jpg), [unassigned-1440](../screenshots/ROL-02/unassigned-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- The protected role is read-only.
- Delete is disabled with the reason when assignedEmployeeCount is above zero.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
