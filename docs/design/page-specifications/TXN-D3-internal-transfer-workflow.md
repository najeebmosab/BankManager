# TXN-D3 — Internal transfer workflow

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from `prototype/js/screens/`; edit the screen definition, then run `generate.mjs`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | Transactions |
| Kind | dialog |
| Route or entry point | dialog on /transactions and /accounts/:id |
| Opens over | TXN-01 |
| Required permissions | `transactions.transfer` + `accounts.view` |
| Default roles that qualify | System Administrator, Bank Manager, Bank Teller |
| Business rules | BR-FIN-07, BR-LIM-01, BR-FIN-01, BR-FIN-03, BR-IDM-01, BR-IDM-04, BR-IDM-07, BR-IDM-08, BR-RBAC-01 |
| API contracts | API-27, API-16 |
| Prototype | [open](../prototype/app.html#/TXN-D3) |

## Purpose and entry

Move money between two internal accounts atomically.

Entry: “Transfer” on the transaction list, an account page, or a dashboard quick action.

## Page anatomy

- Step indicator Details → Review → Result
- Rejection or warning message
- Source and destination account pickers
- Amount field with ₪ prefix and ILS suffix
- Description
- Footer actions

## Visual hierarchy

In review: amount first, then accounts with owner names, then description; the confirm button repeats verb and amount.

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | 800px dialog; source and destination side by side. |
| Tablet (768–1023px) | 800px dialog or full width minus margins; the two pickers stack below 40rem of dialog width. |
| Mobile (below 768px) | Full-screen dialog; stacked pickers; footer always reachable. |
| Wide and UltraWide (1920px and above) | Dialog widths are fixed; they never stretch with the viewport. |

## Components and tokens

- FormDialog
- Steps
- AccountPicker
- MoneyInput
- TextArea
- ReviewSummary
- Alert
- Button

Catalog sections: [feedback-and-overlays](../component-catalog/feedback-and-overlays.md), [financial-and-audit](../component-catalog/financial-and-audit.md), [forms-and-selection](../component-catalog/forms-and-selection.md), [actions-and-navigation](../component-catalog/actions-and-navigation.md). Tokens are applied through these components; the page defines none of its own.

## Data requirements

- Account search results (API-16: account number, type, status, balance; customer name only with customers.view)
- Transaction returned by the operation

## User actions

- Review — validates, sends nothing
- Confirm — transactions.transfer + accounts.view — sends once with one Idempotency-Key
- Retry safely — same key and payload
- Check history — transactions.view — TXN-01
- Resolve later — keeps the unresolved entry; the shell warning stays on every page

## Validation

- Amount typed as decimal ILS, at most two decimals, parsed from the string without floating point
- 0.01 to 1,000,000.00 ILS
- Description 1–200 characters
- Both accounts required, active, and different

## Interaction

- Initial focus: the account search in Details, the dialog title in Review so Enter cannot confirm by accident
- One Idempotency-Key is created per reviewed payload; before Confirm, going back and changing data discards it
- After Confirm, Back, Forward, or a reload never shows an unsent review: the result, or the unknown outcome, is shown
- The key, payload, and employee ID are durably stored before the first request; if that cannot be confirmed, the request is not sent
- While sending: confirm disabled and busy, close button removed, Escape and overlay ignored
- After a network error, timeout, 5xx, or TRANSACTION_OUTCOME_UNKNOWN the state is Unknown; only a transaction returned for the same key resolves it
- No animated amounts; review never shows a predicted balance
- A new entry is empty: nothing that moves money is preselected except an account passed as context
- The picker lists at most five matches without scrolling inside itself; the selected account stays visible while searching
- A click outside the dialog does not close the review, the unknown outcome, or the receipt
- While an entry is unresolved, Details warns and requires an acknowledgement, and the same operation, accounts, and amount cannot be confirmed (decision D-12)
- Account pickers disable frozen and closed accounts only; customer status is decided by the server (Q-01)

## States

| State | Behaviour |
|---|---|
| `default` | Step 1, new entry: empty, except an account passed from the account page. |
| `filled` | Step 1 with an entry typed; also what Back from the review returns to. |
| `invalid` | Field validation: missing account, three decimals, missing description. |
| `review` | Step 2: nothing sent; the confirm button names the operation and amount. |
| `submitting` | Request in flight: controls locked, Escape and overlay ignored. |
| `success` | Step 3: receipt with the transaction number. |
| `replayed` | A retry returned the original result (Idempotent-Replayed). |
| `completed-on-retry` | A retry succeeded without the replay header: the operation was performed by the retry. |
| `unknown` | No definitive answer: warning, same-request retry, history for information only. |
| `unknown-retrying` | Same-request retry in flight. |
| `unknown-retry-refused` | A retry got an error; the request stays unresolved (BR-IDM-07). |
| `account-not-active` | Rejected: frozen or closed account. |
| `customer-not-active` | Rejected: suspended or inactive customer. |
| `account-not-found` | Rejected: account missing. |
| `amount-limit` | Rejected: above the single-operation limit. |
| `concurrent` | Rejected after retries while no earlier attempt is unresolved. |
| `rate-limited` | Rejected by rate limiting while no earlier attempt is unresolved. |
| `key-conflict` | Idempotency key reused with different data, with no earlier attempt unresolved; on a retry the entry stays unresolved (BR-IDM-07). |
| `with-unresolved` | Details while another operation is unresolved: warning and a required acknowledgement. |
| `unresolved-match` | Same operation, accounts, and amount as the unresolved one: Confirm is not offered. |
| `insufficient-funds` | Rejected: insufficient balance, without revealing figures in the message. |
| `balance-limit` | Rejected: destination above the maximum balance. |
| `same-account` | Rejected: source equals destination. |

Success: After a retry, the receipt says “original result” only with the Idempotent-Replayed header, and otherwise that the retry performed the operation. Receipt with amount, accounts, description, performer, time, and transaction number; lists and balances are refetched.

## Accessibility

- Rejections use role alert; processing and success are announced politely
- The unknown state is an alertdialog
- Each account option is a radio button named by number, owner, type, balance, and status
- Unusable accounts are disabled with a text reason

## Visual references

- Wireframes: [desktop wireframe](../wireframes/TXN-D3-internal-transfer-workflow-desktop.svg), [mobile wireframe](../wireframes/TXN-D3-internal-transfer-workflow-mobile.svg)
- High fidelity: [account-not-active-1440](../screenshots/TXN-D3/account-not-active-1440.jpg), [account-not-active-390-touch](../screenshots/TXN-D3/account-not-active-390-touch.jpg), [account-not-found-1440](../screenshots/TXN-D3/account-not-found-1440.jpg), [account-not-found-390-touch](../screenshots/TXN-D3/account-not-found-390-touch.jpg), [amount-limit-1440](../screenshots/TXN-D3/amount-limit-1440.jpg), [amount-limit-390-touch](../screenshots/TXN-D3/amount-limit-390-touch.jpg), [balance-limit-1440](../screenshots/TXN-D3/balance-limit-1440.jpg), [balance-limit-390-touch](../screenshots/TXN-D3/balance-limit-390-touch.jpg), [completed-on-retry-1440](../screenshots/TXN-D3/completed-on-retry-1440.jpg), [completed-on-retry-390-touch](../screenshots/TXN-D3/completed-on-retry-390-touch.jpg), [concurrent-1440](../screenshots/TXN-D3/concurrent-1440.jpg), [concurrent-390-touch](../screenshots/TXN-D3/concurrent-390-touch.jpg), [customer-not-active-1440](../screenshots/TXN-D3/customer-not-active-1440.jpg), [customer-not-active-390-touch](../screenshots/TXN-D3/customer-not-active-390-touch.jpg), [default-1440](../screenshots/TXN-D3/default-1440.jpg), [default-390-touch](../screenshots/TXN-D3/default-390-touch.jpg), [default-390](../screenshots/TXN-D3/default-390.jpg), [filled-1440](../screenshots/TXN-D3/filled-1440.jpg), [filled-390-touch](../screenshots/TXN-D3/filled-390-touch.jpg), [insufficient-funds-1440](../screenshots/TXN-D3/insufficient-funds-1440.jpg), [insufficient-funds-390-touch](../screenshots/TXN-D3/insufficient-funds-390-touch.jpg), [invalid-1440](../screenshots/TXN-D3/invalid-1440.jpg), [invalid-390-touch](../screenshots/TXN-D3/invalid-390-touch.jpg), [key-conflict-1440](../screenshots/TXN-D3/key-conflict-1440.jpg), [key-conflict-390-touch](../screenshots/TXN-D3/key-conflict-390-touch.jpg), [rate-limited-1440](../screenshots/TXN-D3/rate-limited-1440.jpg), [rate-limited-390-touch](../screenshots/TXN-D3/rate-limited-390-touch.jpg), [replayed-1440](../screenshots/TXN-D3/replayed-1440.jpg), [replayed-390-touch](../screenshots/TXN-D3/replayed-390-touch.jpg), [review-1440](../screenshots/TXN-D3/review-1440.jpg), [review-390-touch](../screenshots/TXN-D3/review-390-touch.jpg), [same-account-1440](../screenshots/TXN-D3/same-account-1440.jpg), [same-account-390-touch](../screenshots/TXN-D3/same-account-390-touch.jpg), [submitting-1440](../screenshots/TXN-D3/submitting-1440.jpg), [submitting-390-touch](../screenshots/TXN-D3/submitting-390-touch.jpg), [success-1440](../screenshots/TXN-D3/success-1440.jpg), [success-390-touch](../screenshots/TXN-D3/success-390-touch.jpg), [unknown-1440](../screenshots/TXN-D3/unknown-1440.jpg), [unknown-390-touch](../screenshots/TXN-D3/unknown-390-touch.jpg), [unknown-retry-refused-1440](../screenshots/TXN-D3/unknown-retry-refused-1440.jpg), [unknown-retry-refused-390-touch](../screenshots/TXN-D3/unknown-retry-refused-390-touch.jpg), [unknown-retrying-1440](../screenshots/TXN-D3/unknown-retrying-1440.jpg), [unknown-retrying-390-touch](../screenshots/TXN-D3/unknown-retrying-390-touch.jpg), [unresolved-match-1440](../screenshots/TXN-D3/unresolved-match-1440.jpg), [unresolved-match-390-touch](../screenshots/TXN-D3/unresolved-match-390-touch.jpg), [with-unresolved-1440](../screenshots/TXN-D3/with-unresolved-1440.jpg), [with-unresolved-390-touch](../screenshots/TXN-D3/with-unresolved-390-touch.jpg)
- Every viewport: [320x568](../responsive-layouts/captures/TXN-D3/320x568.jpg), [360x800](../responsive-layouts/captures/TXN-D3/360x800.jpg), [375x667](../responsive-layouts/captures/TXN-D3/375x667.jpg), [390x844](../responsive-layouts/captures/TXN-D3/390x844.jpg), [414x896](../responsive-layouts/captures/TXN-D3/414x896.jpg), [430x932](../responsive-layouts/captures/TXN-D3/430x932.jpg), [480x854](../responsive-layouts/captures/TXN-D3/480x854.jpg), [600x960](../responsive-layouts/captures/TXN-D3/600x960.jpg), [640x900](../responsive-layouts/captures/TXN-D3/640x900.jpg), [768x1024](../responsive-layouts/captures/TXN-D3/768x1024.jpg), [820x1180](../responsive-layouts/captures/TXN-D3/820x1180.jpg), [1024x768](../responsive-layouts/captures/TXN-D3/1024x768.jpg), [1280x720](../responsive-layouts/captures/TXN-D3/1280x720.jpg), [1366x768](../responsive-layouts/captures/TXN-D3/1366x768.jpg), [1440x900](../responsive-layouts/captures/TXN-D3/1440x900.jpg), [1536x864](../responsive-layouts/captures/TXN-D3/1536x864.jpg), [1920x1080](../responsive-layouts/captures/TXN-D3/1920x1080.jpg), [2560x1440](../responsive-layouts/captures/TXN-D3/2560x1440.jpg), [3440x1440](../responsive-layouts/captures/TXN-D3/3440x1440.jpg), [3840x2160](../responsive-layouts/captures/TXN-D3/3840x2160.jpg)

## Implementation acceptance criteria

- No request is sent before Confirm
- After Confirm, no navigation or reload offers the same review for confirmation again
- A double activation sends one request
- The key is released only by a returned transaction, or a definitive rejection while no attempt is unresolved
- No control abandons, discards, or completes an unresolved request by hand; elapsed time and history, matching or not, change nothing
- The confirm button text equals the verb and formatted amount
- A replacement of an unresolved operation cannot be confirmed; the check runs at Details and again at Review
- Before a retry the employee is told that it performs the operation if it was not completed
- Check history and View transaction are absent without transactions.view
- Error messages contain no balance or ownership details
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
