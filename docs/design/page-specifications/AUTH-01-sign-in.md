# AUTH-01 — Sign in

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Authentication |
| Kind | page |
| Route or entry point | /login |
| Opens over | — |
| Required permissions | none |
| Default roles that qualify | Not restricted by permission (see Entry). |
| Business rules | BR-AUTH-01, BR-AUTH-02, BR-AUTH-03, BR-AUTH-09 |
| API contracts | API-01 |
| Prototype | [open](../prototype/app.html#/AUTH-01) |

## Purpose and entry

Let an active, activated employee sign in.

Entry: Opening the application without a session, signing out, or a session ending.

## Page anatomy

- Brand panel (desktop) or brand line (smaller screens)
- Title and one-line explanation
- Status message when relevant
- Email, password with reveal, Remember Me
- Primary Sign in button
- Forgot password link

## Visual hierarchy

Title, then any status message, then the two fields and the primary button.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Brand panel on the left (5/12), centered card on the right. |
| Tablet (768–1023px) | Centered card below the brand line. |
| Mobile (below 768px) | Full-width card with 16px gutters; the page scrolls if the keyboard covers it. |
| Wide and UltraWide (1920px and above) | Same two columns; the card keeps its maximum width. |

## Components and tokens

- AuthLayout
- TextField
- PasswordField
- Checkbox
- Button
- Alert

Catalog sections: [application-shell](../component-catalog/application-shell.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md), [feedback-and-overlays](../component-catalog/feedback-and-overlays.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Response: accessToken, expiresInSeconds, user (Me).

## User actions

- Sign in — public — opens the intended route, otherwise the first permitted page
- Forgot your password — public — opens /forgot-password
- Show or hide password — public — toggles the field type

## Validation

- Email required and shaped like an email address, at most 254 characters.
- Password required; no policy hints or length rules are applied at sign-in.

## Interaction

- Enter submits. The button is disabled while submitting.
- After a failure the password is cleared and focus moves to it.
- The intended route is accepted only as an internal application path.
- Auth requests are never retried through the refresh interceptor.

## States

| State | Behaviour |
|---|---|
| `default` | Empty form. |
| `error` | One generic message for every credential failure; email kept, password cleared. |
| `rate-limited` | Server answered RATE_LIMITED; wait and try again, with no countdown. |
| `signed-out` | Confirmation after sign-out. |
| `session-expired` | Session ended; the intended route is restored after sign-in. |
| `password-changed` | Shown after a password change revoked all sessions. |
| `submitting` | Fields read-only, button busy and disabled. |
| `unavailable` | Network failure or 5xx; retry by submitting again. |

Success: The employee lands on the intended or first permitted page.

## Accessibility

- autocomplete username and current-password so password managers work.
- Failure messages are announced (alert role) and never rely on colour.
- The reveal button has a name and a pressed state.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/AUTH-01-sign-in-desktop.svg), [mobile wireframe](../wireframes/AUTH-01-sign-in-mobile.svg)
- High fidelity: [default-1440](../screenshots/AUTH-01/default-1440.jpg), [default-390](../screenshots/AUTH-01/default-390.jpg), [error-1440](../screenshots/AUTH-01/error-1440.jpg), [password-changed-1440](../screenshots/AUTH-01/password-changed-1440.jpg), [rate-limited-1440](../screenshots/AUTH-01/rate-limited-1440.jpg), [session-expired-1440](../screenshots/AUTH-01/session-expired-1440.jpg), [signed-out-1440](../screenshots/AUTH-01/signed-out-1440.jpg), [submitting-1440](../screenshots/AUTH-01/submitting-1440.jpg), [unavailable-1440](../screenshots/AUTH-01/unavailable-1440.jpg)
- Every viewport: [320x568](../responsive-layouts/captures/AUTH-01/320x568.jpg), [360x800](../responsive-layouts/captures/AUTH-01/360x800.jpg), [375x667](../responsive-layouts/captures/AUTH-01/375x667.jpg), [390x844](../responsive-layouts/captures/AUTH-01/390x844.jpg), [414x896](../responsive-layouts/captures/AUTH-01/414x896.jpg), [430x932](../responsive-layouts/captures/AUTH-01/430x932.jpg), [480x854](../responsive-layouts/captures/AUTH-01/480x854.jpg), [600x960](../responsive-layouts/captures/AUTH-01/600x960.jpg), [640x900](../responsive-layouts/captures/AUTH-01/640x900.jpg), [768x1024](../responsive-layouts/captures/AUTH-01/768x1024.jpg), [820x1180](../responsive-layouts/captures/AUTH-01/820x1180.jpg), [1024x768](../responsive-layouts/captures/AUTH-01/1024x768.jpg), [1280x720](../responsive-layouts/captures/AUTH-01/1280x720.jpg), [1366x768](../responsive-layouts/captures/AUTH-01/1366x768.jpg), [1440x900](../responsive-layouts/captures/AUTH-01/1440x900.jpg), [1536x864](../responsive-layouts/captures/AUTH-01/1536x864.jpg), [1920x1080](../responsive-layouts/captures/AUTH-01/1920x1080.jpg), [2560x1440](../responsive-layouts/captures/AUTH-01/2560x1440.jpg), [3440x1440](../responsive-layouts/captures/AUTH-01/3440x1440.jpg), [3840x2160](../responsive-layouts/captures/AUTH-01/3840x2160.jpg)

## Implementation acceptance criteria

- Unknown email, wrong password, inactive, pending, and over-long password show the same message.
- There is no registration link and no second factor.
- A session expiry causes one redirect and returns to the intended route after sign-in.
- Remember Me is unchecked by default and sent as rememberMe.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
