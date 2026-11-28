# SYS-403 — Access denied

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | System |
| Kind | page |
| Route or entry point | /403 |
| Opens over | — |
| Required permissions | none |
| Default roles that qualify | Not restricted by permission (see Entry). |
| Business rules | BR-RBAC-01, BR-RBAC-02 |
| API contracts | API-04 |
| Prototype | [open](../prototype/app.html#/SYS-403) |

## Purpose and entry

Explain a refused route and offer a permitted destination.

Entry: Opening a route without its permission.

## Page anatomy

- Icon
- Title (page heading)
- Short explanation
- Actions

## Visual hierarchy

Title, explanation, primary action.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Centered block in the content area. |
| Tablet (768–1023px) | Centered block. |
| Mobile (below 768px) | Centered block; actions wrap. |
| Wide and UltraWide (1920px and above) | Centered block with a limited text measure. |

## Components and tokens

- EmptyState
- Button

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

None.

## User actions

- Go to your home page — any authenticated — first permitted item, otherwise the profile

## Validation

No input is accepted.

## Interaction

- The page does not name or request the protected data.

## States

| State | Behaviour |
|---|---|
| `default` | Explanation and a link to the first permitted page. |

Success: The employee recovers or reaches a permitted page.

## Accessibility

- The title is the page heading and receives focus.
- Meaning is given by text and icon.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/SYS-403-access-denied-desktop.svg), [mobile wireframe](../wireframes/SYS-403-access-denied-mobile.svg)
- High fidelity: [default-1440](../screenshots/SYS-403/default-1440.jpg), [default-390](../screenshots/SYS-403/default-390.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- The link follows the landing rule for every role.
- No request for the protected resource is sent.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
