# SHL-01 — Shell with expanded sidebar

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
| Prototype | [open](../prototype/app.html#/SHL-01) |

## Purpose and entry

Frame every authenticated page with permission-aware navigation.

Entry: Any authenticated page.

## Page anatomy

- Skip link
- Sidebar: brand, grouped navigation, collapse button
- Top bar: breadcrumbs, user menu
- Main content

## Visual hierarchy

Page title, then content; navigation stays visually quiet.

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

- Open a navigation item — its view permission — opens the page
- Collapse sidebar — any — switches to the icon rail

## Validation

No input is accepted.

## Interaction

- The current item has aria-current and an accent bar.
- Collapse choice is remembered for the browser tab session as a convenience.

## States

| State | Behaviour |
|---|---|
| `default` | Desktop sidebar expanded with labels and group headings. |

Success: Not applicable: navigation only.

## Accessibility

- Skip to main content is the first focusable element.
- Landmarks are labelled.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/SHL-01-shell-with-expanded-sidebar-desktop.svg), [mobile wireframe](../wireframes/SHL-01-shell-with-expanded-sidebar-mobile.svg)
- High fidelity: [default-1440](../screenshots/SHL-01/default-1440.jpg), [default-390](../screenshots/SHL-01/default-390.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Each default role sees exactly the items of the visibility table.
- A group with no permitted item is not rendered.
- Until settings are available the product name is shown.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
