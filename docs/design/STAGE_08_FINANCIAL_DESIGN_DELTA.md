# Stage 08 financial design delta (0.2.0 + B+)

Version 2 (2026-12-04), after the independent review in §9.

Status: **design change for Stage 08**, made under the owner's delegation FD-05 (2026-12-04). An independent visual and UX review was done before the production screens were built (§9). The owner gives the final visual acceptance on the running application. The owner did **not** personally inspect or approve the earlier 0.2.0 prototype, and this document does not claim so.

It changes the behaviour and wording of `TXN-03` and `TXN-D1` to `TXN-D3`, as required by [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md) B+ (FD-01 to FD-04). Layout, tokens, components, the application shell, and every other screen are unchanged: Midnight Indigo, the 560 px financial dialog (720 px for a transfer), bottom sheet below 768 px, and the 40 rem recovery column. Where this delta is silent, the [page specifications](page-specifications/) and the [financial flows](interaction-specifications/financial-flows.md) apply; §8 lists the approved text it replaces.

## 1. What B+ changes for the screens

| Before (0.2.0 prototype) | After (B+) |
|---|---|
| The unresolved entry lives in the browser tab session; a closed tab loses it | The server holds the operation (`financialOperations`). It is shown again after a reload, a closed tab, sign-out, or on another device. **Nothing financial is stored in the browser**, including the query cache, which is never persisted |
| Only a returned transaction resolves an entry | Only an authoritative server answer resolves an operation: the transaction (executed), a stored rejection (closed, "no money moved"), or a confirmed cancellation ("will never be performed") |
| No cancel or abandon action | **Cancel operation**: a server-confirmed cancellation, never a discard, with its own confirmation. It never reverses an executed operation; if the execution won, the answer shows that |
| Several unresolved entries; a new operation needs an acknowledgement; only an identical one is blocked (D-12 proposal) | **At most one** pending operation per employee (FD-02). While one exists, every new financial operation is blocked, with a link to resolve it. One `blocked` state replaces `with-unresolved`, `unresolved-match`, and `several` |
| Retry from the dialog or the page, without a separate confirmation | Retry on TXN-03 needs an explicit confirmation (FD-04). In the open dialog, the retry button names the operation and amount, and the statement of what a retry does stands beside it |
| Definitive rejection: details with a message; the key is discarded | `rejected-final`: the operation is closed; "No money moved." The employee may start a **new** entry |

## 2. Sending sequence (TXN-D1 to D3)

1. **Opening:** the dialog first reads API-52.
   - While it loads, the dialog shows a short checking step.
   - If a pending operation exists, the dialog shows `blocked` (§5).
   - If the check fails, it shows `check-failed` (§4) and offers no entry.
2. **Details → Review:** as approved. Nothing is sent.
3. **Confirm:** a key (a UUID) is created for this reviewed payload. It is held **in memory only**. The dialog then locks: one busy button; Escape, the overlay, and Close do nothing.
   1. **Register** (API-51) with the key.
   2. Only when the registration answer was received **and the record is `pending`**: **execute** (API-25, 26, or 27) with the same key and payload. This is the only automatic step, and it is the request the employee confirmed (R8). A replayed record that is already terminal is shown as its result and never executed.

### Outcomes

