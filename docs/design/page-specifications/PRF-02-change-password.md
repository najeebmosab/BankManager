# PRF-02 — Change password

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Profile |
| Kind | dialog |
| Route or entry point | dialog on /profile |
| Opens over | PRF-01 |
| Required permissions | none |
| Default roles that qualify | Not restricted by permission (see Entry). |
| Business rules | BR-AUTH-06, BR-AUTH-09, BR-EMP-08 |
| API contracts | API-08 |
| Prototype | [open](../prototype/app.html#/PRF-02) |

## Purpose and entry

Replace the own password and end every session.

Entry: User menu, Change password; password section of My profile.

## Page anatomy

- Title and sign-out warning
- Server message
- Current, new, and confirm fields with hints
- Cancel and Change password

## Visual hierarchy

Consequence first, then fields.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Small centred dialog. |
| Tablet (768–1023px) | Small centred dialog. |
| Mobile (below 768px) | Bottom sheet with a reachable footer. |
| Wide and UltraWide (1920px and above) | Same small dialog. |

## Components and tokens

- Dialog
- PasswordField
- Alert
- ErrorSummary

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [forms-and-selection](../component-catalog/forms-and-selection.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Request: currentPassword, newPassword. The confirmation is checked in the client and not sent

## User actions

- Change password — authentication only — changes the password, signs out, opens sign in

## Validation

- Current password: required.
- New password: at least 15 code points and at most 72 UTF-8 bytes after NFC; no NUL; never trimmed or truncated.
- Common passwords are rejected by the server.
- Confirmation must match.

## Interaction

- Each field has a show or hide control.
- Passwords are cleared when the dialog closes and are never stored.
- All user caches are cleared on success.

## States

| State | Behaviour |
|---|---|
| `default` | Empty fields with policy hints |
| `current-incorrect` | CURRENT_PASSWORD_INCORRECT on the current password field |
| `policy-violation` | PASSWORD_POLICY_VIOLATION, for example a common password |
| `too-long` | Over 72 UTF-8 bytes: field error, nothing is truncated |
| `rate-limited` | RATE_LIMITED: wait before trying again |
| `submitting` | Controls disabled; the dialog cannot be dismissed |
| `server-error` | Request failed: message with request ID, retry allowed |
| `outcome-unknown` | Unconfirmed result: sign in again to find out which password works |

Success: Signed out; sign in shows that the password changed.

## Accessibility

- Hints and errors are associated with their fields.
- Password managers are supported through autocomplete and paste.

## Visual references

- Wireframes: [desktop wireframe](../wireframes/PRF-02-change-password-desktop.svg), [mobile wireframe](../wireframes/PRF-02-change-password-mobile.svg)
- High fidelity: [current-incorrect-1440](../screenshots/PRF-02/current-incorrect-1440.jpg), [default-1440](../screenshots/PRF-02/default-1440.jpg), [default-390](../screenshots/PRF-02/default-390.jpg), [outcome-unknown-1440](../screenshots/PRF-02/outcome-unknown-1440.jpg), [policy-violation-1440](../screenshots/PRF-02/policy-violation-1440.jpg), [rate-limited-1440](../screenshots/PRF-02/rate-limited-1440.jpg), [server-error-1440](../screenshots/PRF-02/server-error-1440.jpg), [submitting-1440](../screenshots/PRF-02/submitting-1440.jpg), [too-long-1440](../screenshots/PRF-02/too-long-1440.jpg)
- Every viewport: not in the representative capture set; covered by automated layout checks

## Implementation acceptance criteria

- Success opens sign in with the password-changed message.
- CURRENT_PASSWORD_INCORRECT and PASSWORD_POLICY_VIOLATION appear on their fields.
- No password appears in a URL, toast, or storage.
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
