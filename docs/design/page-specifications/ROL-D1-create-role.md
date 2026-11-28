# ROL-D1 — Create role

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Roles |
| Kind | dialog |
| Route or entry point | dialog on /roles |
| Opens over | ROL-01 |
| Required permissions | `roles.create` |
| Default roles that qualify | System Administrator |
| Business rules | BR-RBAC-03, BR-RBAC-09 |
| API contracts | API-35, API-37 |
| Prototype | [open](../prototype/app.html#/ROL-D1) |

## Purpose and entry

Create a custom role from permissions the actor holds.

Entry: Create role on the role list or matrix.

## Page anatomy

- Title
- Error summary and server error
- Name and description
- Permissions grouped by module with counts
- Cancel and submit

## Visual hierarchy

Name, then permissions by module.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | 800px dialog; permission groups in two columns; body scrolls between fixed header and footer. |
| Tablet (768–1023px) | 800px or viewport width, whichever is smaller. |
| Mobile (below 768px) | Full-screen dialog, one column, footer always reachable. |
| Wide and UltraWide (1920px and above) | Same 800px width, centred. |

## Components and tokens

- Dialog
- TextField
- TextArea
- PermissionGroup
- Checkbox
- Alert

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [forms-and-selection](../component-catalog/forms-and-selection.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Request: name, description, permissionKeys
- Permission: key, name, module, description

## User actions

- Create role — roles.create — creates the role

## Validation

- Name: required, 2 to 60, unique ignoring case (server).
- Description: optional, at most 250.
- permissionKeys: unique catalog keys.

## Interaction

- Module counts update as boxes change.
- Closing a changed form asks for confirmation.
- Permissions the actor lacks are disabled with a reason.

## States

| State | Behaviour |
|---|---|
| `default` | Ready |
| `limited-actor` | Actor holds fewer permissions: those checkboxes are disabled with the reason |
| `validation` | Name error and error summary |
| `duplicate-name` | DUPLICATE_ROLE_NAME on the name field (case-insensitive) |
| `privilege-escalation` | PRIVILEGE_ESCALATION_DENIED |
| `concurrent` | CONCURRENT_MODIFICATION; may resubmit |
| `submitting` | Controls disabled; the dialog cannot be dismissed |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN; verify first |

Success: Toast, dialog closes, role list refreshes.

## Accessibility

- Each module is a fieldset with a legend.
- Each checkbox is described by its permission description and, when disabled, the reason.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/ROL-D1-create-role-desktop.svg), [mobile wireframe](../wireframes/ROL-D1-create-role-mobile.svg)
- High fidelity: [concurrent-1440](../screenshots/ROL-D1/concurrent-1440.jpg), [default-1440](../screenshots/ROL-D1/default-1440.jpg), [default-390](../screenshots/ROL-D1/default-390.jpg), [duplicate-name-1440](../screenshots/ROL-D1/duplicate-name-1440.jpg), [limited-actor-1440](../screenshots/ROL-D1/limited-actor-1440.jpg), [outcome-unknown-1440](../screenshots/ROL-D1/outcome-unknown-1440.jpg), [privilege-escalation-1440](../screenshots/ROL-D1/privilege-escalation-1440.jpg), [submitting-1440](../screenshots/ROL-D1/submitting-1440.jpg), [validation-1440](../screenshots/ROL-D1/validation-1440.jpg)
- Every viewport: [320x568](../responsive-layouts/captures/ROL-D1/320x568.jpg), [360x800](../responsive-layouts/captures/ROL-D1/360x800.jpg), [375x667](../responsive-layouts/captures/ROL-D1/375x667.jpg), [390x844](../responsive-layouts/captures/ROL-D1/390x844.jpg), [414x896](../responsive-layouts/captures/ROL-D1/414x896.jpg), [430x932](../responsive-layouts/captures/ROL-D1/430x932.jpg), [480x854](../responsive-layouts/captures/ROL-D1/480x854.jpg), [600x960](../responsive-layouts/captures/ROL-D1/600x960.jpg), [640x900](../responsive-layouts/captures/ROL-D1/640x900.jpg), [768x1024](../responsive-layouts/captures/ROL-D1/768x1024.jpg), [820x1180](../responsive-layouts/captures/ROL-D1/820x1180.jpg), [1024x768](../responsive-layouts/captures/ROL-D1/1024x768.jpg), [1280x720](../responsive-layouts/captures/ROL-D1/1280x720.jpg), [1366x768](../responsive-layouts/captures/ROL-D1/1366x768.jpg), [1440x900](../responsive-layouts/captures/ROL-D1/1440x900.jpg), [1536x864](../responsive-layouts/captures/ROL-D1/1536x864.jpg), [1920x1080](../responsive-layouts/captures/ROL-D1/1920x1080.jpg), [2560x1440](../responsive-layouts/captures/ROL-D1/2560x1440.jpg), [3440x1440](../responsive-layouts/captures/ROL-D1/3440x1440.jpg), [3840x2160](../responsive-layouts/captures/ROL-D1/3840x2160.jpg)

## Implementation acceptance criteria

- The dialog is 800px on desktop.
- Unheld permissions cannot be selected.
- DUPLICATE_ROLE_NAME is shown on the name field.
- isSystemRole is never sent.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
