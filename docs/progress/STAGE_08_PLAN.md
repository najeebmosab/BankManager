# Stage 08 plan — Financial transactions

Status: **PROPOSED** (2026-12-04), for the owner's approval. Planning and read-only inspection only: no Stage 08 code, schema, collection, or data change has been made. Implementation starts only after the owner approves this plan and decisions FD-01 to FD-07 ([decision register](STAGE_08_DECISION_REGISTER.md)). Stage 08 ends at the owner approval gate; Stage 09 is not started.

Companion documents: [financial architecture review](../reports/STAGE_08_FINANCIAL_ARCHITECTURE_REVIEW.md) (ADR-014 options, recovery architecture, threats, invariants) and [test plan](../reports/STAGE_08_TEST_PLAN.md) (test matrix, execution manifest).

## 1. Verified baseline (2026-12-04)

| Item | Evidence |
|---|---|
| Repository | `C:\Dev\BankManager`, branch `rebuild/v2`, HEAD `0d8dc1c` (Stage 07 closure), parent `db85ca9` (Stage 06 closure); working tree clean; ignored only `.env`, `.local/`, `node_modules/`, `dist/`, `test-results/` |
| Remote | `origin` configured, never fetched or pushed |
| Runtime | Isolated Node.js 24.22.3, npm 11.19.1 (activation script); `npm ls` clean |
| Processes | No project `node` or `mongod` process running; the owner's Chrome and Edge are open and are not touched |
| Memory at inspection | 2,067 MB free of 8,066 MB; commit headroom 13,176 MB |
| Development database | Stopped; data preserved; not opened in this session |
| Tests | Not run in this planning session (`NOT_TESTED` today). Last results, at the Stage 07 closure on the same HEAD: server 1196 (1 skip), client 889, `test:db` 1144, `test:e2e` 63 of 63 in seven parts; typecheck, lint, format, build PASS. Sub-stage 08.0 reruns the baseline |
| Blockers carried | S4-9 `DEFERRED` (blocks any deployment); no production mail transport; legacy credential remediation `OWNER_ACTION_REQUIRED` (blocks any push or publication); Node.js 24.x security release pre-announced for 2026-12-09, not yet published (owner action after release); production readiness not claimed |

## 2. Exact scope (from 12 Stage 08 and the approved specifications)

| Area | Items |
|---|---|
| APIs | API-15 `GET /customers/:id/transactions` (`customers.view` + `transactions.view`); API-23 `GET /transactions` (`transactions.view`); API-24 `GET /transactions/:id` (`transactions.view`); API-25 `POST /transactions/deposit` (`transactions.deposit`); API-26 `POST /transactions/withdraw` (`transactions.withdraw`); API-27 `POST /transactions/transfer` (`transactions.transfer`). With FD-01 B+: four operation endpoints (§5.2) |
| Screens | `TXN-01` list, `TXN-02` details, `TXN-03` recovery, dialogs `TXN-D1` deposit, `TXN-D2` withdrawal, `TXN-D3` transfer; the persistent shell warning; `CUS-04` Transactions section of the customer profile (S6-01); money actions on account pages (D7-10); `TXN-02` links from `ACC-03` rows (D7-09); `ACC-D4` blocked-balance view with real data |
| Data | Ledger-based synthetic seed (08 §8; FD-06); with B+ the `financialOperations` collection |
| Tests | T-FIN-01..27 (T-FIN-20 done in 07); T-SEC-22; T-DOM-11; T-UI-09, 10, 11; reconciliation |
| Acceptance | AC-FIN-01..08, AC-FUN-07, AC-UI-04; AC-FUN-05 (API-15 part) |
| Out of scope | Dashboard quick actions and API-40..42 (Stage 09); reports (09); audit viewer and customer Activity (10); external transfers, payments, overdraft, loans, interest, reversals or approval workflows (BR-FIN-09), multi-currency |

## 3. Existing reusable implementation

