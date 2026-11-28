# SYS-503 — Server unavailable

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | System |
| Kind | page |
| Route or entry point | in place of the application |
| Opens over | — |
| Required permissions | none |
| Default roles that qualify | Not restricted by permission (see Entry). |
| Business rules | — |
| API contracts | API-03 |
| Prototype | [open](../prototype/app.html#/SYS-503) |

## Purpose and entry

Explain that the service cannot answer and allow a retry.

Entry: A 503 during startup or navigation.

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

- Error envelope: code, requestId.

## User actions

- Try again — any — repeats the request

## Validation

No input is accepted.

## Interaction

- The employee is not signed out by a 503.
- No automatic rapid retry; no promised recovery time.

## States

| State | Behaviour |
|---|---|
| `default` | SERVICE_UNAVAILABLE; retry and request ID. |
| `retrying` | Retry in progress. |

Success: The employee recovers or reaches a permitted page.

## Accessibility

- The title is the page heading and receives focus.
- Meaning is given by text and icon.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/SYS-503-server-unavailable-desktop.svg), [mobile wireframe](../wireframes/SYS-503-server-unavailable-mobile.svg)
- High fidelity: [default-1440](../screenshots/SYS-503/default-1440.jpg), [default-390](../screenshots/SYS-503/default-390.jpg), [retrying-1440](../screenshots/SYS-503/retrying-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- A 503 never redirects to sign-in.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
