# Stage 08 test plan and execution manifest

Status: **PROPOSED** (2026-12-04). No Stage 08 test exists or has run; every row is `NOT_TESTED` until executed. Plan: [STAGE_08_PLAN.md](../progress/STAGE_08_PLAN.md). Invariants INV-01..11 and scenarios S1..S21: [architecture review](STAGE_08_FINANCIAL_ARCHITECTURE_REVIEW.md).

Layers: **U** server unit, **I** database integration on the real test replica set (`test:db`), **C** client (Vitest), **E** end to end (Playwright, Edge), **V** visual and axe (`test:ui`). Every **I** test that changes money ends with the invariant check of INV-01..11 on the affected accounts.

## 1. Catalogued tests (13)

| Test | Content | Layer | Notes |
|---|---|---|---|
| T-FIN-01 | Valid deposit, exact balance and snapshot | I | Also E (happy path) |
| T-FIN-02 | Zero and negative amounts rejected, nothing changes | U, I | |
| T-FIN-03 | Valid withdrawal | I, E | |
| T-FIN-04 | Insufficient balance, never negative | I | Message reveals no figure |
| T-FIN-05 | Transfer conserves total | I, E | |
| T-FIN-06 | Same-account transfer rejected | U, I | |
| T-FIN-07 | Frozen account rejected, each operation and side | I | |
| T-FIN-08 | Suspended or inactive customer, source or destination | I | |
| T-FIN-09 | Same key and payload replays, also after a state change | I | Replay needs the permission |
| T-FIN-10 | Key conflicts; missing and malformed key | U, I | With B+: a rejected key is final (amended BR-IDM-03) |
| T-FIN-11 | Concurrent duplicates execute once, including when the first drained funds | I | Seam: N requests released together |
| T-FIN-12 | Concurrent withdrawals never overdraw | I | Seam and load variants |
| T-FIN-13 | Concurrent and opposing transfers; bounded retries | I | Asserts ≤ 5 body attempts |
| T-FIN-14 | Freeze and closure race money movement | I | Seam: pause after reads, commit freeze, resume |
| T-FIN-15 | Customer suspension races money movement | I | Same seam on the customer |
| T-FIN-16 | Injected failure mid-operation, including audit failure, rolls back | I | Fault injection in the test session only (E8-10); transfer with the destination ID lower than the source (review H1) |
| T-FIN-17 | Unsafe integers, aggregate overflow | U, I | |
| T-FIN-18 | History and snapshots consistent | I | Order-agnostic chain (E8-07) |
| T-FIN-19 | Reconciliation after mixed concurrent load | I | INV-01..11 over all accounts |
| T-FIN-21 | Exactly 100,000,000 accepted, one more rejected | U, I | |
| T-FIN-22 | Destination exactly 1,000,000,000 accepted, above rejects whole operation | I | |
| T-FIN-23 | Fractional, string, over-precision rejected; UI parsing exact | U, C | |
| T-FIN-24 | Lost response or unknown commit retried with the same key executes once | I, E | Unknown commit simulated through the runner's session seam |
| T-FIN-25 | No route modifies or deletes transactions; correction is a new record | I | Route inventory scan |
| T-FIN-26 | Closed account, inactive customer | I | |
| T-FIN-27 | Unresolved operation keeps its key through errors; hidden from another employee; restored at sign-in; no abandonment or history resolution; tab-closure behaviour per ADR-014 | C, E | With B+: tab closure and another browser context recover from the server |
| T-SEC-22 | Nested resources need both permissions (API-15, 22) | I | |
| T-DOM-11 | Pagination, filters, sort allowlists, deterministic order (API-15, 23) | I | |
| T-UI-09 | Review and uncertain-outcome flow | C, E | |
| T-UI-10 | Duplicate submission prevention | C, E | Double activation sends one request |
| T-UI-11 | Permission-aware navigation and actions | C, E | Each default role |

T-FIN-20 was completed in Stage 07 and stays in the regression.

## 2. Tests added by B+ (only if FD-01 = B+)

