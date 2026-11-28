# SET-01 — Bank settings

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Settings |
| Kind | page |
| Route or entry point | /settings |
| Opens over | — |
| Required permissions | `settings.manage` |
| Default roles that qualify | System Administrator |
| Business rules | BR-SET-01, BR-SET-02 |
| API contracts | API-48, API-49 |
| Prototype | [open](../prototype/app.html#/SET-01) |

## Purpose and entry

Change the bank name and show the fixed currency and time zone.

Entry: Sidebar item Settings.

## Page anatomy

- Page header
- Bank name form
- Read-only currency and time zone
- Update metadata

## Visual hierarchy

Editable name first, fixed values second.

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
- Alert

Catalog sections: [application-shell](../component-catalog/application-shell.md), [data-display](../component-catalog/data-display.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [feedback-and-overlays](../component-catalog/feedback-and-overlays.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Settings: bankName, currency, timezone, updatedBy, updatedAt (metadata only with settings.manage)

## User actions

- Save changes — settings.manage — updates the bank name
- Discard changes — settings.manage — restores saved values

## Validation

- Bank name: required, 2 to 100 characters.
- Only bankName is sent.

## Interaction

- Leaving the page with unsaved changes asks for confirmation.
- Concurrent saves follow last write wins.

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

Success: Toast; the shell shows the new name.

## Accessibility

- Read-only fields remain focusable and are explained.
- Errors are linked to the field.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/SET-01-bank-settings-desktop.svg), [mobile wireframe](../wireframes/SET-01-bank-settings-mobile.svg)
- High fidelity: [default-1440](../screenshots/SET-01/default-1440.jpg), [default-390](../screenshots/SET-01/default-390.jpg), [error-1440](../screenshots/SET-01/error-1440.jpg), [loading-1440](../screenshots/SET-01/loading-1440.jpg), [outcome-unknown-1440](../screenshots/SET-01/outcome-unknown-1440.jpg), [save-error-1440](../screenshots/SET-01/save-error-1440.jpg), [saved-1440](../screenshots/SET-01/saved-1440.jpg), [submitting-1440](../screenshots/SET-01/submitting-1440.jpg), [validation-1440](../screenshots/SET-01/validation-1440.jpg)
- Every viewport: [320x568](../responsive-layouts/captures/SET-01/320x568.jpg), [360x800](../responsive-layouts/captures/SET-01/360x800.jpg), [375x667](../responsive-layouts/captures/SET-01/375x667.jpg), [390x844](../responsive-layouts/captures/SET-01/390x844.jpg), [414x896](../responsive-layouts/captures/SET-01/414x896.jpg), [430x932](../responsive-layouts/captures/SET-01/430x932.jpg), [480x854](../responsive-layouts/captures/SET-01/480x854.jpg), [600x960](../responsive-layouts/captures/SET-01/600x960.jpg), [640x900](../responsive-layouts/captures/SET-01/640x900.jpg), [768x1024](../responsive-layouts/captures/SET-01/768x1024.jpg), [820x1180](../responsive-layouts/captures/SET-01/820x1180.jpg), [1024x768](../responsive-layouts/captures/SET-01/1024x768.jpg), [1280x720](../responsive-layouts/captures/SET-01/1280x720.jpg), [1366x768](../responsive-layouts/captures/SET-01/1366x768.jpg), [1440x900](../responsive-layouts/captures/SET-01/1440x900.jpg), [1536x864](../responsive-layouts/captures/SET-01/1536x864.jpg), [1920x1080](../responsive-layouts/captures/SET-01/1920x1080.jpg), [2560x1440](../responsive-layouts/captures/SET-01/2560x1440.jpg), [3440x1440](../responsive-layouts/captures/SET-01/3440x1440.jpg), [3840x2160](../responsive-layouts/captures/SET-01/3840x2160.jpg)

## Implementation acceptance criteria

- Currency and time zone cannot be edited or sent.
- No General Preferences exist.
- Unsaved changes are protected.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
