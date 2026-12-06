# Stage 08 — Financial transactions: stage report

Date: 2026-12-04. Branch `rebuild/v2`, baseline `0d8dc1c`. Status: **ENGINEERING COMPLETE — READY FOR OWNER MANUAL ACCEPTANCE.** Stage 08 is **not closed**. Closure needs the owner's manual and visual acceptance ([checklist](STAGE_08_MANUAL_ACCEPTANCE_CHECKLIST.md)). Nothing is pushed. Stage 09 is not started. Production readiness is not claimed.

## 1. Delivered

**Server.** Approved endpoints:

| Endpoint | Purpose |
|---|---|
| API-15 | Account history |
| API-23, API-24 | Ledger list and details |
| API-25 | Deposit |
| API-26 | Withdraw |
| API-27 | Transfer |
| API-51 | Register an operation |
| API-52 | Own pending operation |
| API-53 | Execute by ID |
| API-54 | Cancel by ID |
| API-55 | Cancel by key, with a tombstone |

The financial core is `server/src/modules/transactions/financial.service.ts`:
- Every decision is made from reads before the first write.
- Each write is conditional, and a write that misses aborts the whole transaction.
- The balance, ledger record, audit entry, and operation state commit in one transaction.
- `transactions` is the immutable ledger.
- A tenth collection, `financialOperations`, holds the B+ operation records, with two unique indexes: `performedBy_idempotencyKey_unique` and the partial `performedBy_pending_unique`.

**Database:**
- The collection definition, validator, and indexes were added to the model and documented in `docs/database/`.
- The least-privilege role was extended; nothing is dropped.

**Demo data:** the ledger-based command `db:seed-demo` was added (08.5). It is tested on `bankmanager_test` only and has never been run on the development database (FD-06).

**Client** (`client/src/features/transactions/`):

| Screen or element | Content |
|---|---|
| TXN-01 | Ledger list |
| TXN-02 | Transaction details |
| TXN-03 | Unresolved operation, with retry and cancel, each behind an explicit confirmation |
| TXN-D1, D2, D3 | Deposit, withdrawal, and transfer dialogs: details, review, result, registration unknown, registered (R8), and the blocked step |
| Shell warning | "An operation has no confirmed outcome" |
| Account pages | Money actions |
| ACC-03 | History links |
| CUS-04 | Transactions tab |

## 2. Decisions

The owner approved FD-01 to FD-07 on 2026-12-04 ([register](../progress/STAGE_08_DECISION_REGISTER.md)):
- **FD-01:** ADR-014 B+ with R1 to R8.
- **FD-02:** at most one pending operation per employee.
- **FD-03:** only the owner of an operation may act on it; retry needs the current permission, cancel needs only an active session; no administrator override.
- **FD-04:** explicit confirmation, never automatic execution.
- **FD-05:** design delegated, with the owner's final visual acceptance.
- **FD-06:** synthetic data only.
- **FD-07:** documentation.

No new decision was needed at G3.

## 3. Reviews

| Gate | Result |
|---|---|
| Planning (architecture) | H1 and H2 found and resolved in the design ([review](STAGE_08_FINANCIAL_ARCHITECTURE_REVIEW.md)) |
| G1 integrity | 0 Critical or High; Medium findings fixed ([integrity](STAGE_08_FINANCIAL_INTEGRITY_REVIEW.md)) |
| G1 security | 0 Critical or High; Medium findings fixed ([security](STAGE_08_SECURITY_REVIEW.md)) |
| Design delta | 1 Critical, resolved by the `registration-unknown` state and API-55 |
| G2 frontend | 0 Critical or High; 4 Medium fixed |
| G3 (main agent, then an independent reviewer) | 0 Critical, High, or Medium. Six Low: three test-harness defects (G3-01..03), a manifest gap (G3-R1), an assertion that could not fail (G3-R2), and one accepted coverage gap (G3-R3). All are resolved or recorded ([code review §4](STAGE_08_CODE_REVIEW.md#4-final-verification-at-g3-2026-12-04)) |

No product defect was found at G3. The financial core is unchanged since the G1 checkpoint `6aedec0`.

## 4. Verification (final)

Full manifest, with fresh and reused results and the reason for each reuse: [test plan §4](STAGE_08_TEST_PLAN.md#4-execution-manifest-filled-during-execution). The evidence is in `<dev-root>\tools\verify-stage08\out\g3-ui3` and `g3-resume`.

| Gate | Result |
|---|---|
| typecheck, format, lint (tests) | PASS, fresh |
| lint (client, server), build | PASS, reused (source unchanged) |
| client | 930 / 930, 53 files. PASS, reused (client source unchanged) |
| server | 1224 pass, 1 platform skip, 46 files. PASS, fresh |
| `test:db` (real replica set) | 1289 / 1289, 31 of 31 files, including the financial money, concurrency, and operation suites, indexes, schema validation, and roles. PASS, fresh |
| `test:ui` | 758 / 758 distinct tests in 7 batches; union check 0 differences. PASS, fresh |
| `test:e2e` | 71 / 71 in 10 parts; union check 0 differences. PASS: p01 and p09 fresh, the others reused (unaffected) |
| audit, signatures | 0 vulnerabilities; 502 verified. PASS, reused (`package-lock.json` unchanged) |
| secret scan | Only synthetic fixtures. PASS, fresh |
| Visual | 80 captures (20 states × 4 widths, fresh at G3) with axe: 0 blocking violations, no page overflow ([visual comparison](STAGE_08_VISUAL_COMPARISON.md)) |
| Screen readers, other browsers, physical devices | NOT_TESTED |
| Development database provisioning (`db:provision`, `db:init`, `db:verify`) | NOT_TESTED. It is the owner's step, after the owner's own backup. The agent may not copy database files |

The invariants INV-01 to INV-11 are checked by the database tests after every case that changes money, and after the mixed concurrent load.

## 5. Limitations and open items

- G3-R3: a permission removed while an execution is already in flight is ordered, not prevented. This is the accepted serializable-ordering behaviour. Revoking the session and deactivating the employee do conflict with an in-flight execution.
- A lost answer after the server has executed cannot be produced by hand. It is covered by the end-to-end and database tests.
- The development database needs `db:provision` and `db:init` once. Both are additive.
- Blockers carried from earlier stages, unchanged:
  - legacy credential remediation, before any publication;
  - production email configuration;
  - the compromised-password source (S4-9), before any deployment;
  - the Node.js security release pre-announced for 2026-12-09.
- Accessibility automation is not a WCAG claim.

## 6. Manual acceptance

The owner runs the [checklist](STAGE_08_MANUAL_ACCEPTANCE_CHECKLIST.md): startup, a second employee, money movements, uncertain outcomes and recovery, screens, and visual acceptance (check 25). After the owner's approval, Stage 08 is closed and committed locally; nothing is pushed.
