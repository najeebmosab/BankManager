# SHL-03 — Navigation drawer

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
| Prototype | [open](../prototype/app.html#/SHL-03) |

## Purpose and entry

Provide navigation on small screens.

Entry: Any authenticated page.

## Page anatomy

- Scrim
- Drawer panel: brand, close button, grouped navigation

## Visual hierarchy

Current item, then the other items.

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

- Open navigation — any — opens the drawer
- Close, Escape, or scrim — any — closes it and returns focus to the menu button
- Choose an item — its view permission — navigates and closes

## Validation

No input is accepted.

## Interaction

- Focus is trapped in the drawer and the page behind is inert.
- The drawer slides in; reduced motion removes the movement.

## States

| State | Behaviour |
|---|---|
| `default` | Open drawer below 768px; wider screens show the sidebar instead. |

Success: Not applicable: navigation only.

## Accessibility

- Modal dialog named Navigation.
- The menu button exposes aria-expanded.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/SHL-03-navigation-drawer-desktop.svg), [mobile wireframe](../wireframes/SHL-03-navigation-drawer-mobile.svg)
- High fidelity: [default-1440](../screenshots/SHL-03/default-1440.jpg), [default-390](../screenshots/SHL-03/default-390.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- The drawer exists only below 768px.
- All items are reachable by scrolling on a 320 by 568 screen.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
