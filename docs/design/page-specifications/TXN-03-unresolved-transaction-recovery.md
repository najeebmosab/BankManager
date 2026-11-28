# TXN-03 — Unresolved transaction recovery

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Transactions |
| Kind | page |
| Route or entry point | recovery view reachable from any page while an entry is unresolved |
| Opens over | — |
| Required permissions | none |
| Default roles that qualify | Not restricted by permission (see Entry). |
| Business rules | BR-IDM-07, BR-IDM-08, BR-IDM-04 |
| API contracts | API-25, API-26, API-27, API-23 |
| Prototype | [open](../prototype/app.html#/TXN-03) |

## Purpose and entry

Resolve a financial request whose outcome is unknown without risking a duplicate.

Entry: Unknown state of a financial dialog; the shell warning on every page, including after a reload or sign-in by the same employee.

## Page anatomy

- Header with status
- Warning
- The stored request
- Resolution options

## Visual hierarchy

The warning, then the request, then Retry safely as the primary action.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | Single centered column, 40rem. |
| Tablet (768–1023px) | Single column. |
| Mobile (below 768px) | Single column; actions wrap, primary last. |
| Wide and UltraWide (1920px and above) | Column width unchanged. |

## Components and tokens

- PageHeader
- Alert
- ReviewSummary
- Button
- EmptyState

Catalog sections: [application-shell](../component-catalog/application-shell.md), [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [financial-and-audit](../component-catalog/financial-and-audit.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Browser tab session entry: idempotency key (never displayed), payload, employee ID, last attempt time
- Account numbers are looked up with accounts.view and owner names with customers.view; neither is added to the entry

## User actions

- Retry safely — the stored operation’s permission
- Check history — transactions.view; information only

## Validation

- No input

## Interaction

- The page needs authentication only, so an entry stays reachable after a role change; each action is gated
- The entry is bound to one employee and never shown to another
- Sign-out and cache clearing do not remove it
- Timeouts, reloads, errors, elapsed time, and history, with or without a similar record, never release the key or lift the replacement block
- There is no abandon, discard, or mark-as-completed action while the outcome is unknown (decision D-13)
- Prototype limit: the entry lives in the browser tab session. Production recovery after a closed tab needs the server mechanism proposed in ADR-014
- After 2 minutes the guidance escalates; nothing else changes (OI-24)
- All unresolved states are amber, never red
- With several entries, each is listed and resolved separately; the page warning stays until the last one is resolved
- Returning from the history opens the entry that was being resolved
- A reload keeps a sent, unresolved request and its replacement block; in the prototype, states opened by their address show example entries
- A retry result says “had been completed” only with the Idempotent-Replayed header; otherwise it says that the retry performed the operation

## States

| State | Behaviour |
|---|---|
| `default` | One unresolved request: retry safely, or look at history. |
| `history-viewed` | History was viewed: it settles nothing, and the request stays. |
| `retry-refused` | A retry returned 429, 401, 403, or another error; the same key is kept. |
| `overdue` | More than 2 minutes since the last attempt (OI-24 escalation only): stronger guidance; the key, the request, and the replacement block do not change. |
| `no-history-access` | The role has no transactions.view: history is not offered (Q-11). |
| `no-account-access` | The role has no accounts.view, so account numbers are not shown (Q-11). |
| `several` | More than one unresolved entry: each is resolved on its own. |
| `resolved` | The retry returned the original transaction (Idempotent-Replayed). |
| `resolved-now` | The retry performed the operation; the first attempt had not been recorded. |

Success: Only a transaction returned for the same key resolves the entry.

## Accessibility

- An action the role cannot take is not offered, and the text says what remains possible
- The warning precedes the actions in reading order

## Visual references

- Wireframes: [desktop wireframe](../wireframes/TXN-03-unresolved-transaction-recovery-desktop.svg), [mobile wireframe](../wireframes/TXN-03-unresolved-transaction-recovery-mobile.svg)
- High fidelity: [default-1440](../screenshots/TXN-03/default-1440.jpg), [default-390-touch](../screenshots/TXN-03/default-390-touch.jpg), [default-390](../screenshots/TXN-03/default-390.jpg), [history-viewed-1440](../screenshots/TXN-03/history-viewed-1440.jpg), [history-viewed-390-touch](../screenshots/TXN-03/history-viewed-390-touch.jpg), [no-account-access-1440](../screenshots/TXN-03/no-account-access-1440.jpg), [no-account-access-390-touch](../screenshots/TXN-03/no-account-access-390-touch.jpg), [no-history-access-1440](../screenshots/TXN-03/no-history-access-1440.jpg), [no-history-access-390-touch](../screenshots/TXN-03/no-history-access-390-touch.jpg), [overdue-1440](../screenshots/TXN-03/overdue-1440.jpg), [overdue-390-touch](../screenshots/TXN-03/overdue-390-touch.jpg), [resolved-1440](../screenshots/TXN-03/resolved-1440.jpg), [resolved-390-touch](../screenshots/TXN-03/resolved-390-touch.jpg), [resolved-now-1440](../screenshots/TXN-03/resolved-now-1440.jpg), [resolved-now-390-touch](../screenshots/TXN-03/resolved-now-390-touch.jpg), [retry-refused-1440](../screenshots/TXN-03/retry-refused-1440.jpg), [retry-refused-390-touch](../screenshots/TXN-03/retry-refused-390-touch.jpg), [several-1440](../screenshots/TXN-03/several-1440.jpg), [several-390-touch](../screenshots/TXN-03/several-390-touch.jpg)
- Every viewport: [320x568](../responsive-layouts/captures/TXN-03/320x568.jpg), [360x800](../responsive-layouts/captures/TXN-03/360x800.jpg), [375x667](../responsive-layouts/captures/TXN-03/375x667.jpg), [390x844](../responsive-layouts/captures/TXN-03/390x844.jpg), [414x896](../responsive-layouts/captures/TXN-03/414x896.jpg), [430x932](../responsive-layouts/captures/TXN-03/430x932.jpg), [480x854](../responsive-layouts/captures/TXN-03/480x854.jpg), [600x960](../responsive-layouts/captures/TXN-03/600x960.jpg), [640x900](../responsive-layouts/captures/TXN-03/640x900.jpg), [768x1024](../responsive-layouts/captures/TXN-03/768x1024.jpg), [820x1180](../responsive-layouts/captures/TXN-03/820x1180.jpg), [1024x768](../responsive-layouts/captures/TXN-03/1024x768.jpg), [1280x720](../responsive-layouts/captures/TXN-03/1280x720.jpg), [1366x768](../responsive-layouts/captures/TXN-03/1366x768.jpg), [1440x900](../responsive-layouts/captures/TXN-03/1440x900.jpg), [1536x864](../responsive-layouts/captures/TXN-03/1536x864.jpg), [1920x1080](../responsive-layouts/captures/TXN-03/1920x1080.jpg), [2560x1440](../responsive-layouts/captures/TXN-03/2560x1440.jpg), [3440x1440](../responsive-layouts/captures/TXN-03/3440x1440.jpg), [3840x2160](../responsive-layouts/captures/TXN-03/3840x2160.jpg)

## Implementation acceptance criteria

- No path creates a new key automatically
- No control abandons, discards, or dismisses an unresolved request in any state
- After 2 minutes with no record in history, the request, its key, and the replacement block remain
- Viewing history, whether or not a similar record exists, changes nothing
- No resolution path says that nothing was sent, that it failed, or that no money moved
- Another employee on the same tab cannot see or submit the entry (production; the prototype does not model employees)
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