| Building block | Location | State |
|---|---|---|
| Transaction model, closed validator (type-dependent shape, snapshot arithmetic, limits), all 8 indexes of 08 §4.3, append-only hooks | `server/src/modules/transactions/transaction.model.ts` | Built and tested in Stage 02 |
| Transaction DTO and projection (never the key or fingerprint), reference resolution | `transaction.dto.ts` | Built in Stage 07 (API-22) |
| Money: integer limits, int64 boundary, safe sums | `server/src/shared/money.ts`; client `client/src/lib/money.ts` (string parsing, formatting) | Built and tested |
| Idempotency: key parsing, description normalization, canonical SHA-256 fingerprint, collision detection | `server/src/shared/idempotency.ts` | Built and tested |
| Transaction runner: 5 body attempts, 3 commit calls, no body rerun, majority and snapshot | `server/src/shared/transaction-runner.ts` | Built and tested on the replica set |
| Conditional balance writes (status and funds in the filter, `version`+1) | `server/src/modules/accounts/account.coordination.ts` | Built; no caller yet |
| Customer coordination write (`activityVersion`+1 when active) | `server/src/modules/customers/customer.coordination.ts` | Built and used |
| Live actor confirmation inside transactions | `confirmLiveActor` in the customer, account, and administration services | Pattern to reuse |
| Audit writer, actions `transaction.deposit`, `.withdrawal`, `.transfer` already in the catalog | `server/src/modules/audit-logs/` | Built |
| Permissions `transactions.view`, `.deposit`, `.withdraw`, `.transfer` | `permission-catalog.ts`, default roles | Seeded |
| Error code `TRANSACTION_OUTCOME_UNKNOWN`, `CONCURRENT_MODIFICATION`, account and customer codes | `server/src/shared/errors.ts` | Present |
| API-22 account history (server and `AccountHistory.tsx`) | accounts module | Built in Stage 07 |
| Client components: `MoneyInput`, `MoneyField`, `money-schema`, `ReviewSummary`, `Money`, `UnresolvedOperationWarning` (no dismiss), `FormDialog`, `ConfirmDialog`, DataTable, FilterBar, DateRange, Pagination | `client/src/components/` | Built and visually approved (03B) |
| Gate runner with memory guard (450 MB for 15 s) | `C:\Dev\tools\verify-stage07\run-gate.ps1` | Reused as `verify-stage08` |

## 4. Missing implementation

| Area | Missing |
|---|---|
| Server | Money service (deposit, withdrawal, transfer); idempotent request handling and replay header; rejection mapping; API-15, 23, 24, 25, 26, 27 controllers, schemas, routes; error codes `INSUFFICIENT_BALANCE`, `SAME_ACCOUNT_TRANSFER`, `BALANCE_LIMIT_EXCEEDED`, `AMOUNT_EXCEEDS_LIMIT`, `IDEMPOTENCY_KEY_REQUIRED`, `IDEMPOTENCY_KEY_CONFLICT`, `ACCOUNT_NOT_ACTIVE`, `TRANSACTION_NOT_FOUND` in the error catalog; CORS exposure of `Idempotent-Replayed`; OpenAPI entries; synthetic seed. With B+: operation model, service, 4 endpoints, 4 error codes, audit action |
| Client | `features/transactions/`: API, model, failure mapping, TXN-01, TXN-02, TXN-D1..D3, TXN-03, shell warning wiring, idempotency key handling in memory, routes and navigation; CUS-04 section; account page money actions, ACC-03 row links, ACC-D4 balance data |
| Tests | Everything in the [test plan](../reports/STAGE_08_TEST_PLAN.md) |
| Documents | Specification amendments after FD-01; Stage 08 reports |

## 5. Financial API implementation plan

### 5.1 Approved endpoints

| ID | Implementation notes |
|---|---|
| API-25..27 | Zod strict bodies (`amountMinor` positive safe integer, `description` 1–200, account IDs); header `Idempotency-Key` UUID (missing → 400 `IDEMPOTENCY_KEY_REQUIRED`, malformed → 400 `VALIDATION_ERROR`); permission check; service in `runInTransaction`; 201 with Transaction, replay 201 with `Idempotent-Replayed: true`; `balanceSnapshots` only with `accounts.view` (judged on permissions read in the transaction) |
| Execution order (approved BR-IDM-06; review H1) | Key lookup → replay or conflict → **all business checks by reads, before any write** → customer writes → account writes (ascending ID) → ledger insert → audit → commit; on duplicate-key or business rejection, look up again; after exhausted retries, a fresh lookup before `CONCURRENT_MODIFICATION` |
| API-15 | Customer must exist (`CUSTOMER_NOT_FOUND`); account IDs of the customer; `$or` on source and destination; `type`, `from`, `to` (Asia/Jerusalem business dates, existing `business-date.ts`); sort `createdAt`, `amountMinor` with `_id` |
| API-22 | Exists; rows gain the TXN-02 link (client) |
| API-23 | `search` (transaction number prefix, E8-06), `type`, `accountId`, `performedBy`, `from`, `to`; sort `createdAt`, `amountMinor` |
| API-24 | `TRANSACTION_NOT_FOUND`; same DTO |