| Test | Content | Layer |
|---|---|---|
| T-OPS-01 | Registration is idempotent; payload stored, key and fingerprint never returned | U, I |
| T-OPS-02 | API-25..27 refuse an unregistered key; nothing moves | I |
| T-OPS-03 | Execute and cancel race: exactly one wins, for every interleaving at the seam | I |
| T-OPS-04 | Two concurrent registrations of one employee: one pending (partial unique index) | I |
| T-OPS-05 | Two tabs and two browser contexts of one employee see the same pending operation | E |
| T-OPS-06 | Definitive rejection closes the record; replay returns the rejection; a new key works; non-final errors never close it | I |
| T-OPS-07 | Another employee cannot list, execute, or cancel the operation; not found, never forbidden detail | I |
| T-OPS-08 | Permission revoked: execute refused, cancel allowed | I, E |
| T-OPS-09 | Delayed registration and delayed execution after cancellation do nothing | I |
| T-OPS-10 | Cancel by key writes a tombstone; a later registration of that key is refused | I |
| T-OPS-11 | After a retried registration, the client never executes automatically (R8) | C, E |
| T-OPS-12 | Pending operation of a deactivated, then reactivated employee (per FD-03 b) | I |
| T-OPS-13 | Cancellation audited without key; no audit for registration or rejection | I |
| T-OPS-14 | Duplicate-key error on the partial index is resolved by a fresh key lookup (review M1) | I |

## 3. Matrix by requirement of the kickoff

| Requirement | Tests |
|---|---|
| Successful deposit, withdrawal, transfer | T-FIN-01, 03, 05; E happy paths |
| Invalid amounts and precision | T-FIN-02, 17, 21, 23 |
| Insufficient funds | T-FIN-04, 11 |
| Transaction and balance limits | T-FIN-21, 22 |
| Frozen, closed accounts | T-FIN-07, 14, 26 |
| Suspended, inactive customers | T-FIN-08, 15, 26 |
| Unauthorized employees, revoked permissions | T-SEC-22, T-UI-11, T-OPS-07, 08; permission matrix tests per endpoint |
| Duplicate requests, payload conflicts | T-FIN-09, 10, 11; T-OPS-01, 14 |
| Concurrent withdrawals, transfers, deposits | T-FIN-11, 12, 13; deposits to the balance ceiling in T-FIN-22 under concurrency |
| Closure and suspension races | T-FIN-14, 15 |
| Rollback | T-FIN-16 |
| Ledger and audit consistency | T-FIN-18, 19; INV-07, 08; T-OPS-13 |
| Unknown outcomes | T-FIN-24; S16, S17 |
| Browser and network interruption recovery | T-FIN-27; T-OPS-05, 11 |
| Response data protection | DTO tests: no key, no fingerprint; snapshots and account numbers only with `accounts.view` |
| History filters and pagination | T-DOM-11, T-SEC-22; `explain` evidence (E8-05) |
| Responsive, keyboard, review flow | V specs at 390×844 and 1440×900 per state; keyboard paths; axe with no rule disabled |

## 4. Execution manifest (filled during execution)

Gates run through `C:\Dev\tools\verify-stage08\run-gate.ps1`, one at a time. For each gate, the manifest records: batch name, exact command, list of spec or test files, counts passed, failed, skipped, duration, minimum free memory, and the log path. The list of files in all batches of a gate is compared with the full list returned by the runner (`vitest list`, `playwright test --list`); any difference is a `FAIL` of the manifest, not of a test.

| Gate | Batches | Files | Passed | Failed | Skipped | Result |
|---|---|---|---|---|---|---|
| typecheck, lint, format, build | — | — | — | — | — | NOT_TESTED |
| client | — | — | — | — | — | NOT_TESTED |
| server | — | — | — | — | — | NOT_TESTED |
| `test:db` | — | — | — | — | — | NOT_TESTED |
| `test:ui` | — | — | — | — | — | NOT_TESTED |
| `test:e2e` | — | — | — | — | — | NOT_TESTED |
| union check | — | — | — | — | — | NOT_TESTED |
