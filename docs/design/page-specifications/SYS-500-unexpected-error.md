# SYS-500 — Unexpected error

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | System |
| Kind | page |
| Route or entry point | in place of a page that failed |
| Opens over | — |
| Required permissions | none |
| Default roles that qualify | Not restricted by permission (see Entry). |
| Business rules | BR-IDM-07 |
| API contracts | — |
| Prototype | [open](../prototype/app.html#/SYS-500) |

## Purpose and entry

Report an unexpected failure safely and offer recovery.

Entry: A 500 on a page read, or an error caught by the page boundary.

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

- Try again — page permission — repeats the read
- Go to your home page — any authenticated
- Copy request ID — any — copies it

## Validation

No input is accepted.

## Interaction

- No stack trace or technical detail is shown.
- This retry is for reads; financial submissions follow the recovery flow (TXN-03).

## States

| State | Behaviour |
|---|---|
| `default` | INTERNAL_ERROR on a read; retry and request ID. |
| `retrying` | Retry in progress. |
| `non-retryable` | The application cannot recover by retrying; request ID and home link. |

Success: The employee recovers or reaches a permitted page.

## Accessibility

- The title is the page heading and receives focus.
- Meaning is given by text and icon.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/SYS-500-unexpected-error-desktop.svg), [mobile wireframe](../wireframes/SYS-500-unexpected-error-mobile.svg)
- High fidelity: [default-1440](../screenshots/SYS-500/default-1440.jpg), [default-390](../screenshots/SYS-500/default-390.jpg), [non-retryable-1440](../screenshots/SYS-500/non-retryable-1440.jpg), [retrying-1440](../screenshots/SYS-500/retrying-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- The request ID is shown and copyable when the server provides one.
- The non-retryable variant offers no retry.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