### 5.2 Operation endpoints (only if FD-01 = B+; names proposed)

| Proposed | Method and path | Requirement | Answer |
|---|---|---|---|
| API-25a | `POST /transactions/operations` | Operation permission; `Idempotency-Key` | 201 `FinancialOperation` (`pending`, or its current state if already registered) |
| API-25a′ | `POST /transactions/operations/cancel` with `Idempotency-Key` | Owner; authentication only | Cancels by key, writing a tombstone when no record exists (R7); may be folded into API-25d by the detailed design |
| API-25b | `GET /transactions/operations/pending` | Authentication only; own operation | The employee's pending `FinancialOperation`, or none (at most one, R5) |
| API-25c | `POST /transactions/operations/:id/execute` | Owner and operation permission | As API-25..27 (Transaction, replay header), or the stored rejection |
| API-25d | `POST /transactions/operations/:id/cancel` | Owner; authentication only | 200 `FinancialOperation` (`cancelled`, or the terminal state that won) |

`FinancialOperation` DTO: `id, operation, source?, destination? (account number only with accounts.view), amountMinor, currency, description, status, transaction? {id, transactionNumber}, rejectionCode?, createdAt, resolvedAt`; never the key or fingerprint. Final numbering and paths are assigned in 10 when FD-01 is approved; the independent review's corrections (H1, H2, M1 to M3) are part of B+ ([review §8](../reports/STAGE_08_FINANCIAL_ARCHITECTURE_REVIEW.md#8-independent-review-2026-12-04)).

## 6. Database and concurrency plan

1. No change to `transactions`, `accounts`, or `customers` definitions: the validator and indexes of 08 §4.3 exist. Sub-stage 08.2 checks the live definition on the test replica set against 08 §4.3 (`indexes.db.test.ts`, `schema-validation.db.test.ts`).
2. Coordination writes per operation exactly as 08 §7: each involved customer (`activityVersion`+1, `status: active` in the filter, `updatedAt` unchanged); each account (status and funds or limit in the filter, `version`+1); ledger insert; audit; with B+, the operation record (`status: pending` in the filter).
3. Conflict pairs, each sharing a written document: money vs money (account); money vs freeze or close (account); money vs customer status (customer); execute vs cancel, execute vs execute (operation record and ledger index); register vs register of one employee (partial unique index).
4. Unknown commit: never rerun the body in the same request (runner); the client's next request discovers the state.
5. With B+: the `financialOperations` collection definition (validator, 3 indexes, runtime role privileges) in its model file only, with tests and `docs/database/` updates; initialization creates, never drops.
6. `explain` evidence for API-15, 22, 23 and the own-operation list before gate G1; no new index without evidence and owner approval.
7. Development data is never reset, reseeded, or cleaned. Destructive test steps only on `bankmanager_test` through the safety guard.

## 7. Frontend implementation plan

Starts only after FD-05 (0.2.0 inspected and approved, and the B+ delta approved). Every screen follows the design workflow of CLAUDE.md: specification, master reference, manifest entry, references, prototype, approved components, render comparison, responsive and accessibility checks, deviations reported.

