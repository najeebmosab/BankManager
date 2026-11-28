# RPT-04 — Employee activity

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Reports |
| Kind | page |
| Route or entry point | /reports?report=employees |
| Opens over | — |
| Required permissions | `reports.view` |
| Default roles that qualify | System Administrator, Bank Manager, Auditor |
| Business rules | BR-RPT-02, BR-RPT-03, BR-RPT-06 |
| API contracts | API-46 |
| Prototype | [open](../prototype/app.html#/RPT-04) |

## Purpose and entry

Show how many transactions, and what amounts, each employee performed in a period.

Entry: Sidebar item Reports, then the report tab.

## Page anatomy

- Page header
- Report tabs
- Date range
- Report sections

## Visual hierarchy

Employee, then the three activity types.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Stat cards in a row; charts and tables full width. |
| Tablet (768–1023px) | Stat cards wrap. |
| Mobile (below 768px) | Date range behind the Filters disclosure; cards stack; tables scroll in their region or become records. |
| Wide and UltraWide (1920px and above) | Wide page limit. |

## Components and tokens

- Tabs
- DateRange
- DataTable
- Pagination

Catalog sections: [actions-and-navigation](../component-catalog/actions-and-navigation.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [data-display](../component-catalog/data-display.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Paginated: employee { id, employeeNumber, firstName, lastName }, deposits, withdrawals, transfers (count, amountMinor)

## User actions

- Sort by last name or employee number — reports.view
- Change page — reports.view

## Validation

- From and To are required business dates, From on or before To.
- At most 366 days, inclusive.

## Interaction

- The range is kept in the URL and shared between tabs.
- A range change keeps previous figures marked as updating.

## States

| State | Behaviour |
|---|---|
| `default` | Report for the last 30 business dates |
| `loading` | Skeletons matching the final layout |
| `updating` | Previous figures stay visible, marked as updating |
| `empty` | No employee performed a transaction in the period |
| `range-too-long` | More than 366 days: field error, no request |
| `range-invalid` | From after To: field error, no request |
| `error` | Error state with retry and request ID |
| `out-of-range` | AGGREGATE_OUT_OF_RANGE: no approximate figure |

Success: Not applicable: read-only. There is no export.

## Accessibility

- Amounts and counts are text in table cells.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/RPT-04-employee-activity-desktop.svg), [mobile wireframe](../wireframes/RPT-04-employee-activity-mobile.svg)
- High fidelity: [default-1440](../screenshots/RPT-04/default-1440.jpg), [default-390](../screenshots/RPT-04/default-390.jpg), [empty-1440](../screenshots/RPT-04/empty-1440.jpg), [error-1440](../screenshots/RPT-04/error-1440.jpg), [loading-1440](../screenshots/RPT-04/loading-1440.jpg), [out-of-range-1440](../screenshots/RPT-04/out-of-range-1440.jpg), [range-invalid-1440](../screenshots/RPT-04/range-invalid-1440.jpg), [range-too-long-1440](../screenshots/RPT-04/range-too-long-1440.jpg), [updating-1440](../screenshots/RPT-04/updating-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Default sort is last name ascending.
- Only lastName and employeeNumber are sortable.
- No employee field beyond the reference is shown.
- reports.view alone is sufficient (OI-06).
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
