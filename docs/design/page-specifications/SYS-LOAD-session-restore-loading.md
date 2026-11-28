# SYS-LOAD — Session restore loading

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | System |
| Kind | page |
| Route or entry point | application start |
| Opens over | — |
| Required permissions | none |
| Default roles that qualify | Not restricted by permission (see Entry). |
| Business rules | BR-AUTH-03, BR-AUTH-04, BR-AUTH-05 |
| API contracts | API-03 |
| Prototype | [open](../prototype/app.html#/SYS-LOAD) |

## Purpose and entry

Show progress while the session is restored after a reload.

Entry: Application start or reload.

## Page anatomy

- Brand
- Progress message
- Placeholder rows

## Visual hierarchy

Brand, then the progress message.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Centered block in the content area. |
| Tablet (768–1023px) | Centered block. |
| Mobile (below 768px) | Centered block; actions wrap. |
| Wide and UltraWide (1920px and above) | Centered block with a limited text measure. |

## Components and tokens

- BareLayout
- Spinner
- Skeleton

Catalog sections: [application-shell](../component-catalog/application-shell.md), [feedback-and-overlays](../component-catalog/feedback-and-overlays.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Response: accessToken, expiresInSeconds, user (Me).

## User actions

- Try again — public — repeats restoration after a transient failure

## Validation

No input is accepted.

## Interaction

- Refresh is called once. A definitive 401 opens sign-in with the intended route.
- REFRESH_CONFLICT_RETRY is handled by tab coordination without showing an error.
- Protected content is not rendered before the identity is known.

## States

| State | Behaviour |
|---|---|
| `default` | One refresh call restores the session. |
| `slow` | The call takes longer than usual. |
| `failed` | Transient failure; retry without signing out. |

Success: The intended page appears.

## Accessibility

- The message is a status; the spinner is decorative and stops with reduced motion.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/SYS-LOAD-session-restore-loading-desktop.svg), [mobile wireframe](../wireframes/SYS-LOAD-session-restore-loading-mobile.svg)
- High fidelity: [default-1440](../screenshots/SYS-LOAD/default-1440.jpg), [default-390](../screenshots/SYS-LOAD/default-390.jpg), [failed-1440](../screenshots/SYS-LOAD/failed-1440.jpg), [slow-1440](../screenshots/SYS-LOAD/slow-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- No sign-in form flashes before restoration finishes.
- There is no refresh loop.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