| Screen | Notes |
|---|---|
| TXN-01 `/transactions` | DataTable with search, type, account, performer, date range; URL parameters; action buttons per permission (+ `accounts.view` for pickers, BR-RBAC quick-action rule) |
| TXN-02 `/transactions/:id` | Details; snapshots only when returned |
| TXN-D1..D3 | Steps Details → Review → Result; string parsing to agorot; one key per reviewed payload, held in memory; register then execute (B+), automatically only when the first registration answer was received (R8); busy lock, Escape and overlay ignored while sending; unknown state as `alertdialog`, amber; Retry with the same key; Cancel (B+); rejection says no money moved; confirm label = verb + amount; initial focus rules |
| TXN-03 | Lists the own pending operation from the server; Retry (confirmation, FD-04), Cancel (confirmation), history link with `transactions.view` (information only); account numbers only with `accounts.view` |
| Shell warning | `UnresolvedOperationWarning` on every page while the server lists a pending operation; reloaded after sign-in, after any financial request, and on focus |
| Account pages | Deposit, Withdraw, Transfer actions with the account preselected (D7-10); ACC-03 rows open TXN-02 (D7-09); ACC-D4 shows the real balance (API-17 data) |
| CUS-04 | Profile Transactions section (`?section=transactions`) with API-15 |
| Sign-out | Clears caches; no financial data was stored in the browser (B+) |

## 8. Sub-stages, sequence, and gates

Each sub-stage ends with its gate; one heavy process at a time (§11).

| Sub-stage | Content | Gate |
|---|---|---|
| 08.0 | Record the owner's decisions; amend 03, 05, 08, 09, 10, ADR-007, ADR-014 and the design documents as decided; baseline gates rerun | Documents consistent; baseline PASS |
| 08.1 | Design delta for B+ in the prototype (TXN-03, TXN-D1..D3 states: cancel, rejected-final, blocked), regenerated references | **Owner visual approval (V)**; may run in parallel with 08.2 |
| 08.2 | Database: verify transaction definitions; `financialOperations` definition and tests (B+); invariant helpers | `test:db` PASS |
| 08.3 | Server money core: operation and money services, API-25..27 (+ operation endpoints), error catalog, OpenAPI; concurrency, idempotency, rollback, reconciliation tests first | **G1: independent financial integrity and security review**; no Critical or High open |
| 08.4 | Read APIs 15, 23, 24; `explain` evidence; T-SEC-22; T-DOM-11 | Server and `test:db` PASS |
| 08.5 | Ledger-based synthetic seed, tested on `bankmanager_test` only | Seed tests PASS; development data untouched (FD-06) |
| 08.6 | Frontend screens of §7 | Client tests PASS; visual comparison |
| 08.7 | End-to-end, visual, responsive, axe, keyboard; in parts | **G2: independent frontend and financial-flow review** |
| 08.8 | Fixes, full regression in parts, reports, owner manual acceptance checklist | **Owner approval gate**; no commit before acceptance; no push |

If FD-01 is D, 08.1 shrinks to wording and the B+ items drop out of 08.2 to 08.4.

## 9. Test strategy (summary)

Full matrix and manifest: [test plan](../reports/STAGE_08_TEST_PLAN.md).

- **Database integration on the real replica set** (`test:db`): every T-FIN except T-FIN-23's client part; deterministic races through test seams (pause one transaction after its reads, commit the competitor, resume); fault injection for rollback and unknown commits; mixed concurrent load followed by the invariant check INV-01..11.
- **Server unit**: schemas, limits, fingerprint canonicalization, error mapping, DTO field filtering.
- **Client**: decimal parsing (T-FIN-23), dialog state machine (T-UI-09, 10), permission-aware actions (T-UI-11), recovery page states.
- **End to end** (Edge channel): deposit, withdrawal, transfer; rejection; unknown outcome via a test-only network interruption at the browser level; reload and sign-in recovery; another employee cannot see the entry; keyboard and responsive checks; visual specs at 390×844 and 1440×900.
- Snapshot chains are checked order-agnostically (E8-07).

## 10. Owner review of the financial design

The 0.2.0 change has **not** been seen by the owner. No visual approval is claimed for it.

1. Open `C:\Dev\BankManager\docs\design\prototype\index.html` in Edge or Chrome (no server needed).
2. Open the screens directly: `docs/design/prototype/app.html#/TXN-03`, `#/TXN-D1`, `#/TXN-D2`, `#/TXN-D3`; use the state switcher of each screen.
3. Inspect in particular:

