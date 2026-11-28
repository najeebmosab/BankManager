# ROL-03 — Permission matrix

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Roles |
| Kind | page |
| Route or entry point | /roles?view=matrix |
| Opens over | — |
| Required permissions | `roles.view` |
| Default roles that qualify | System Administrator |
| Business rules | BR-RBAC-10 |
| API contracts | API-34, API-35 |
| Prototype | [open](../prototype/app.html#/ROL-03) |

## Purpose and entry

Compare which roles hold which permissions.

Entry: Permission matrix tab on Roles & Permissions.

## Page anatomy

- Header
- View tabs
- One table per module: permission rows, role columns

## Visual hierarchy

Module, permission, then the granted marks.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Tables fill the width. |
| Tablet (768–1023px) | Same order in a narrower column; the sidebar is collapsible. |
| Mobile (below 768px) | Each table scrolls horizontally inside its own focusable region; the page does not. |
| Wide and UltraWide (1920px and above) | Wide page limit with additional columns. |

## Components and tokens

- PageHeader
- Tabs
- Card
- MatrixTable

Catalog sections: [application-shell](../component-catalog/application-shell.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md), [data-display](../component-catalog/data-display.md), [forms-and-selection](../component-catalog/forms-and-selection.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Role: id, name, permissionKeys
- Permission: key, name, module

## User actions

- Open role — roles.view — ROL-02
- Create role — roles.create — ROL-D1

## Validation

No input is accepted.

## Interaction

- Nothing is editable in the matrix.
- Roles are loaded with pageSize 100; beyond that the matrix needs paging.

## States

| State | Behaviour |
|---|---|
| `default` | Permissions by role, read-only |
| `loading` | Skeleton while catalog and roles load |
| `error` | Either request failed: one error state with retry |

Success: Not applicable: read-only.

## Accessibility

- Each cell has the text Granted or Not granted.
- Row and column headers are associated.
- Scroll regions are keyboard focusable.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/ROL-03-permission-matrix-desktop.svg), [mobile wireframe](../wireframes/ROL-03-permission-matrix-mobile.svg)
- High fidelity: [default-1440](../screenshots/ROL-03/default-1440.jpg), [default-390](../screenshots/ROL-03/default-390.jpg), [error-1440](../screenshots/ROL-03/error-1440.jpg), [loading-1440](../screenshots/ROL-03/loading-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- All 26 permissions appear grouped by module.
- No page-level horizontal scroll at 320px.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
