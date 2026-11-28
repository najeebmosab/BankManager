# SHL-05 — Global feedback

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Shell |
| Kind | page |
| Route or entry point | every authenticated page |
| Opens over | — |
| Required permissions | none |
| Default roles that qualify | Not restricted by permission (see Entry). |
| Business rules | BR-RBAC-10, BR-IDM-07 |
| API contracts | API-04 |
| Prototype | [open](../prototype/app.html#/SHL-05) |

## Purpose and entry

Report outcomes and global conditions consistently.

Entry: Any authenticated page.

## Page anatomy

- Banner area above the page header
- Inline alerts
- Toast region

## Visual hierarchy

Banner first when present; toasts never cover the primary action permanently.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Toasts in a corner; banners span the content width. |
| Tablet (768–1023px) | Same as desktop. |
| Mobile (below 768px) | Toasts span the width; banner text wraps. |
| Wide and UltraWide (1920px and above) | Banners keep the content width. |

## Components and tokens

- Toast
- Alert
- Banner

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Error envelope: code, message, requestId.

## User actions

- Dismiss toast — any — removes it
- Reload permissions after a 403 — automatic — updates navigation and actions

## Validation

No input is accepted.

## Interaction

- Success and information toasts disappear after about 6 seconds; errors stay until dismissed.
- Toasts never take focus.
- The offline banner clears when the connection returns.
- The unresolved-operation warning cannot be dismissed; it clears when every entry is resolved.

## States

| State | Behaviour |
|---|---|
| `default` | Toasts: success and information leave after a few seconds, errors stay. |
| `offline` | Page-level banner while the browser reports no connection. |
| `permissions-changed` | Banner after a 403 caused permissions to be reloaded. |
| `unresolved-operation` | Warning on every page while the employee has a financial operation with no confirmed outcome. |
| `inline-alerts` | The four alert tones inside page content. |

Success: Not applicable: navigation only.

## Accessibility

- A polite live region announces toasts and banners.
- Every message has an icon and text.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/SHL-05-global-feedback-desktop.svg), [mobile wireframe](../wireframes/SHL-05-global-feedback-mobile.svg)
- High fidelity: [default-1440](../screenshots/SHL-05/default-1440.jpg), [default-390](../screenshots/SHL-05/default-390.jpg), [inline-alerts-1440](../screenshots/SHL-05/inline-alerts-1440.jpg), [offline-1440](../screenshots/SHL-05/offline-1440.jpg), [permissions-changed-1440](../screenshots/SHL-05/permissions-changed-1440.jpg), [unresolved-operation-1440](../screenshots/SHL-05/unresolved-operation-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- A 403 on an action reloads permissions and shows the permissions banner.
- While an entry is unresolved, every application page shows the warning with a route to recovery.
- Validation errors are shown inline, not only as toasts.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
