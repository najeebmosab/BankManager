# PRF-01 — My profile

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Profile |
| Kind | page |
| Route or entry point | /profile |
| Opens over | — |
| Required permissions | none |
| Default roles that qualify | Not restricted by permission (see Entry). |
| Business rules | BR-EMP-05, BR-EMP-08, BR-AUD-01 |
| API contracts | API-04, API-05 |
| Prototype | [open](../prototype/app.html#/PRF-01) |

## Purpose and entry

Let every active employee review their account and edit name and phone.

Entry: User menu, My profile; landing page when no navigation item is permitted.

## Page anatomy

- Page header
- Editable personal information
- Read-only account information
- Password section

## Visual hierarchy

Editable fields, then account facts, then password.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Single narrow column: editable form, then read-only information. |
| Tablet (768–1023px) | Single column. |
| Mobile (below 768px) | Single column; actions wrap and stay after the fields. |
| Wide and UltraWide (1920px and above) | Same narrow column. |

## Components and tokens

- PageHeader
- Card
- TextField
- DescriptionList
- Alert
- ErrorSummary

Catalog sections: [application-shell](../component-catalog/application-shell.md), [data-display](../component-catalog/data-display.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [feedback-and-overlays](../component-catalog/feedback-and-overlays.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Me: firstName, lastName, phone, email, employeeNumber, role.name, lastLoginAt
- Status is Active by definition: only active employees can sign in

## User actions

- Save changes — authentication only — updates the profile
- Change password — authentication only — PRF-02

## Validation

- First and last name: required, 1 to 50.
- Phone: required, optional + and 7 to 15 digits.
- Only changed fields are sent; at least one is required.

## Interaction

- Leaving with unsaved changes asks for confirmation.

## States

| State | Behaviour |
|---|---|
| `default` | Current values; saving or leaving with edits is protected |
| `loading` | Skeleton |
| `error` | Load failed: retry and request ID |
| `validation` | Linked field errors |
| `submitting` | Buttons disabled while saving |
| `save-error` | The server rejected or failed the save; typed values are kept |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN: reload and verify before saving again |
| `saved` | Saved values with a confirmation |

Success: Toast; the user menu shows the new name.

## Accessibility

- Autocomplete tokens identify name and phone fields.
- Error summary links to fields.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/PRF-01-my-profile-desktop.svg), [mobile wireframe](../wireframes/PRF-01-my-profile-mobile.svg)
- High fidelity: [default-1440](../screenshots/PRF-01/default-1440.jpg), [default-390](../screenshots/PRF-01/default-390.jpg), [error-1440](../screenshots/PRF-01/error-1440.jpg), [loading-1440](../screenshots/PRF-01/loading-1440.jpg), [outcome-unknown-1440](../screenshots/PRF-01/outcome-unknown-1440.jpg), [save-error-1440](../screenshots/PRF-01/save-error-1440.jpg), [saved-1440](../screenshots/PRF-01/saved-1440.jpg), [submitting-1440](../screenshots/PRF-01/submitting-1440.jpg), [validation-1440](../screenshots/PRF-01/validation-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Only firstName, lastName, and phone can be sent.
- Email, employee number, role, and status are read-only.
- Available to every active employee.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
