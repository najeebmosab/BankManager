# EMP-01 — Employee list

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Employees |
| Kind | page |
| Route or entry point | /employees |
| Opens over | — |
| Required permissions | `employees.view` |
| Default roles that qualify | System Administrator, Bank Manager |
| Business rules | BR-EMP-01, BR-EMP-03, BR-EMP-04, BR-RBAC-10 |
| API contracts | API-28, API-34 |
| Prototype | [open](../prototype/app.html#/EMP-01) |

## Purpose and entry

Find employees and start the administrative actions the actor is allowed to perform.

Entry: Sidebar item Employees; assigned-employees link on a role.

## Page anatomy

- Page header with Add employee
- Search and filters
- Employee table or record list
- Pagination

## Visual hierarchy

Name first, then role and status, then identifiers and dates.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Full-width table; email hides on narrower containers. |
| Tablet (768–1023px) | Fewer columns with the collapsible sidebar. |
| Mobile (below 768px) | Filters behind a disclosure; each employee is a record card with all fields. |
| Wide and UltraWide (1920px and above) | Wide page limit; every column has room. |

## Components and tokens

- PageHeader
- FilterBar
- DataTable
- StatusBadge
- RowActionsMenu
- Pagination

Catalog sections: [application-shell](../component-catalog/application-shell.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [data-display](../component-catalog/data-display.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Employee: id, employeeNumber, firstName, lastName, email, role.name, status, activationPending, createdAt, allowedActions

## User actions

- Add employee — employees.create and employees.assignRole — opens EMP-D1
- View details — employees.view — opens EMP-D0
- Edit — allowedActions.update — opens EMP-D2
- Change role — allowedActions.assignRole — opens EMP-D3
- Deactivate or Activate — allowedActions.changeStatus — opens EMP-D4 or EMP-D5

## Validation

- Search is limited to 100 characters.

## Interaction

- Search is debounced; search, filters, sort, and page live in the URL; a filter change returns to page 1.
- Default sort is createdAt descending; sortable fields are createdAt, lastName, employeeNumber.
- The role filter exists only with roles.view; its options come from the role list.
- The status filter offers active and inactive only; awaiting activation is a badge, not a filter value.

## States

| State | Behaviour |
|---|---|
| `default` | First page, newest first; actions follow allowedActions per row |
| `loading` | Skeleton rows |
| `updating` | Previous rows stay visible and are marked as updating |
| `no-results` | Search or filters match nothing; offers to clear them |
| `error` | Error state with retry and request ID. A no-data state cannot occur: the viewer is an employee |

Success: The employee is found and only permitted actions are offered.

## Accessibility

- Status is icon plus text.
- Row links and row menus have names that identify the action.
- Sort buttons expose aria-sort.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/EMP-01-employee-list-desktop.svg), [mobile wireframe](../wireframes/EMP-01-employee-list-mobile.svg)
- High fidelity: [default-1440](../screenshots/EMP-01/default-1440.jpg), [default-390](../screenshots/EMP-01/default-390.jpg), [error-1440](../screenshots/EMP-01/error-1440.jpg), [loading-1440](../screenshots/EMP-01/loading-1440.jpg), [no-results-1440](../screenshots/EMP-01/no-results-1440.jpg), [updating-1440](../screenshots/EMP-01/updating-1440.jpg)
- Every viewport: [320x568](../responsive-layouts/captures/EMP-01/320x568.jpg), [360x800](../responsive-layouts/captures/EMP-01/360x800.jpg), [375x667](../responsive-layouts/captures/EMP-01/375x667.jpg), [390x844](../responsive-layouts/captures/EMP-01/390x844.jpg), [414x896](../responsive-layouts/captures/EMP-01/414x896.jpg), [430x932](../responsive-layouts/captures/EMP-01/430x932.jpg), [480x854](../responsive-layouts/captures/EMP-01/480x854.jpg), [600x960](../responsive-layouts/captures/EMP-01/600x960.jpg), [640x900](../responsive-layouts/captures/EMP-01/640x900.jpg), [768x1024](../responsive-layouts/captures/EMP-01/768x1024.jpg), [820x1180](../responsive-layouts/captures/EMP-01/820x1180.jpg), [1024x768](../responsive-layouts/captures/EMP-01/1024x768.jpg), [1280x720](../responsive-layouts/captures/EMP-01/1280x720.jpg), [1366x768](../responsive-layouts/captures/EMP-01/1366x768.jpg), [1440x900](../responsive-layouts/captures/EMP-01/1440x900.jpg), [1536x864](../responsive-layouts/captures/EMP-01/1536x864.jpg), [1920x1080](../responsive-layouts/captures/EMP-01/1920x1080.jpg), [2560x1440](../responsive-layouts/captures/EMP-01/2560x1440.jpg), [3440x1440](../responsive-layouts/captures/EMP-01/3440x1440.jpg), [3840x2160](../responsive-layouts/captures/EMP-01/3840x2160.jpg)

## Implementation acceptance criteria

- Add employee is absent unless both permissions are held.
- The role filter is absent without roles.view.
- A Bank Manager sees no actions on a System Administrator.
- The own row never offers role or status actions.
- Page size defaults to 20.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
