# RPT-01 — Financial report

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Reports |
| Kind | page |
| Route or entry point | /reports |
| Opens over | — |
| Required permissions | `reports.view` |
| Default roles that qualify | System Administrator, Bank Manager, Auditor |
| Business rules | BR-RPT-01, BR-RPT-02, BR-RPT-03, BR-RPT-04, BR-RPT-06, BR-LIM-03 |
| API contracts | API-43 |
| Prototype | [open](../prototype/app.html#/RPT-01) |

## Purpose and entry

Show money flows in a period and, separately, the current total balance.

Entry: Sidebar item Reports, then the report tab.

## Page anatomy

- Page header
- Report tabs
- Date range
- Report sections

## Visual hierarchy

Period flows, then daily trend, then current balance.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Stat cards in a row; charts and tables full width. |
| Tablet (768–1023px) | Stat cards wrap. |
| Mobile (below 768px) | Date range behind the Filters disclosure; cards stack; tables scroll in their region or become records. |
| Wide and UltraWide (1920px and above) | Wide page limit. |

## Components and tokens

- PageHeader
- Tabs
- DateRange
- StatCard
- BarChart
- ChartTable

Catalog sections: [application-shell](../component-catalog/application-shell.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [data-display](../component-catalog/data-display.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- period, deposits, withdrawals, netExternalFlowMinor, transfers, daily[], currentTotalBalanceMinor, asOf

## User actions

- Change range — reports.view — reloads
- View as table — reports.view — shows chart values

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
| `empty` | No transactions in the period: zero totals and an explanation; current balances still shown |
| `range-too-long` | More than 366 days: field error, no request |
| `range-invalid` | From after To: field error, no request |
| `error` | Error state with retry and request ID |
| `out-of-range` | AGGREGATE_OUT_OF_RANGE: no approximate figure |

Success: Not applicable: read-only. There is no export.

## Accessibility

- Every chart has a table alternative.
- Series differ by pattern as well as colour.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/RPT-01-financial-report-desktop.svg), [mobile wireframe](../wireframes/RPT-01-financial-report-mobile.svg)
- High fidelity: [default-1440](../screenshots/RPT-01/default-1440.jpg), [default-390](../screenshots/RPT-01/default-390.jpg), [empty-1440](../screenshots/RPT-01/empty-1440.jpg), [error-1440](../screenshots/RPT-01/error-1440.jpg), [loading-1440](../screenshots/RPT-01/loading-1440.jpg), [out-of-range-1440](../screenshots/RPT-01/out-of-range-1440.jpg), [range-invalid-1440](../screenshots/RPT-01/range-invalid-1440.jpg), [range-too-long-1440](../screenshots/RPT-01/range-too-long-1440.jpg), [updating-1440](../screenshots/RPT-01/updating-1440.jpg)
- Every viewport: [320x568](../responsive-layouts/captures/RPT-01/320x568.jpg), [360x800](../responsive-layouts/captures/RPT-01/360x800.jpg), [375x667](../responsive-layouts/captures/RPT-01/375x667.jpg), [390x844](../responsive-layouts/captures/RPT-01/390x844.jpg), [414x896](../responsive-layouts/captures/RPT-01/414x896.jpg), [430x932](../responsive-layouts/captures/RPT-01/430x932.jpg), [480x854](../responsive-layouts/captures/RPT-01/480x854.jpg), [600x960](../responsive-layouts/captures/RPT-01/600x960.jpg), [640x900](../responsive-layouts/captures/RPT-01/640x900.jpg), [768x1024](../responsive-layouts/captures/RPT-01/768x1024.jpg), [820x1180](../responsive-layouts/captures/RPT-01/820x1180.jpg), [1024x768](../responsive-layouts/captures/RPT-01/1024x768.jpg), [1280x720](../responsive-layouts/captures/RPT-01/1280x720.jpg), [1366x768](../responsive-layouts/captures/RPT-01/1366x768.jpg), [1440x900](../responsive-layouts/captures/RPT-01/1440x900.jpg), [1536x864](../responsive-layouts/captures/RPT-01/1536x864.jpg), [1920x1080](../responsive-layouts/captures/RPT-01/1920x1080.jpg), [2560x1440](../responsive-layouts/captures/RPT-01/2560x1440.jpg), [3440x1440](../responsive-layouts/captures/RPT-01/3440x1440.jpg), [3840x2160](../responsive-layouts/captures/RPT-01/3840x2160.jpg)

## Implementation acceptance criteria

- Transfers are never added to deposits or withdrawals.
- Balances carry an as-of time and sit apart from period volume.
- A 367-day range is rejected with a field error.
- AGGREGATE_OUT_OF_RANGE shows no figures.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
