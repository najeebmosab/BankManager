# Stage 08 test plan and execution manifest

Status: **EXECUTED** (2026-12-04); results in §4 and §5. (Planned as PROPOSED earlier the same day.) Plan: [STAGE_08_PLAN.md](../progress/STAGE_08_PLAN.md). Invariants INV-01..11 and scenarios S1..S21: [architecture review](STAGE_08_FINANCIAL_ARCHITECTURE_REVIEW.md).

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

Gates run through `<dev-root>\tools\verify-stage08\run-gate.ps1`, one at a time. For each gate, the manifest records: batch name, exact command, list of spec or test files, counts passed, failed, skipped, duration, minimum free memory, and the log path. The list of files in all batches of a gate is compared with the full list returned by the runner (`vitest list`, `playwright test --list`); any difference is a `FAIL` of the manifest, not of a test.

Evidence folders: `<dev-root>\tools\verify-stage08\out\g3-ui3` (final, fresh), `g3-resume` (fresh earlier the same evening, reused where stated). **Fresh** means run on the final source. **Reused** means run on a source whose later changes cannot affect the result; the reason is given in the table.

| Gate | Batches | Files | Passed | Failed | Skipped | Result | Evidence |
|---|---|---|---|---|---|---|---|
| typecheck (all workspaces and root) | 1 | — | exit 0 | 0 | — | PASS, fresh | `g3-ui3/gate-typecheck.log` |
| lint client, server | 2 | — | exit 0 | 0 | — | PASS, reused: no client or server source changed after the run (15:49; client files last changed 15:08) | `g3-resume/gate-lint-client.log`, `gate-lint-server.log` |
| lint tests and Playwright configs | 1 | — | exit 0 | 0 | — | PASS, fresh | `g3-ui3/gate-lint-tests.log` |
| format (`prettier --check .`) | 1 | — | exit 0 | 0 | — | PASS, fresh | `g3-ui3/gate-format.log` |
| build | 1 | — | exit 0 | 0 | — | PASS, reused: client and shared sources unchanged since the run | `g3-resume/gate-build.log` |
| client (Vitest) | 1 | 53 | 930 | 0 | 0 | PASS, reused: client sources unchanged since the run | `g3-resume/gate-test-client.log` |
| server (Vitest) | 1 | 46 | 1224 | 0 | 1 (platform) | PASS, fresh | `g3-ui3/gate-test-server.log` |
| `test:db` (real replica set) | 1 | 31 of 31 | 1289 | 0 | 0 | PASS, fresh | `g3-ui3/gate-test-db.log` |
| `test:ui` | 7 (ui-01..07) | 16 | 758 distinct (764 runs: the warmup repeats once per batch) | 0 | 0 | PASS, fresh, after harness fixes G3-01..03 | `g3-ui3/gate-ui-0*.log` |
| `test:ui` union check | — | 16 | 758 listed = 758 executed | 0 differences | — | PASS | `g3-ui3/ui-list.txt`, `exec-u.txt`, `ui-union-diff.txt` |
| `test:e2e` | 10 (p01..p10) | 15 | 71 | 0 | 0 | PASS. p01 and p09 fresh (they depend on the changed stub and on G3-R2). p02 to p08 and p10 reused: they import only `inspectLayout` and `animationsDone` from `tests/ui/support.ts`, which did not change | `g3-ui3/gate-e2e-p01.log`, `gate-e2e-p09.log`; `g3-resume/gate-e2e-p0*.log`, `gate-e2e-p10.log` |
| `test:e2e` union check | — | 15 | 71 listed = 71 executed | 0 differences | — | PASS | `g3-resume/e2e-list.txt`, `e2e-union.txt` |
| audit, signatures | — | — | 0 vulnerabilities; 502 verified, 215 attestations | — | — | PASS, reused: `package-lock.json` unchanged since `0d8dc1c` | `g3-resume/audit.txt` |
| secret scan | — | 115 changed or new files | only synthetic fixtures | — | — | PASS, fresh | `g3-ui3/secret-scan.txt` |
| `db:verify` on the development instance | — | — | — | — | — | NOT_TESTED: it is the owner's step 4 of the manual checklist (the development database must first be provisioned) | — |

The earlier `test:ui` run in `g3-resume` (18 failures) is superseded. All of its failures were test-harness defects (G3-01..03), and the fresh run passes.

## 5. Results by test (2026-12-04)

Results from the final source (see §4 for which gates are fresh and which are reused). Files: database `server/src/tests/database/financial-money.db.test.ts`, `financial-concurrency.db.test.ts`, `financial-operations.db.test.ts`, `transactions-read.db.test.ts`, `transactions.db.test.ts`; client `client/src/features/transactions/*.test.ts(x)`; end to end `tests/e2e/transactions.spec.ts`, `transactions-visual.spec.ts`.

| Tests | Layers run | Result |
|---|---|---|
| T-FIN-01 to 10, 17, 21, 22, 25, 26 | U, I (`financial-money`); E for 01, 03, 05 | PASS |
| T-FIN-11 to 16, 19, 24 | I (`financial-concurrency`, seams and fault injection; stable over 3 repeats at G1); E for 24 (lost execution answer, retry executes once) | PASS |
| T-FIN-18 | I (`transactions-read`, order-agnostic chain) | PASS |
| T-FIN-20 | Stage 07 regression | PASS |
| T-FIN-23 | U (amount schema), C (flow and dialog: `12.505` refused, exact agorot sent) | PASS |
| T-FIN-27 | C, E (reload, second browser context, another employee, server-side recovery; e2e-p09 fresh in `g3-ui3`) | PASS |
| T-OPS-01, 02, 04 to 10, 12 to 14 | I (`financial-operations`) | PASS |
| T-OPS-03 | I (`financial-concurrency`) | PASS |
| T-OPS-05 | I, E (two browser contexts of one employee) | PASS |
| T-OPS-08 | I, E (permission revoked: retry hidden, cancel works) | PASS |
| T-OPS-11 | C (unit and dialog), E (registration retry waits for confirmation) | PASS |
| T-SEC-22, T-DOM-11 | I (`transactions-read`), C | PASS |
| T-UI-09 | C, E | PASS |
| T-UI-10 | C (double activation), E (double click on the transfer confirm) | PASS |
| T-UI-11 | C (each money action and `accounts.view`), E (reader without money permissions; teller) | PASS for the Stage 08 screens; "each default role" is covered by permission sets, not by seeding every default role |
| INV-01 to 11 | I (after every money-changing test and after the mixed load of T-FIN-19) | PASS |
| Screen readers, other browsers, physical devices | — | `NOT_TESTED` |
