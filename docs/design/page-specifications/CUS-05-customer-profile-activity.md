# CUS-05 — Customer profile: activity

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Customers |
| Kind | page |
| Route or entry point | /customers/:id?section=activity |
| Opens over | — |
| Required permissions | `customers.view` + `auditLogs.view` |
| Default roles that qualify | System Administrator, Bank Manager, Auditor |
| Business rules | BR-AUD-03, BR-AUD-05, BR-RBAC-08 |
| API contracts | API-10, API-47 |
| Prototype | [open](../prototype/app.html#/CUS-05) |

## Purpose and entry

See who changed this customer record and when.

Entry: The Activity tab of the customer profile.

## Page anatomy

- Profile header and tabs
- Scope sentence
- Action and date filters
- Activity table
- Pagination

## Visual hierarchy

Action, then who and when.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Header and actions, tabs, then the section content. |
| Tablet (768–1023px) | Actions wrap under the name; tabs wrap if needed. |
| Mobile (below 768px) | Actions fill the width; tabs wrap to two lines; tables become record lists. |
| Wide and UltraWide (1920px and above) | Content keeps a readable width and does not stretch values apart. |

## Components and tokens

- Tabs
- FilterBar
- DataTable
- Pagination

Catalog sections: [actions-and-navigation](../component-catalog/actions-and-navigation.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [data-display](../component-catalog/data-display.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- AuditLog: id, employee, action, changes (field names), createdAt; queried with entityType=Customer and entityId

## User actions

- Open row — auditLogs.view — opens AUD-02

## Validation

- from and to are Asia/Jerusalem business dates with from not after to

## Interaction

- A tab is present only when the role holds all its permissions; a hidden section sends no request
- Action, dates, order, and page live in the URL; filter changes return to page 1

## States

| State | Behaviour |
|---|---|
| `default` | First page of recorded activity |
| `loading` | Header and tabs stay; the section shows a table skeleton |
| `empty` | This customer has no recorded activity |
| `no-results` | Filters match nothing; offers to clear them |
| `error` | Section request failed; header and tabs stay usable |
| `updating` | Previous rows stay visible and are marked as updating |

Success: Not applicable: read-only.

## Accessibility

- Row link name includes action and time

## Visual references

- Wireframes: [desktop wireframe](../wireframes/CUS-05-customer-profile-activity-desktop.svg), [mobile wireframe](../wireframes/CUS-05-customer-profile-activity-mobile.svg)
- High fidelity: [default-1440](../screenshots/CUS-05/default-1440.jpg), [default-390](../screenshots/CUS-05/default-390.jpg), [empty-1440](../screenshots/CUS-05/empty-1440.jpg), [error-1440](../screenshots/CUS-05/error-1440.jpg), [loading-1440](../screenshots/CUS-05/loading-1440.jpg), [no-results-1440](../screenshots/CUS-05/no-results-1440.jpg), [updating-1440](../screenshots/CUS-05/updating-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- The tab and API-47 are absent without auditLogs.view
- No personal value appears; redacted fields show their name only
- Only events whose entity is this customer are listed
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
