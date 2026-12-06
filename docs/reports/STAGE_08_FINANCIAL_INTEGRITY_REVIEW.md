# Stage 08 — Financial integrity review (gate G1)

Date: 2026-12-04. Reviewer: an independent, read-only sub-agent. It edited nothing and ran nothing. The main agent verified every finding against the code and then fixed, re-tested, and recorded it. Scope: the Stage 08 backend (`server/src/modules/transactions/`, the coordination primitives it uses, `confirmLiveActor` and `confirmLiveEmployee`, the `financialOperations` model) and its database tests.

## Result

**No Critical or High finding.** H1 and H2 of the [financial architecture review](STAGE_08_FINANCIAL_ARCHITECTURE_REVIEW.md) were found resolved:

- All decisions are taken from reads before the first write.
- A conditional write that misses throws `FinancialIntegrityError`, nothing catches it, and the transaction aborts.
- Registration is durable and idempotent, and its payload and fingerprint cannot be changed.
- Nothing executes automatically, and a terminal state stays terminal.

## Findings and resolution

| # | Severity | Finding | Resolution | Status |
|---|---|---|---|---|
| 1 | Medium (test adequacy) | No test reached a `FinancialIntegrityError` branch; a transfer whose second account write misses after the first succeeded was never driven | The test checkpoint now receives the transaction session. A new test freezes the second account inside the same transaction, so the first balance write succeeds and the second misses. It covers a transfer and a withdrawal. Asserted: `FinancialIntegrityError`; balances, customers, ledger, and audit unchanged (the in-transaction freeze is rolled back too); the record still `pending`; a later execution runs once | FIXED, PASS |
| 2 | Medium (test adequacy) | The opposing-transfers test, T-FIN-12, and T-FIN-19 could pass vacuously (all conflicts; ignored non-conflict errors) | At least one success is required in each case. Every conflicted opposing transfer is then executed again by key and must succeed exactly once: 6 ledger records and an exact final balance of 8,800. T-FIN-19 asserts each of the 12 outcomes is a success, a final rejection, or a non-final conflict, and that the ledger size equals the number of successes | FIXED, PASS |
| 3 | Low (coverage) | Duplicate executions all came from one session, so they serialized on the session write; the ledger-index backstop under separate sessions was not exercised | New T-FIN-11 case: four sessions of one employee execute the same key at once. Asserted: one ledger record, at most one non-replayed answer, and the exact balance | FIXED, PASS |
| 4 | Low (authorization) | After exhausted conflicts, a terminal record found on reload was answered without a permission check confirmed in this request (API-53 is authentication-only at the route) | The reload path now answers only if a load of this request passed `confirmLiveActor`; otherwise the non-final conflict is returned (BR-IDM-04) | FIXED, PASS |
| 5 | Low (robustness) | `cancelByKey` let a second duplicate-key error escape as a 500; `register` mapped a second key collision to `UNRESOLVED_OPERATION_EXISTS` | Both now answer a second key collision with the non-final 409 `CONCURRENT_MODIFICATION`. A second collision on the pending index still answers `UNRESOLVED_OPERATION_EXISTS` | FIXED |
| 6 | Low (convention) | `Number(amountMinor)` instead of `shared/money.ts` | Uses `fromStoredMinor` | FIXED |
| 7 | Low (coverage) | No failure was injected after the `pending` → `rejected` write | New `rejected` checkpoint. A failure there leaves all state unchanged and the record `pending` | FIXED, PASS |
| 8 | Info | Cancellation by key can create unbounded tombstones | Accepted risk, see [security review](STAGE_08_SECURITY_REVIEW.md) finding 4 | ACCEPTED |
| 9 | Info | A definitive rejection writes only the record, so it is decided on the transaction's snapshot. A deposit that commits just after the snapshot does not change it | Serializable: the rejection is ordered before the other change. It is final by design (R4) and recorded here | ACCEPTED |
| 10 | Info | Terminal-state immutability is enforced by the model and the update filters, not by the validator; a raw driver call with application credentials could rewrite a terminal record | Defence in depth: there is no `remove` privilege, and every service update filters on `status: 'pending'`. Documented in [08 §4.10](../specifications/08_DATABASE_DESIGN.md#410-financialoperations) | ACCEPTED |

## Requirements found satisfied (and now tested)

- **Money:** integer agorot only, from 1 to 100,000,000. Balances use int64. No negative balance (funds are checked in the read and in the update filter). The balance limit is checked in the read and in the update filter.
- **Atomicity:** sessions, customers, and accounts (in ascending ID order), the ledger record, the audit entry, and the record transition are written in one transaction. A failure at every write boundary rolls everything back (T-FIN-16, the 7 boundaries plus the audit refusal and the H1 miss).
- **State machine:**
  - Every transition is filtered on `pending`.
  - Execution against cancellation: exactly one terminal state at every seam (T-OPS-03).
  - Unknown outcomes are never recorded as rejections (T-FIN-24).
  - Nothing expires or is deleted.
- **FD-02, FD-03, FD-04:** see T-OPS-04, 05, 07, 08, 12, and the H2 scenarios in `financial-concurrency.db.test.ts`.
- **Retries:** at most 5 body attempts and 3 commit calls; the body is never rerun after an unknown commit result.

## Re-test evidence

- **After the fixes:**
  - `financial-concurrency.db.test.ts`: 33 of 33 pass.
  - The financial suites together: 136 tests, of which 133 passed on the first run. The 3 failures were test-side corrections, after which 33 of 33 pass for that file.
- **Repeated runs:** `financial-concurrency` plus `financial-operations` (79 tests) passed 3 of 3 runs. Logs: `<dev-root>\tools\verify-stage08\out\gate-db-concurrency-repeat-{1,2,3}.log`, outside the repository.

## Final verification at G3 (2026-12-04)

The financial core is unchanged since the G1 checkpoint `6aedec0` (`git diff` shows no change under `server/src/modules/` or `shared/`).

At G3, an independent read-only reviewer confirmed the following in the code:
- registration happens before execution;
- the one-pending-operation rule is enforced by both the service and the partial unique index;
- decisions are made from reads before any write, and conditional writes abort the transaction when they miss;
- the pending-only record write and the model hook keep terminal states immutable;
- after an unknown commit, only the commit is retried;
- permission is re-checked inside each transaction;
- every lookup is limited to the employee's own operations;
- cancel by key writes a tombstone.

It found no Critical, High, or Medium issue. One coverage gap is recorded (G3-R3): a permission removal that races an in-flight execution is ordered, not prevented. This is the accepted behaviour; see the [code review](STAGE_08_CODE_REVIEW.md#independent-final-review-g3).

The suites were run fresh on the final source: `test:db` passed 1289 of 1289 (31 files), including the financial money, concurrency, and operation suites, with the INV-01 to INV-11 checks. The end-to-end recovery scenario (T-FIN-27, T-OPS-05, T-OPS-08) passed in part p09.
