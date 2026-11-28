# ROL-D3 — Delete role

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Roles |
| Kind | dialog |
| Route or entry point | dialog on /roles |
| Opens over | ROL-01 |
| Required permissions | `roles.delete` |
| Default roles that qualify | System Administrator |
| Business rules | BR-RBAC-04, BR-RBAC-05, BR-RBAC-09, BR-CON-05 |
| API contracts | API-39 |
| Prototype | [open](../prototype/app.html#/ROL-D3) |

## Purpose and entry

Confirm deletion of an unassigned, unprotected role.

Entry: Row menu or role details.

## Page anatomy

- Title and warning
- Role summary
- Server error
- Cancel and Delete role

## Visual hierarchy

Which role, then the irreversible action.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Small centred dialog. |
| Tablet (768–1023px) | Small centred dialog. |
| Mobile (below 768px) | Bottom sheet. |
| Wide and UltraWide (1920px and above) | Same small dialog. |

## Components and tokens

- ConfirmDialog
- SubjectSummary
- Alert

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [financial-and-audit](../component-catalog/financial-and-audit.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Role: name, permissionKeys count, assignedEmployeeCount, isSystemRole

## User actions

- Delete role — roles.delete and allowedActions.delete — deletes the role

## Validation

No input is accepted.

## Interaction

- ROLE_IN_USE removes the destructive action and offers a reload.

## States

| State | Behaviour |
|---|---|
| `default` | Unassigned role: destructive confirmation |
| `role-in-use` | ROLE_IN_USE: reason shown, only Close |
| `protected` | PROTECTED_ROLE: read-only, only Close |
| `privilege-escalation` | PRIVILEGE_ESCALATION_DENIED |
| `concurrent` | CONCURRENT_MODIFICATION; may resubmit |
| `submitting` | Controls disabled; the dialog cannot be dismissed |
| `outcome-unknown` | TRANSACTION_OUTCOME_UNKNOWN; verify first |

Success: Toast and return to the role list.

## Accessibility

- Uses the alertdialog role.
- Errors are announced.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/ROL-D3-delete-role-desktop.svg), [mobile wireframe](../wireframes/ROL-D3-delete-role-mobile.svg)
- High fidelity: [concurrent-1440](../screenshots/ROL-D3/concurrent-1440.jpg), [default-1440](../screenshots/ROL-D3/default-1440.jpg), [default-390](../screenshots/ROL-D3/default-390.jpg), [outcome-unknown-1440](../screenshots/ROL-D3/outcome-unknown-1440.jpg), [privilege-escalation-1440](../screenshots/ROL-D3/privilege-escalation-1440.jpg), [protected-1440](../screenshots/ROL-D3/protected-1440.jpg), [role-in-use-1440](../screenshots/ROL-D3/role-in-use-1440.jpg), [submitting-1440](../screenshots/ROL-D3/submitting-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- ROLE_IN_USE and PROTECTED_ROLE are explained and nothing is deleted.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