| Situation | State | Tone | What the employee can do |
|---|---|---|---|
| Transaction returned | `success`, or `replayed` with `Idempotent-Replayed: true` | success | Done; New operation; View transaction (`transactions.view`) |
| Stored rejection (`INSUFFICIENT_BALANCE`, `ACCOUNT_NOT_ACTIVE`, `CUSTOMER_NOT_ACTIVE`, `ACCOUNT_NOT_FOUND`, `BALANCE_LIMIT_EXCEEDED`), or a replayed record that is `rejected` | `rejected-final` | danger | "No money moved. This operation is closed; you can start a new one." Start again (a new entry and a new key); Close |
| Refused before anything was registered (`AMOUNT_EXCEEDS_LIMIT`, `SAME_ACCOUNT_TRANSFER`, validation, `FORBIDDEN`, `RATE_LIMITED`, `IDEMPOTENCY_KEY_CONFLICT` at registration) | Back to Details with the message, as approved | danger | Correct the entry and review it again. The unused key is discarded, because nothing was stored for it |
| Registration refused because another operation is pending (`UNRESOLVED_OPERATION_EXISTS`) | `blocked` | warning | Resolve it → TXN-03; nothing new was sent |
| Execution answered `OPERATION_CANCELLED` (cancelled on another device), or a replayed record that is `cancelled` | `cancelled` | info | "This operation was cancelled and will never be performed. No money moved." Close |
| **Registration answer lost** (network error, timeout, 5xx, `TRANSACTION_OUTCOME_UNKNOWN`, `CONCURRENT_MODIFICATION`, session change) | `registration-unknown` | warning, `alertdialog` | See below. The dialog never closes by itself in this state |
| **Execution answer lost** (network error, timeout, 5xx, `TRANSACTION_OUTCOME_UNKNOWN`, session change) | `unknown` | warning, `alertdialog` | Retry safely (same key); Cancel operation (confirmation); Resolve later |
| Execution refused without a result (`CONCURRENT_MODIFICATION`, `RATE_LIMITED`, `FORBIDDEN`, `OPERATION_NOT_REGISTERED`, `IDEMPOTENCY_KEY_CONFLICT`, an ended session) | `unknown-retry-refused` | warning | As `unknown`; the operation stays pending on the server. If the session ended: "Your session ended. The operation is kept on the server; after you sign in, resolve it from 'Resolve it'." |

### `registration-unknown` (review findings 1 to 3)

The execute request was never sent, but the server may hold a registration. An empty API-52 answer proves nothing, because a delayed registration can still arrive. Only API-55 (cancel by key) gives an authoritative answer: after it, the key can never execute.

- **Title:** "Registration not confirmed".
- **Text:** "This withdrawal of ₪1,250.00 has not been performed. We could not confirm whether the server registered it. Cancel this request to make sure it never runs, or retry its registration."
- **Actions:**
  - **Cancel this request** (primary). Sends API-55 with the in-memory key. It is idempotent, so it may be repeated. Answers:
    - `cancelled`: "This request was cancelled. It will never be performed. No money moved. You can enter it again."
    - `executed`: shows the result.
    - `rejected`: shows `rejected-final`.
    - Answer lost: the dialog stays in this state.
  - **Retry registration**. Sends API-51 again with the same key and payload, and only that; it performs nothing (R8, T-OPS-11). The text beside it says: "A retry performs nothing: if the request is registered, you confirm it again before it is performed. It is never performed twice." Answers:
    - `pending`: the `registered` step.
    - Already `executed`: its result is shown (the execution by key replays it; no money moves).
    - `rejected` or `cancelled`: that result.
    - Any refusal or lost answer: the dialog stays in this state, because a stored registration is not excluded.
  - **Close without resolving** (secondary), with an amber note: "If this request reaches the server later, it will appear under 'Resolve it'. It will never run without your confirmation."
- **`registered` step** (implementation addition, 2026-12-04): title "Confirm the withdrawal"; "This withdrawal of ₪1,250.00 is registered and has not been performed." Actions: Resolve later; Cancel this request (API-55); **Withdraw ₪1,250.00** (primary). The primary button executes by key; it is the explicit confirmation R8 requires.
- **Residual risk (accepted, recorded):** the employee closes the dialog or the tab without cancelling, and a late registration then arrives. It stays `pending` and inert (R8). The shell warning shows it, and nothing runs without an explicit retry.

## 3. TXN-03 recovery page (`/transactions/unresolved`)

- **Access:** authentication only (D-07). Each action is gated by its own permission.
- **Data:** API-52, the employee's own pending operation. It is read from the server on every visit and on window focus. Account numbers appear only with `accounts.view`; the record carries no owner names. A transfer shows both accounts.

