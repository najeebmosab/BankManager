# AUTH-05 — Session expired

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Authentication |
| Kind | page |
| Route or entry point | /login (after a definitive 401) |
| Opens over | — |
| Required permissions | none |
| Default roles that qualify | Not restricted by permission (see Entry). |
| Business rules | BR-AUTH-03, BR-AUTH-05, BR-IDM-07 |
| API contracts | API-01, API-03 |
| Prototype | [open](../prototype/app.html#/AUTH-05) |

## Purpose and entry

Explain that the session ended and resume where the employee was.

Entry: A definitive 401 (expired, revoked, or reuse detected) during use or restoration.

## Page anatomy

- Sign-in card
- Session-ended message naming the return page
- Sign-in form

## Visual hierarchy

Session-ended message, then the form.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Same as sign-in. |
| Tablet (768–1023px) | Same as sign-in. |
| Mobile (below 768px) | Same as sign-in. |
| Wide and UltraWide (1920px and above) | Same as sign-in. |

## Components and tokens

- AuthLayout
- Alert
- TextField
- PasswordField
- Checkbox
- Button

Catalog sections: [application-shell](../component-catalog/application-shell.md), [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Intended internal route; no cached user data.

## User actions

- Sign in — public — returns to the intended route when permitted

## Validation

- Same as sign-in.

## Interaction

- Exactly one redirect; no refresh loop.
- All user-specific caches are cleared. Unresolved transaction entries are kept, hidden, for their owner.
- If another employee signs in, an unpermitted intended route falls back to the first permitted page.

## States

| State | Behaviour |
|---|---|
| `default` | Names the page to return to (the page name only, never record data). |
| `no-return-route` | No usable intended route; continues to the first permitted page. |
| `submitting` | Signing in again. |

Success: The employee returns to the intended route.

## Accessibility

- The message is announced on arrival.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/AUTH-05-session-expired-desktop.svg), [mobile wireframe](../wireframes/AUTH-05-session-expired-mobile.svg)
- High fidelity: [default-1440](../screenshots/AUTH-05/default-1440.jpg), [default-390](../screenshots/AUTH-05/default-390.jpg), [no-return-route-1440](../screenshots/AUTH-05/no-return-route-1440.jpg), [submitting-1440](../screenshots/AUTH-05/submitting-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- One redirect per ended session.
- The reason shown is the same for expiry, revocation, and reuse.
- An external or unknown return target is ignored.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
