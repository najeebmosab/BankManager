# AUTH-02 — Forgot password

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Authentication |
| Kind | page |
| Route or entry point | /forgot-password |
| Opens over | — |
| Required permissions | none |
| Default roles that qualify | Not restricted by permission (see Entry). |
| Business rules | BR-AUTH-07, BR-AUTH-08, BR-AUTH-10 |
| API contracts | API-06 |
| Prototype | [open](../prototype/app.html#/AUTH-02) |

## Purpose and entry

Request password-reset or activation instructions without revealing accounts.

Entry: Forgot password link on sign-in, or the request-new-link action of an invalid link.

## Page anatomy

- Title and explanation
- Status message when relevant
- Email field
- Send button
- Back to sign in

## Visual hierarchy

Title, email field, primary button.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Same authentication layout as sign-in. |
| Tablet (768–1023px) | Centered card. |
| Mobile (below 768px) | Full-width card. |
| Wide and UltraWide (1920px and above) | Card keeps its maximum width. |

## Components and tokens

- AuthLayout
- TextField
- Button
- Alert

Catalog sections: [application-shell](../component-catalog/application-shell.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md), [feedback-and-overlays](../component-catalog/feedback-and-overlays.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Request: email. Response 202: fixed message.

## User actions

- Send instructions — public — shows the neutral confirmation
- Back to sign in — public — opens /login

## Validation

- Email required and shaped like an email address.

## Interaction

- On success the form is replaced by the confirmation and focus moves to its heading.
- The confirmation never differs by account existence, status, or cooldown.

## States

| State | Behaviour |
|---|---|
| `default` | Email field. |
| `submitting` | Field read-only, button busy. |
| `sent` | The same neutral confirmation for every email. |
| `rate-limited` | RATE_LIMITED; wording does not reveal whether the account exists. |
| `unavailable` | Network failure or 5xx; the request can be sent again. |

Success: The neutral confirmation is shown.

## Accessibility

- The confirmation is announced as a status.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/AUTH-02-forgot-password-desktop.svg), [mobile wireframe](../wireframes/AUTH-02-forgot-password-mobile.svg)
- High fidelity: [default-1440](../screenshots/AUTH-02/default-1440.jpg), [default-390](../screenshots/AUTH-02/default-390.jpg), [rate-limited-1440](../screenshots/AUTH-02/rate-limited-1440.jpg), [sent-1440](../screenshots/AUTH-02/sent-1440.jpg), [submitting-1440](../screenshots/AUTH-02/submitting-1440.jpg), [unavailable-1440](../screenshots/AUTH-02/unavailable-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Existing, unknown, inactive, and pending emails produce identical screens.
- The confirmation text equals the API-06 message.
- No link or token is ever shown in the interface.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