| State | Content |
|---|---|
| `loading` | Skeleton in the 40 rem column |
| `none` | Empty state: "Nothing to resolve. You have no operation without a confirmed outcome." After `OPERATION_NOT_FOUND`: "This operation was resolved elsewhere." |
| `default` | Header "Unresolved withdrawal" with the amber badge "Outcome unknown"; subtitle "Registered 4 Dec 2026, 14:21. Visible only to you."; warning "Do not enter this withdrawal again. It may already have been completed."; the request (ReviewSummary); the "Resolve it" card, which explains each action, then shows Check history as a link (`transactions.view`, information only), Cancel operation (secondary; the approved catalog has no destructive-secondary button, so the destructive style is kept for the confirmation), and Retry safely (primary, last) |
| `overdue` | As `default`, plus the approved 2-minute guidance. Measured from the last retry made on this page, otherwise from `createdAt` |
| `confirm-retry` | ConfirmDialog. Title: "Retry the withdrawal of ₪1,250.00 now?" Text: "If it was not completed, this performs it now. If it was completed, you receive the original result. It is never performed twice." Dismiss: "Not now" (initial focus). Confirm: "Retry withdrawal ₪1,250.00" |
| `confirm-cancel` | ConfirmDialog. Title: "Cancel the withdrawal of ₪1,250.00?" Text: "If it was not performed, it never will be. If it was already performed, cancelling does not reverse it; you will see the transaction." Dismiss: "Keep it pending" (initial focus). Confirm (destructive): "Cancel withdrawal ₪1,250.00" |
| `resolved`, `resolved-now` | As approved: the original result, or the operation performed by this retry. View transaction with `transactions.view`; otherwise the transaction number only |
| `cancelled` | "Withdrawal cancelled. It will never be performed. No money moved." |
| `cancel-too-late` | The cancel answer was `executed`. "This withdrawal had already been performed. Cancelling does not reverse it." Shows the transaction number, and View transaction with `transactions.view` |
| `rejected-final` | Danger alert with the reason: "No money moved. The operation is closed." (also when the cancel answer was `rejected`) |
| `retry-refused` | As approved: amber; the request stays. A 401 also says that the session ended |
| `cancel-unconfirmed` | Amber: "Cancellation not confirmed. The withdrawal is still pending; try again." The request stays |
| `no-retry-permission` | The role lacks the operation's permission, or a retry answered 403. Retry is not offered: "Your role no longer includes this operation, so it cannot be retried. You can cancel it." Cancel remains |
| `no-history-access`, `no-account-access` | As approved, unchanged |
| `error` | The operation could not be loaded: ErrorState with Try again; the shell warning is not hidden |

- A cancelled operation is never shown as unresolved again.
- `several` and `history-viewed` are removed: there is one operation at most, and history is a link only.

## 4. Shell warning (D-07 placement, visual unchanged)

- **When it shows:** on every signed-in page while API-52 lists an operation.
- **Content:**
  - Title: "An operation has no confirmed outcome".
  - Text: "Withdrawal of ₪1,250.00. Do not enter it again." A transfer reads "Transfer of ₪1,250.00".
  - Action: "Resolve it" → TXN-03.
  - There is no dismiss control.
- **When it is read again:** after sign-in, after every financial request, on window focus, and when TXN-03 changes it.
- **Announcements:** it is announced only when it appears or its text changes, never on a refresh that keeps the same text.
- **If the server cannot be asked:**
  - While the last answer was "pending", the warning stays until a new answer says otherwise.
  - If the first check after sign-in fails, nothing is shown in the shell. Instead, each financial dialog shows `check-failed`: "Could not check for unresolved operations. Financial actions are paused until this check succeeds." Its only action is Try again.

## 5. Blocked state (replaces `with-unresolved` and `unresolved-match`)

Opening Deposit, Withdraw, or Transfer while an operation is pending shows the blocked step instead of the details:

- Title "Resolve the earlier operation first", with initial focus on the title; description "Nothing new has been sent."
- An amber alert summarising the pending operation (type and amount).
- Footer: Close; **Resolve it** (primary) → TXN-03.

The server enforces the same rule (`UNRESOLVED_OPERATION_EXISTS`), so a stale screen cannot bypass it.

