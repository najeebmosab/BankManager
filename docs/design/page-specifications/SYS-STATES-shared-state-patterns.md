# SYS-STATES — Shared state patterns

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | System |
| Kind | page |
| Route or entry point | reference: used inside every page |
| Opens over | — |
| Required permissions | none |
| Default roles that qualify | Not restricted by permission (see Entry). |
| Business rules | — |
| API contracts | — |
| Prototype | [open](../prototype/app.html#/SYS-STATES) |

## Purpose and entry

Define the shared loading, empty, error, permission, and feedback patterns.

Entry: Reference screen of the design; not a product route.

## Page anatomy

- Header
- One block per pattern

## Visual hierarchy

Pattern name, then its example.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Two columns of pattern cards. |
| Tablet (768–1023px) | One or two columns. |
| Mobile (below 768px) | One column. |
| Wide and UltraWide (1920px and above) | Cards fill the grid without stretching text lines excessively. |

## Components and tokens

- Skeleton
- EmptyState
- ErrorState
- Alert
- Toast
- DataTable

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [data-display](../component-catalog/data-display.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Error envelope: code, message, requestId.

## User actions

- Try again — page permission — repeats the read
- Clear search and filters — page permission — resets to page 1

## Validation

No input is accepted.

## Interaction

- Skeletons match the final layout; there are no spinner-only pages.
- Filtered-empty differs from no-data.
- After TRANSACTION_OUTCOME_UNKNOWN on a non-financial save, refetch and verify before resubmitting.

## States

| State | Behaviour |
|---|---|
| `default` | Permission, disabled, validation, and success patterns. |
| `loading` | Skeletons that match the final layout. |
| `empty` | No data yet, with the primary action when permitted. |
| `no-results` | Filters exclude everything; offers to clear them. |
| `error` | Error with retry and request ID. |
| `updating` | Filter change keeps previous rows, marked as updating. |

Success: Toast and refreshed data.

## Accessibility

- Loading and updating are announced.
- Disabled controls have a visible reason.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/SYS-STATES-shared-state-patterns-desktop.svg), [mobile wireframe](../wireframes/SYS-STATES-shared-state-patterns-mobile.svg)
- High fidelity: [default-1440](../screenshots/SYS-STATES/default-1440.jpg), [default-390](../screenshots/SYS-STATES/default-390.jpg), [empty-1440](../screenshots/SYS-STATES/empty-1440.jpg), [error-1440](../screenshots/SYS-STATES/error-1440.jpg), [loading-1440](../screenshots/SYS-STATES/loading-1440.jpg), [no-results-1440](../screenshots/SYS-STATES/no-results-1440.jpg), [updating-1440](../screenshots/SYS-STATES/updating-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Every list page implements loading, empty, filtered-empty, error, and updating.
- No pattern relies on colour alone.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
