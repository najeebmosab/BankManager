# SHL-04 — User menu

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
| Business rules | BR-AUTH-09 |
| API contracts | API-02, API-04 |
| Prototype | [open](../prototype/app.html#/SHL-04) |

## Purpose and entry

Give every employee access to profile, password, and sign-out.

Entry: Any authenticated page.

## Page anatomy

- Trigger: initials, name, role
- Menu header: name, email, role
- My profile
- Change password
- Sign out

## Visual hierarchy

Identity, then actions; Sign out is last.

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

- My profile — any active employee — opens /profile
- Change password — any active employee — opens the password form
- Sign out — any — revokes the session, clears user caches, opens sign-in

## Validation

No input is accepted.

## Interaction

- Arrow keys, Home, and End move; Escape closes and returns focus.
- On small screens the trigger shows only initials.

## States

| State | Behaviour |
|---|---|
| `default` | Menu open with identity and three actions. |

Success: Not applicable: navigation only.

## Accessibility

- The trigger is named for the account and exposes the menu state.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/SHL-04-user-menu-desktop.svg), [mobile wireframe](../wireframes/SHL-04-user-menu-mobile.svg)
- High fidelity: [default-1440](../screenshots/SHL-04/default-1440.jpg), [default-390](../screenshots/SHL-04/default-390.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- The menu is the same for every role.
- Sign out clears cached user data and shows the signed-out state.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