## 6. Wording changes

| Where | 0.2.0 | B+ |
|---|---|---|
| Unknown alert | "...closing the browser tab loses this record but does not cancel the operation." | "...The operation is kept on the server: you can resolve it later from any page, or from another device after signing in." |
| TXN-03 keep text | "It cannot be removed or marked as completed by hand while its outcome is unknown." | "It stays here until a retry returns its result, the server rejects it, or you cancel it. It cannot be marked as completed by hand." |
| Rejections in the result step | "...No money moved." | "...No money moved. This operation is closed; you can start a new one." |
| Unknown footer | Resolve later · Check history · Retry safely | Resolve later · Cancel operation · Retry safely. Check history moves into the body as a link, so the bottom sheet does not wrap into three rows |

## 7. Accessibility of the transitions

- On entering `unknown` or `registration-unknown`, the dialog is an `alertdialog`, described by its statement. Focus moves to its title.
- While sending, the dialog is `aria-busy` and Escape is ignored.
- On TXN-03, after a retry or a cancel, focus moves to the result heading:
  - success and cancellation results use `role="status"`;
  - `rejected-final` and `cancel-unconfirmed` use `role="alert"`.
- The confirmation dialogs give initial focus to the dismiss button, never to the confirm button.

## 8. Superseded approved text

Under the precedence of CLAUDE.md, the owner's decisions FD-01 to FD-04 (ADR-014 B+) replace these items of the approved design. The files themselves are updated in Stage 08.

| Approved text | Replacement |
|---|---|
| financial-flows rule 11; TXN-03 acceptance: "No resolution message says that nothing was sent, that the operation failed, or that no money moved" | Only an authoritative server answer resolves an operation: the transaction, a stored rejection, or a confirmed cancellation. "No money moved" is said only after a stored rejection or a confirmed cancellation |
| financial-flows rule 16; TXN-03 interaction and acceptance: "no abandon, discard, or mark-as-completed action" | Cancel operation is a server-confirmed cancellation, not a discard. It never reverses an executed operation. Discard and mark-as-completed remain forbidden |
| financial-flows States: "Confirm → Sending: Stored with payload and employee ID before the request"; the TXN-D interaction item on durable storage | The server registers the operation (API-51) before execution; the key is held in memory only |
| TXN-03: "Success: Only a transaction returned for the same key resolves the entry"; data "Browser tab session entry"; API list API-25, 26, 27, 23 | Resolution as in rule 11 above; data from API-52; APIs 52, 53, 54, and 23 (a link) |
| financial-flows rules 7, 8, and 18; states `with-unresolved`, `unresolved-match`, `several` | One pending operation per employee; `blocked` (§5) |
| financial-flows "Prototype behaviour and production guarantees" table, row "Mechanism: ADR-014 is PROPOSED" | ADR-014 B+ APPROVED (FD-01) |

## 9. Independent review

Read-only reviewer sub-agent, 2026-12-04, against financial-flows, the TXN page specifications, BR-IDM-01 to 09, ADR-014 R1 to R8, FD-01 to FD-05, and API-25 to 27 and 51 to 55. The verdict: the screens can be built once findings 1 to 5 are fixed. **It found no visual redesign:** every addition reuses approved components within the approved sizes, so this is a behaviour and wording change within FD-05.