| Screen | States | What changed in 0.2.0 |
|---|---|---|
| TXN-03 | `default`, `history-viewed`, `retry-refused`, `overdue`, `resolved`, `resolved-now`, `no-history-access`, `no-account-access`, `several` | "Found it" and its confirmation removed; history is information only, with a notice after viewing it |
| TXN-D2 (same in D1, D3) | `unknown`, `unknown-retrying`, `unknown-retry-refused`, `replayed`, `completed-on-retry`, `with-unresolved`, `unresolved-match`, `key-conflict` | Unknown-outcome and retry wording; the tab-closure warning |

4. Static references: `docs/design/screenshots/TXN-03/*.jpg` (for example `default-1440.jpg`, `history-viewed-1440.jpg`, `resolved-now-1440.jpg`), `docs/design/screenshots/TXN-D2/unknown-1440.jpg`, `unknown-retry-refused-1440.jpg`, `with-unresolved-1440.jpg`, `unresolved-match-1440.jpg`, and the same names under `TXN-D1` and `TXN-D3`. Specifications: `docs/design/page-specifications/TXN-03-unresolved-transaction-recovery.md`, `TXN-D1..D3-*.md`, `docs/design/interaction-specifications/financial-flows.md`.
5. With B+, `with-unresolved`, `unresolved-match`, and `several` are replaced in 08.1 and shown to the owner again before implementation.

## 11. Resource management plan

| Rule | Detail |
|---|---|
| Before each heavy run | Read free physical and commit memory; list project `node`, `mongod`, Vite, Playwright, and Edge-for-test processes by command line; stop only stale processes started by this project's tools |
| Never touched | The owner's browsers and any process not started for this project; pagefile, registry, security software, global Node.js |
| One heavy process at a time | build, `test`, `test:db`, `test:ui`, `test:e2e`, Vite dev server, and a MongoDB test replica set never overlap |
| Gate runner | `C:\Dev\tools\verify-stage08\run-gate.ps1`, a copy of the Stage 07 runner, unchanged guard (stop below 450 MB for 15 s); evidence outside the repository |
| Partitioning | `test:e2e` and `test:ui` in complete, non-overlapping spec batches with fresh processes; `test:db` per file group when free memory is below about 1.2 GB; a manifest lists every spec and test file with its batch and result, and the union is compared with the full list so nothing is omitted |
| Workers | One Playwright worker; Vitest thread limits as already configured; never reduced coverage |
| After each batch | Confirm the test replica set and browsers started by the run have exited |
| Escalation | Only if free memory stays below the guard with no project process left to stop: ask the owner to close programs |

## 12. Acceptance criteria for Stage 08

AC-FIN-01 to AC-FIN-08, AC-FUN-07, AC-UI-04, AC-FUN-05 (API-15 part), T-SEC-22, T-DOM-11, T-UI-11 for the new screens; every test of the [test plan](../reports/STAGE_08_TEST_PLAN.md) PASS or explicitly `NOT_TESTED` with a reason; invariants INV-01..11 hold after the mixed-load test; earlier suites still pass; no Critical or High finding open; visual comparison with deviations listed; OpenAPI covers the new endpoints; owner manual acceptance. With FD-01 = D, T-FIN-27 and AC-UI-04 are PARTIAL by decision.

## 13. Risks and blockers

| Risk | Mitigation |
|---|---|
| Memory: e2e cannot run in one process | Partitioned runs and manifest (§11) |
| Concurrency tests flaky under load | Seams instead of timing; bounded retries asserted, not raced |
| Scope growth through B+ | Limited to the four endpoints and the record of the review; no supervisor tools |
| Design delta delays the frontend | 08.1 in parallel with the server sub-stages |
| Seed touching the owner's data | FD-06; seed refused outside `development` and `test`; never run on the development database without instruction |
| Owner decisions pending | Nothing is implemented before FD-01 to FD-07 |
| Blockers carried | S4-9, production mail, legacy credentials, Node.js release, production readiness (§1); none is resolved by Stage 08 |

## 14. Documents

| Document | Path |
|---|---|
| This plan | `docs/progress/STAGE_08_PLAN.md` |
| Decision register | `docs/progress/STAGE_08_DECISION_REGISTER.md` |
| Financial architecture review | `docs/reports/STAGE_08_FINANCIAL_ARCHITECTURE_REVIEW.md` |
| Test plan and manifest | `docs/reports/STAGE_08_TEST_PLAN.md` |
