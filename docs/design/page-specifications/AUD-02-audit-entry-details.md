# AUD-02 — Audit entry details

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Audit |
| Kind | dialog |
| Route or entry point | dialog on /audit-logs |
| Opens over | AUD-01 |
| Required permissions | `auditLogs.view` |
| Default roles that qualify | System Administrator, Bank Manager, Auditor |
| Business rules | BR-AUD-03, BR-AUD-04, BR-AUD-05 |
| API contracts | API-47 |
| Prototype | [open](../prototype/app.html#/AUD-02) |

## Purpose and entry

Show one audit entry with its safe change summary.

Entry: Row in the audit log.

## Page anatomy

- Title
- Event facts
- Change comparison
- Close and employee filter

## Visual hierarchy

Action and actor, then changes.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | 800px dialog with a three-column comparison. |
| Tablet (768–1023px) | Same dialog within the viewport. |
| Mobile (below 768px) | Full-screen dialog; the comparison wraps. |
| Wide and UltraWide (1920px and above) | Same dialog. |

## Components and tokens

- Dialog
- DescriptionList
- ChangeDiff

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [data-display](../component-catalog/data-display.md), [financial-and-audit](../component-catalog/financial-and-audit.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- The AuditLog item already returned by the list; there is no single-entry endpoint

## User actions

- Show events by this employee — auditLogs.view — AUD-01 filtered by employeeId
- Copy entity or request ID — auditLogs.view

## Validation

No input is accepted.

## Interaction

- Opens from loaded list data, so it has no loading or error state of its own.

## States

| State | Behaviour |
|---|---|
| `default` | Entry with before and after values |
| `redacted` | Personal fields shown as changed without values |
| `unauthenticated` | No employee: the event happened without a signed-in employee |
| `no-changes` | Event that records no field changes |

Success: Not applicable: read-only.

## Accessibility

- The comparison is a table with Field, Before, and After headers.
- Redacted values are explained in text.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/AUD-02-audit-entry-details-desktop.svg), [mobile wireframe](../wireframes/AUD-02-audit-entry-details-mobile.svg)
- High fidelity: [default-1440](../screenshots/AUD-02/default-1440.jpg), [default-390](../screenshots/AUD-02/default-390.jpg), [no-changes-1440](../screenshots/AUD-02/no-changes-1440.jpg), [redacted-1440](../screenshots/AUD-02/redacted-1440.jpg), [unauthenticated-1440](../screenshots/AUD-02/unauthenticated-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- [REDACTED] fields never show a value.
- A null employee is described as unauthenticated.
- No edit or delete control exists.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
