# ROL-01 — Role list

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Roles |
| Kind | page |
| Route or entry point | /roles |
| Opens over | — |
| Required permissions | `roles.view` |
| Default roles that qualify | System Administrator |
| Business rules | BR-RBAC-05, BR-RBAC-09, BR-RBAC-10 |
| API contracts | API-34 |
| Prototype | [open](../prototype/app.html#/ROL-01) |

## Purpose and entry

Browse roles and start role management.

Entry: Sidebar item Roles & Permissions.

## Page anatomy

- Page header with Create role
- View tabs
- Search
- Role table or record list
- Pagination

## Visual hierarchy

Role name and protection, then permission and employee counts.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Full-width table. |
| Tablet (768–1023px) | Same order in a narrower column; the sidebar is collapsible. |
| Mobile (below 768px) | Record cards with all fields. |
| Wide and UltraWide (1920px and above) | Wide page limit with additional columns. |

## Components and tokens

- PageHeader
- Tabs
- FilterBar
- DataTable
- Badge
- Pagination

Catalog sections: [application-shell](../component-catalog/application-shell.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [data-display](../component-catalog/data-display.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Role: id, name, description, permissionKeys (count), isSystemRole, assignedEmployeeCount, createdAt, allowedActions

## User actions

- Create role — roles.create — ROL-D1
- View details — roles.view — ROL-02
- Edit — allowedActions.update — ROL-D2
- Delete — allowedActions.delete and no assigned employee — ROL-D3

## Validation

- Search is limited to 100 characters.

## Interaction

- Sort by name or createdAt only.
- An assigned role shows delete as unavailable with the reason; activating it only explains.

## States

| State | Behaviour |
|---|---|
| `default` | All roles with assigned counts, sorted by name |
| `loading` | Skeleton rows |
| `updating` | Previous rows marked as updating |
| `no-results` | Search matches no role |
| `error` | Error state with retry and request ID. A no-data state cannot occur: the protected role always exists |

Success: The role is found with only permitted actions.

## Accessibility

- The unavailable delete item states its reason in its name and uses aria-disabled.
- Protected status is icon plus text.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/ROL-01-role-list-desktop.svg), [mobile wireframe](../wireframes/ROL-01-role-list-mobile.svg)
- High fidelity: [default-1440](../screenshots/ROL-01/default-1440.jpg), [default-390](../screenshots/ROL-01/default-390.jpg), [error-1440](../screenshots/ROL-01/error-1440.jpg), [loading-1440](../screenshots/ROL-01/loading-1440.jpg), [no-results-1440](../screenshots/ROL-01/no-results-1440.jpg), [updating-1440](../screenshots/ROL-01/updating-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- The protected role offers neither edit nor delete.
- An assigned role cannot be deleted from the list.
- Only name and createdAt are sortable.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
