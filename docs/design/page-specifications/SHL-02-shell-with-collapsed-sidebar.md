# SHL-02 — Shell with collapsed sidebar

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
| Business rules | BR-RBAC-02, BR-RBAC-10 |
| API contracts | API-04, API-48 |
| Prototype | [open](../prototype/app.html#/SHL-02) |

## Purpose and entry

Give content more width while keeping navigation one action away.

Entry: Any authenticated page.

## Page anatomy

- Icon rail
- Group separators
- Expand button
- Top bar
- Main content

## Visual hierarchy

Content first; the rail is secondary.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Full sidebar (collapsible), top bar with breadcrumbs and user menu, content area. |
| Tablet (768–1023px) | Icon rail with tooltips; top bar and content. |
| Mobile (below 768px) | Top bar with menu button and brand; navigation in a drawer. |
| Wide and UltraWide (1920px and above) | Sidebar unchanged; content is centered up to its maximum width. |

## Components and tokens

- AppShell
- SidebarNav
- Topbar
- Breadcrumbs
- UserMenu

Catalog sections: [application-shell](../component-catalog/application-shell.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Me: firstName, lastName, email, role.name, permissions.
- Settings: bankName.

## User actions

- Expand sidebar — any — restores labels (desktop)

## Validation

No input is accepted.

## Interaction

- Tooltips show on hover and keyboard focus.
- Width change animates briefly.

## States

| State | Behaviour |
|---|---|
| `default` | Icon rail with tooltips on hover and focus. |

Success: Not applicable: navigation only.

## Accessibility

- Each icon link keeps its accessible name.
- The toggle exposes its pressed state; reduced motion removes the animation.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/SHL-02-shell-with-collapsed-sidebar-desktop.svg), [mobile wireframe](../wireframes/SHL-02-shell-with-collapsed-sidebar-mobile.svg)
- High fidelity: [default-1440](../screenshots/SHL-02/default-1440.jpg), [default-390](../screenshots/SHL-02/default-390.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Tablet widths always use the rail.
- No label is clipped and every item is keyboard reachable.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
