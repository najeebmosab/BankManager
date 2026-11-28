# AUD-01 — Audit log

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Audit |
| Kind | page |
| Route or entry point | /audit-logs |
| Opens over | — |
| Required permissions | `auditLogs.view` |
| Default roles that qualify | System Administrator, Bank Manager, Auditor |
| Business rules | BR-AUD-02, BR-AUD-03, BR-AUD-04, BR-AUD-05, BR-RBAC-10, BR-RPT-03 |
| API contracts | API-47, API-28 |
| Prototype | [open](../prototype/app.html#/AUD-01) |

## Purpose and entry

Review who did what, to which record, and when.

Entry: Sidebar item Audit Logs.

## Page anatomy

- Page header
- Filters and active chips
- Event table or record list
- Pagination

## Visual hierarchy

Time and action, then actor and entity.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Full-width table; entity ID shows on wide containers. |
| Tablet (768–1023px) | Entity ID and field count hide. |
| Mobile (below 768px) | Filters behind a disclosure; record cards. |
| Wide and UltraWide (1920px and above) | All columns. |

## Components and tokens

- PageHeader
- FilterBar
- DateRange
- DataTable
- Pagination

Catalog sections: [application-shell](../component-catalog/application-shell.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [data-display](../component-catalog/data-display.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- AuditLog: id, employee (EmployeeRef or null), action, entityType, entityId, changes, requestId, createdAt

## User actions

- View entry — auditLogs.view — AUD-02
- Filter — auditLogs.view — reloads

## Validation

- From on or before To; either may be empty.
- entityId is sent only together with entityType.

## Interaction

- Sort by createdAt only.
- The employee select exists only with employees.view and is filled from the employee list (first 100). Without it, the employee filter is set from an event (its EmployeeRef) and removed with its chip; no extra permission is used.
- There are no row actions, edits, deletions, or export.

## States

| State | Behaviour |
|---|---|
| `default` | Newest events first |
| `loading` | Skeleton rows |
| `updating` | Previous rows marked as updating |
| `by-employee` | Filtered to one employee, chosen from an event; removable chip |
| `no-results` | Filters match nothing; offers to clear them |
| `range-invalid` | From after To: field error, no request |
| `error` | Error state with retry and request ID. A no-data state is not expected: signing in is itself recorded |

Success: Not applicable: read-only.

## Accessibility

- A missing employee is stated as text with an icon.
- Row links name the action and time.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/AUD-01-audit-log-desktop.svg), [mobile wireframe](../wireframes/AUD-01-audit-log-mobile.svg)
- High fidelity: [by-employee-1440](../screenshots/AUD-01/by-employee-1440.jpg), [default-1440](../screenshots/AUD-01/default-1440.jpg), [default-390](../screenshots/AUD-01/default-390.jpg), [error-1440](../screenshots/AUD-01/error-1440.jpg), [loading-1440](../screenshots/AUD-01/loading-1440.jpg), [no-results-1440](../screenshots/AUD-01/no-results-1440.jpg), [range-invalid-1440](../screenshots/AUD-01/range-invalid-1440.jpg), [updating-1440](../screenshots/AUD-01/updating-1440.jpg)
- Every viewport: [320x568](../responsive-layouts/captures/AUD-01/320x568.jpg), [360x800](../responsive-layouts/captures/AUD-01/360x800.jpg), [375x667](../responsive-layouts/captures/AUD-01/375x667.jpg), [390x844](../responsive-layouts/captures/AUD-01/390x844.jpg), [414x896](../responsive-layouts/captures/AUD-01/414x896.jpg), [430x932](../responsive-layouts/captures/AUD-01/430x932.jpg), [480x854](../responsive-layouts/captures/AUD-01/480x854.jpg), [600x960](../responsive-layouts/captures/AUD-01/600x960.jpg), [640x900](../responsive-layouts/captures/AUD-01/640x900.jpg), [768x1024](../responsive-layouts/captures/AUD-01/768x1024.jpg), [820x1180](../responsive-layouts/captures/AUD-01/820x1180.jpg), [1024x768](../responsive-layouts/captures/AUD-01/1024x768.jpg), [1280x720](../responsive-layouts/captures/AUD-01/1280x720.jpg), [1366x768](../responsive-layouts/captures/AUD-01/1366x768.jpg), [1440x900](../responsive-layouts/captures/AUD-01/1440x900.jpg), [1536x864](../responsive-layouts/captures/AUD-01/1536x864.jpg), [1920x1080](../responsive-layouts/captures/AUD-01/1920x1080.jpg), [2560x1440](../responsive-layouts/captures/AUD-01/2560x1440.jpg), [3440x1440](../responsive-layouts/captures/AUD-01/3440x1440.jpg), [3840x2160](../responsive-layouts/captures/AUD-01/3840x2160.jpg)

## Implementation acceptance criteria

- The action filter lists exactly the BR-AUD-02 catalog.
- Without employees.view no employee request is sent.
- A null employee shows as unauthenticated.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