| # | Severity | Finding | Resolution in version 2 |
|---|---|---|---|
| 1 | Critical | "If nothing is listed... no money moved" is not guaranteed: a delayed registration can arrive after an empty API-52 answer, and a new entry plus a later retry would move money twice | Sentence removed. New state `registration-unknown`; a new entry only after API-55 confirms (§2) |
| 2 | High | The lost-registration dialog closed into a shell warning that does not exist, and lost the in-memory key | The dialog never closes by itself; "Close without resolving" carries the note (§2) |
| 3 | High | "May already have been completed" was false for a request whose execution was never sent | Own title and text (§2) |
| 4 | High | The approved text being replaced was not listed | §8 |
| 5 | High | Cancel answers on TXN-03 were missing | `cancel-too-late`, `cancel-unconfirmed`, rejected, and not found (§3). The FinancialOperation DTO carries `transaction` for an executed record (verified in `financial-operation.dto.ts`) |
| 6 | Medium | `OPERATION_CANCELLED`, `OPERATION_NOT_REGISTERED`, `IDEMPOTENCY_KEY_CONFLICT`, and a terminal replayed record were not covered in the dialog | §2: execute only a `pending` record; outcome rows added |
| 7 | Medium | Session end and a 403 mid-flow were not covered | §2 last row; §3 `no-retry-permission` keeps Cancel |
| 8 | Medium | A failed first API-52 check had no state | §4 `check-failed`; the cache is never persisted (§1) |
| 9 | Medium | "Cancel withdrawal" beside a "Cancel" button was ambiguous | "Keep it pending" and "Not now"; initial focus on the dismiss button (§3) |
| 10 | Medium | Focus and announcement on transitions | §7 |
| 11 | Low | Overdue measured from `createdAt`, while the approved rule says "last attempt" | From the last retry made on the page, otherwise from `createdAt` (§3) |
| 12 | Low | Four footer buttons wrap at 320 px | Check history moved to the body (§6); Cancel is `secondary` (no destructive-secondary variant exists in the approved catalog; its confirmation is destructive) |
| 13 | Low | Inherited states and transfer wording were not stated | §3, §4 |
| 14 | Low | Wording about the owner's inspection | Kept as stated in the status line |

## 10. Gate G2 findings on the integrated application (2026-12-04)

An independent read-only review of the integrated screens (code, tests, captures at 1440, 768, 390, 320) found no Critical or High finding. Resolution:

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| G2-01 | Medium | After an unconfirmed cancel, the cancel confirmation could reopen by itself | Fixed: the confirmation closes before cancelling; component test |
| G2-02 | Medium | An unconfirmed cancel from the `registered` step showed no notice | Fixed: the step carries the "Cancellation not confirmed" notice; component test |
| G2-03 | Medium | A refused registration retry said the request was "kept on the server"; a first execution refusal was titled "The retry …" | Fixed: registration-specific wording ("Whether the server registered the withdrawal is still not known; it was not performed.") and "The request was not answered with a result" for a first attempt; component tests |
| G2-04 | Low | A non-envelope 4xx at the first registration was treated as "nothing registered" | Fixed: `INVALID_RESPONSE` is `registration-unknown`; unit test |
| G2-05 | Low | An unreachable mapping of an already-executed registration to the `registered` step | Fixed: excluded by type; it always becomes its replayed execution |
| G2-06 | Low | After a definitive rejection, "Start again" keeps the entry, while §2 says "a new entry" | **Deviation, accepted (delegated):** the entry is kept so the employee can correct the amount; a new key is still created at the next confirmation |
| G2-07 | Low | Browser navigation could leave a lost registration without a guard | Fixed: the leave guard is active in `registration-unknown`. A reload or tab close can still drop the in-memory key; this is the recorded residual risk (§2): a late registration stays inert and appears under "Resolve it" |
| G2-08 | Low | `check-failed` offers Close besides Try again (§4 said "only action") | **Deviation, accepted (delegated):** a Close is needed to leave the dialog; nothing financial can start from it |
| G2-09 | Low | At 390 px the "If you close without resolving" note was below the fold | Fixed: the note now precedes the review summary |
| G2-10 | Medium (test) | End-to-end gaps for T-OPS-11 (registration retry), T-UI-10 (double activation), T-UI-11 (no money permission) | Fixed: steps and a test added to `tests/e2e/transactions.spec.ts` |
| G2-11 | Low (test) | Component gaps (unconfirmed cancel, refused retry, replay after a registration retry) | Fixed for these cases. A 401 in the middle of the flow has no dialog test (`NOT_TESTED` at component level); token renewal with the same headers is covered by the session tests |
| G2-12 | Low (test) | The end-to-end state read every operation record | Fixed: the data tool filters by the test's accounts |
