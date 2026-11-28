# ROL-D2 — Edit role

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Roles |
| Kind | dialog |
| Route or entry point | dialog on /roles |
| Opens over | ROL-01 |
| Required permissions | `roles.update` |
| Default roles that qualify | System Administrator |
| Business rules | BR-RBAC-02, BR-RBAC-03, BR-RBAC-04, BR-RBAC-05, BR-RBAC-09, BR-CON-07 |
| API contracts | API-35, API-36, API-38 |
| Prototype | [open](../prototype/app.html#/ROL-D2) |

## Purpose and entry

Change a role name, description, or permissions within the actor authority.

Entry: Row menu or role details.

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

- Save changes — roles.update and allowedActions.update — updates the role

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
| `protected` | PROTECTED_ROLE: read-only, only Close |
| `concurrent` | CONCURRENT_MODIFICATION; may resubmit |
| `submitting` | Controls disabled; the dialog cannot be dismissed |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN; verify first |

Success: Toast, dialog closes, role list refreshes.

## Accessibility

- Each module is a fieldset with a legend.
- Each checkbox is described by its permission description and, when disabled, the reason.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/ROL-D2-edit-role-desktop.svg), [mobile wireframe](../wireframes/ROL-D2-edit-role-mobile.svg)
- High fidelity: [concurrent-1440](../screenshots/ROL-D2/concurrent-1440.jpg), [default-1440](../screenshots/ROL-D2/default-1440.jpg), [default-390](../screenshots/ROL-D2/default-390.jpg), [duplicate-name-1440](../screenshots/ROL-D2/duplicate-name-1440.jpg), [limited-actor-1440](../screenshots/ROL-D2/limited-actor-1440.jpg), [outcome-unknown-1440](../screenshots/ROL-D2/outcome-unknown-1440.jpg), [privilege-escalation-1440](../screenshots/ROL-D2/privilege-escalation-1440.jpg), [protected-1440](../screenshots/ROL-D2/protected-1440.jpg), [submitting-1440](../screenshots/ROL-D2/submitting-1440.jpg), [validation-1440](../screenshots/ROL-D2/validation-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- The protected role cannot be saved.
- A role holding a permission the actor lacks cannot be edited.
- The number of affected employees is shown.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
