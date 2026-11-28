# AUTH-04 — Account activation

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Authentication |
| Kind | page |
| Route or entry point | /reset-password |
| Opens over | — |
| Required permissions | none |
| Default roles that qualify | Not restricted by permission (see Entry). |
| Business rules | BR-AUTH-06, BR-AUTH-07, BR-AUTH-08, BR-AUTH-09 |
| API contracts | API-07 |
| Prototype | [open](../prototype/app.html#/AUTH-04) |

## Purpose and entry

Let a new employee set the first password.

Entry: The link in an activation message.

## Page anatomy

- Title and explanation
- New password with policy hint
- Confirmation
- Primary button
- Back to sign in

## Visual hierarchy

Title, policy hint, the two fields, primary button.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Same authentication layout as sign-in. |
| Tablet (768–1023px) | Centered card. |
| Mobile (below 768px) | Full-width card; hints wrap. |
| Wide and UltraWide (1920px and above) | Card keeps its maximum width. |

## Components and tokens

- AuthLayout
- PasswordField
- Button
- Alert

Catalog sections: [application-shell](../component-catalog/application-shell.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md), [feedback-and-overlays](../component-catalog/feedback-and-overlays.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Request: token (from the URL fragment, body only), newPassword.

## User actions

- Save password — public with token — shows success
- Request a new link — public — opens /forgot-password
- Go to sign in — public — opens /login

## Validation

- At least 15 characters (code points) and at most 72 UTF-8 bytes after NFC; no NUL.
- Confirmation must match; it is not sent to the server.
- Common passwords are refused by the server.

## Interaction

- The token is read from the URL fragment, removed from the address bar immediately, and sent only in the request body.
- No truncation and no maxlength attribute that would silently cut input.
- Paste is allowed.

## States

| State | Behaviour |
|---|---|
| `default` | New password and confirmation with policy hints. |
| `submitting` | Fields read-only, button busy. |
| `policy-error` | PASSWORD_POLICY_VIOLATION shown inline on the new password. |
| `byte-limit` | The 72-byte message for a non-Latin password that is too long. |
| `invalid` | INVALID_OR_EXPIRED_TOKEN or no token; one generic state with a new-link action. |
| `success` | Password saved; no automatic sign-in. |
| `rate-limited` | RATE_LIMITED; wait and try again. |
| `unavailable` | Network failure or 5xx; the outcome may be unknown. |

Success: A success message with a sign-in button; the employee is not signed in.

## Accessibility

- The policy hint is linked to the field with aria-describedby.
- Errors are text with an icon and receive focus on the first invalid field.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/AUTH-04-account-activation-desktop.svg), [mobile wireframe](../wireframes/AUTH-04-account-activation-mobile.svg)
- High fidelity: [byte-limit-1440](../screenshots/AUTH-04/byte-limit-1440.jpg), [default-1440](../screenshots/AUTH-04/default-1440.jpg), [default-390](../screenshots/AUTH-04/default-390.jpg), [invalid-1440](../screenshots/AUTH-04/invalid-1440.jpg), [policy-error-1440](../screenshots/AUTH-04/policy-error-1440.jpg), [rate-limited-1440](../screenshots/AUTH-04/rate-limited-1440.jpg), [submitting-1440](../screenshots/AUTH-04/submitting-1440.jpg), [success-1440](../screenshots/AUTH-04/success-1440.jpg), [unavailable-1440](../screenshots/AUTH-04/unavailable-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Invalid, expired, used, and missing tokens show the same generic state.
- The 72-byte message appears for an over-long non-Latin password.
- Success never creates a session.
- No registration fields (name, email, role) are offered.
- If the link cannot indicate activation, the neutral wording of AUTH-03 is used.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
