# CUS-01 — Customer list

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Customers |
| Kind | page |
| Route or entry point | /customers |
| Opens over | — |
| Required permissions | `customers.view` |
| Default roles that qualify | System Administrator, Bank Manager, Bank Teller, Customer Service Officer, Auditor |
| Business rules | BR-CUS-01, BR-CUS-04 |
| API contracts | API-09 |
| Prototype | [open](../prototype/app.html#/CUS-01) |

## Purpose and entry

Find customers and start customer work.

Entry: Sidebar item Customers, or the breadcrumb of a customer profile.

## Page anatomy

- Page header with Add customer
- Filter bar: search, status, created from and to
- Customer table (record list on narrow screens)
- Pagination

## Visual hierarchy

Search first, then customer name and status, then secondary identifiers.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Filters in one row; table with number and name in the first columns. |
| Tablet (768–1023px) | Number, phone, and created columns drop by priority; name keeps the number under it. |
| Mobile (below 768px) | Filters behind a Filters button; each customer is a record with every field. |
| Wide and UltraWide (1920px and above) | All columns shown within the wide page width. |

## Components and tokens

- PageHeader
- FilterBar
- DataTable
- StatusBadge
- Menu
- Pagination

Catalog sections: [application-shell](../component-catalog/application-shell.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [data-display](../component-catalog/data-display.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Customer (list form): id, customerNumber, firstName, lastName, masked nationalId, phone, status, createdAt

## User actions

- Add customer — customers.create — opens CUS-D1
- Open row — customers.view — opens CUS-02
- Edit — customers.update — opens CUS-D2
- Suspend, Reactivate, Deactivate — customers.manageStatus — opens CUS-D3, D4, or D5; only allowed transitions are listed

## Validation

- search is at most 100 characters
- from and to are Asia/Jerusalem business dates with from not after to

## Interaction

- Search is debounced about 300 ms and is kept in component state, never in the URL
- Status, dates, sort (createdAt, lastName, customerNumber), order, page, and page size live in the URL
- A filter change returns to page 1 and keeps previous rows marked as updating

## States

| State | Behaviour |
|---|---|
| `default` | First page, newest customers first |
| `loading` | Table skeleton below the filter bar |
| `empty` | No customers exist; the add action appears only with customers.create |
| `no-results` | Search or filters match nothing; offers to clear them |
| `error` | List request failed; retry and request ID |
| `updating` | A filter changed: previous rows stay visible and are marked as updating |

Success: Not applicable: read-only list. Dialog successes show a toast and refresh the rows.

## Accessibility

- Sortable headers are buttons with aria-sort
- Row link name includes customer name and number
- The updating notice is announced as status text

## Visual references

- Wireframes: [desktop wireframe](../wireframes/CUS-01-customer-list-desktop.svg), [mobile wireframe](../wireframes/CUS-01-customer-list-mobile.svg)
- High fidelity: [default-1440](../screenshots/CUS-01/default-1440.jpg), [default-390](../screenshots/CUS-01/default-390.jpg), [empty-1440](../screenshots/CUS-01/empty-1440.jpg), [error-1440](../screenshots/CUS-01/error-1440.jpg), [loading-1440](../screenshots/CUS-01/loading-1440.jpg), [no-results-1440](../screenshots/CUS-01/no-results-1440.jpg), [updating-1440](../screenshots/CUS-01/updating-1440.jpg)
- Every viewport: [320x568](../responsive-layouts/captures/CUS-01/320x568.jpg), [360x800](../responsive-layouts/captures/CUS-01/360x800.jpg), [375x667](../responsive-layouts/captures/CUS-01/375x667.jpg), [390x844](../responsive-layouts/captures/CUS-01/390x844.jpg), [414x896](../responsive-layouts/captures/CUS-01/414x896.jpg), [430x932](../responsive-layouts/captures/CUS-01/430x932.jpg), [480x854](../responsive-layouts/captures/CUS-01/480x854.jpg), [600x960](../responsive-layouts/captures/CUS-01/600x960.jpg), [640x900](../responsive-layouts/captures/CUS-01/640x900.jpg), [768x1024](../responsive-layouts/captures/CUS-01/768x1024.jpg), [820x1180](../responsive-layouts/captures/CUS-01/820x1180.jpg), [1024x768](../responsive-layouts/captures/CUS-01/1024x768.jpg), [1280x720](../responsive-layouts/captures/CUS-01/1280x720.jpg), [1366x768](../responsive-layouts/captures/CUS-01/1366x768.jpg), [1440x900](../responsive-layouts/captures/CUS-01/1440x900.jpg), [1536x864](../responsive-layouts/captures/CUS-01/1536x864.jpg), [1920x1080](../responsive-layouts/captures/CUS-01/1920x1080.jpg), [2560x1440](../responsive-layouts/captures/CUS-01/2560x1440.jpg), [3440x1440](../responsive-layouts/captures/CUS-01/3440x1440.jpg), [3840x2160](../responsive-layouts/captures/CUS-01/3840x2160.jpg)

## Implementation acceptance criteria

- The list never shows a full national ID, an address, or a date of birth
- The search text never appears in the URL or browser history
- Add customer and row actions are absent without their permissions
- No suspend or deactivate action appears for a customer that is not active
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
