# SYS-NET — Network failure

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | System |
| Kind | page |
| Route or entry point | where a request got no response |
| Opens over | — |
| Required permissions | none |
| Default roles that qualify | Not restricted by permission (see Entry). |
| Business rules | BR-IDM-07 |
| API contracts | — |
| Prototype | [open](../prototype/app.html#/SYS-NET) |

## Purpose and entry

Handle a request that received no response without claiming an outcome.

Entry: A network error or timeout.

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

- Try again — page permission — repeats a read
- Reload and check — page permission — refetches the record

## Validation

No input is accepted.

## Interaction

- A change is never resubmitted automatically.
- Money operations use the unresolved-transaction recovery (TXN-03), not this screen.

## States

| State | Behaviour |
|---|---|
| `default` | A page read got no response; retry. There is no request ID. |
| `retrying` | Retry in progress. |
| `unconfirmed-change` | A non-financial change got no response: check the record before submitting again. |

Success: The employee recovers or reaches a permitted page.

## Accessibility

- The title is the page heading and receives focus.
- Meaning is given by text and icon.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/SYS-NET-network-failure-desktop.svg), [mobile wireframe](../wireframes/SYS-NET-network-failure-mobile.svg)
- High fidelity: [default-1440](../screenshots/SYS-NET/default-1440.jpg), [default-390](../screenshots/SYS-NET/default-390.jpg), [retrying-1440](../screenshots/SYS-NET/retrying-1440.jpg), [unconfirmed-change-1440](../screenshots/SYS-NET/unconfirmed-change-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- No message says a change failed when the outcome is unknown.
- No request ID is invented when there was no response.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
