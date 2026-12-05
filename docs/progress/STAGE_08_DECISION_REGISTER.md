# Stage 08 decision register — Financial transactions

Status: **APPROVED** (2026-12-04, owner instruction "Stage 08: Autonomous Financial Transactions Implementation"). FD-01 to FD-07 are approved by the owner with the conditions recorded in §1.1. Engineering decisions E8-01 to E8-10 are APPROVED (delegated) with the plan; E8-11 onwards were taken during implementation under the same delegation and are listed in §2 for review. History: proposed on 2026-12-04 (planning only). Reasoning: [financial architecture review](../reports/STAGE_08_FINANCIAL_ARCHITECTURE_REVIEW.md). Plan: [STAGE_08_PLAN.md](STAGE_08_PLAN.md).

## 1. Owner decisions (consolidated)

The six open items of the handoff (ADR-014, D-07 access rule, D-08, D-12, Q-11, Q-12) and the 0.2.0 design change overlap. They are consolidated into five decisions. FD-01 is the root: FD-02 to FD-04 are written for B+ and change if FD-01 is answered differently (§3).

| ID | Covers | Decision asked | Recommendation | State |
|---|---|---|---|---|
| FD-01 | ADR-014 | Recovery architecture | **B+**: ADR-014 option B with refinements R1–R8, and the rule, schema, API, and audit amendments of [review §4.4](../reports/STAGE_08_FINANCIAL_ARCHITECTURE_REVIEW.md#44-rule-amendments-that-b-needs-approval-required) | **APPROVED** |
| FD-02 | D-12 | What is blocked while an operation is unresolved | **Strict:** at most one pending operation per employee, enforced by the server (partial unique index); every new financial operation of that employee is refused with `UNRESOLVED_OPERATION_EXISTS` until the pending one is retried or cancelled | **APPROVED** |
| FD-03 | D-07 access rule, Q-11 | (a) Who may see and resolve an unresolved operation; (b) what happens to the pending operation of a deactivated employee | (a) **Owner only.** The recovery page needs authentication only and lists only the employee's own operation; Retry needs the operation permission; Cancel needs only authentication and ownership; nobody else can resolve another employee's operation; no new permission. (b) **Leave it pending and inert** (it cannot execute without an active session of its owner); on reactivation it is shown at sign-in and runs only through a confirmed Retry. Alternative: deactivation cancels it in the same transaction, which changes the closed Stage 05 deactivation service | **APPROVED** |
| FD-04 | Q-12 | Does a retry need a confirmation | **Yes, from the recovery page** (TXN-03): an explicit confirmation step stating that the retry performs the operation now if it was not completed. Inside the open dialog's unknown state, the same statement sits next to the button, whose label names the operation and amount; no extra step there | **APPROVED** |
| FD-05 | D-08, design 0.2.0 | Financial wording and the 0.2.0 safety change on `TXN-03`, `TXN-D1` to `TXN-D3` | **Inspect and approve 0.2.0** ([instructions](STAGE_08_PLAN.md#10-owner-review-of-the-financial-design)); then approve the B+ design delta (cancel action, rejected-final, blocked state) after it is prototyped in sub-stage 08.1, before any financial screen is built | **APPROVED** |

Also needed (not financial design):

| ID | Decision asked | Recommendation | State |
|---|---|---|---|
| FD-06 | The ledger-based synthetic seed (08 §8) on the **development** database, which holds the owner's data | Implement it and test it on `bankmanager_test`; run it on the development database only on the owner's separate instruction, additively, never resetting anything | **APPROVED** |
| FD-07 | The Stage 08 plan, its sub-stages, and its gates | Approve [STAGE_08_PLAN.md](STAGE_08_PLAN.md) | **APPROVED** |

### FD-01 — ADR-014 recovery architecture

1. **Decision and status:** ADR-014 is PROPOSED since 2026-11-28; Stage 08 depends on it (12 Stage 08).
2. **Why it matters:** without it, BR-IDM-08 is not met across tab closure, and an operation whose retries keep being refused never ends.
3. **Options:** A durable browser storage; B server operation record; B+ (B refined); C cancellation tombstone; D written acceptance of the gap ([comparison](../reports/STAGE_08_FINANCIAL_ARCHITECTURE_REVIEW.md#3-option-comparison)).
4. **Recommended:** B+.
5. **Security and financial:** exactly-once is kept (two independent unique indexes); a terminal "never executes" answer becomes possible; no financial data in the browser; no new permission.
6. **UI/UX:** recovery works on any computer after sign-in; a Cancel action with its own confirmation; definitive rejections say that no money moved; new operations are blocked while one is pending.
7. **Database and API:** tenth collection `financialOperations`; 4 or 5 endpoints (50 → 54 or 55); 4 error codes; audit action `transaction.cancelled` and entity type `FinancialOperation`; API-25..27 unchanged except one refusal.
8. **Complexity:** medium; about one extra service and one extra page section; the money service is needed anyway.
9. **Tests:** T-FIN-24 and T-FIN-27 extended; new T-OPS-01 to 12 ([test plan](../reports/STAGE_08_TEST_PLAN.md)).
10. **Owner approval:** **required** (new collection, endpoints, rule and ADR amendments).

### FD-02 — D-12 replacement block

1. Current: D-12 requires explicit approval; the prototype blocks only the same operation, accounts, and amount, and lets others through after an acknowledgement.
2. Matters because a replacement with a changed amount (even by one agora) is not blocked by the prototype rule.
3. Options: (a) exact-match block, client only (prototype); (b) exact-match block, server-enforced; (c) **strict per-employee block, server-enforced**; (d) no block.
4. Recommended: (c). B+ gives the employee a definitive way out (Cancel), so the strict block never traps anyone, and the database guarantees it under concurrency and across tabs.
5. Security and financial: removes every replacement path; no client trust needed.
6. UI/UX: `with-unresolved` and `unresolved-match` become one "resolve first" state; `several` disappears on TXN-03. A teller must retry or cancel before serving the next customer, which takes one action.
7. Database and API: one partial unique index; `UNRESOLVED_OPERATION_EXISTS` at registration.
8. Complexity: lower than (a) or (b).
9. Tests: T-OPS-04, T-OPS-05 (concurrent registrations, two tabs).
10. Owner approval: **required** (D-12 is reserved for the owner; UI change).

### FD-03 — D-07 access rule and Q-11

1. Current: placement of the warning approved; the access rule (authentication only) and Q-11 are open.
2. Matters because an employee who lost a permission, or another employee, may otherwise be unable or wrongly able to end an operation.
3. Options: (a) **owner only, Cancel without operation permission**; (b) owner only, Cancel needs the operation permission; (c) a supervisor permission to cancel others' operations (new permission); (d) any holder of the operation permission.
4. Recommended: (a). (c) adds authorization semantics for little educational value; a pending operation of an absent employee is inert, because only its owner can execute it.
5. Security: nothing leaks to other employees; account numbers in recovery only with `accounts.view`; cancellation audited.
6. UI/UX: TXN-03 always reachable when signed in; Retry hidden without the operation permission, Cancel always offered; history link only with `transactions.view`.
7. Database and API: ownership filter on every operation route; no permission change.
8. Complexity: low.
9. Tests: T-OPS-07, T-OPS-08, T-OPS-12, T-SEC-22 extension, T-UI-11.
10. Owner approval: **required** (authorization semantics).

### FD-04 — Q-12 retry confirmation

1. Current: open; the specification already demands that the employee is told before a retry that it performs the operation if the first attempt was not recorded.
2. Matters for cash: a withdrawal retried after the customer has left would hand out nothing yet debit the account.
3. Options: (a) no confirmation; (b) **confirmation on TXN-03 only**; (c) confirmation on every retry; (d) confirmation for withdrawals only.
4. Recommended: (b): context is lost on TXN-03 (other page, other time, maybe other computer); inside the dialog the employee is still in context.
5. Financial: reduces mistaken cash movements; does not affect exactly-once.
6. UI/UX: one ConfirmDialog on TXN-03 (existing component).
7. Database and API: none.
8. Complexity: low.
9. Tests: T-UI-09 extension.
10. Owner approval: **required** (Q-12 is reserved for the owner).

### FD-05 — D-08 wording and the 0.2.0 change

1. Current: 0.2.0 removed "Found it", made history information-only, and changed the unknown, held-elsewhere, and recovery wording; not inspected by the owner.
2. Matters because CLAUDE.md forbids implementing these screens before the owner confirms the change.
3. Options: approve 0.2.0 as is; approve with wording changes; reject.
4. Recommended: approve 0.2.0; then approve the B+ delta prototyped in 08.1.
5. Financial: the 0.2.0 wording never implies failure or a safe replacement, which matches BR-IDM-07 and 08.
6. UI/UX: see the [review instructions](STAGE_08_PLAN.md#10-owner-review-of-the-financial-design).
7. Database and API: none.
8. Complexity: none for 0.2.0; the delta is part of 08.1.
9. Tests: visual comparison of TXN-03, TXN-D1..D3 at 390×844 and 1440×900.
10. Owner approval: **required** (visual approval).

### 1.1 Owner approval of 2026-12-04 (conditions)

- **FD-01:** B+ with R1–R8 approved, subject to independent verification (gate G1). Authorized: the `financialOperations` collection, its recovery endpoints, indexes, validator, and database privileges. `transactions` stays the immutable ledger.
- **FD-02:** at most one pending operation per employee, enforced by the server and by the database (partial unique index), across tabs, browsers, devices, direct API calls, concurrency, refresh, and sign-out/sign-in.
- **FD-03:** owner only. Retry needs an active employee, a valid session, the current operation permission, eligibility, and every business rule. Cancel needs only an authenticated, active owner, even without the money permission; it never reverses an executed operation. A deactivated employee's pending operation stays pending and inert and never executes by itself (option b). No administrative override, no new permission.
- **FD-04:** explicit confirmation before a retry. Nothing executes automatically after an uncertain registration, network loss, timeout, reload, restart, session restore, or device change. A retry uses the original identity; a replacement is never created silently.
- **FD-05:** the team may refine and implement the financial design (0.2.0 plus the B+ delta), keeping the Midnight Indigo design system and the application shell, after an independent visual and UX review; the owner gives the final visual acceptance on the running application. The owner did **not** personally inspect or approve the earlier 0.2.0 prototype, and no document may say so.
- **FD-06:** synthetic financial data in the isolated test database is allowed. The development demo-data command is implemented but is not run on the development database without separate approval; all development data is preserved; data is generated only through the legitimate services and ledger operations.
- **FD-07:** the plan is approved; the decision register, ADR-014, the specifications, API contracts, acceptance criteria, and project status are updated before implementation is closed.

## 2. Engineering decisions (DELEGATED, recorded for review)

| ID | Decision | Reason |
|---|---|---|
| E8-01 | One money service for deposit, withdrawal, and transfer, built on the existing `runInTransaction`, `debitActiveAccount`, `creditActiveAccount`, `touchActiveCustomer`, `requestFingerprint`, and the Stage 05–07 `confirmLiveActor` pattern | Reuse of tested building blocks; one code path to review |
| E8-02 | Account writes in ascending account ID order; transaction snapshots stay source first | 08 §7; the model already requires source-first snapshots |
| E8-03 | `AMOUNT_EXCEEDS_LIMIT` decided by the service (schema accepts any positive integer), as 10 §6 states | Contract |
| E8-04 | Rejection codes are mapped in one table; messages never contain balances or ownership | 10 §6 |
| E8-05 | API-15 resolves the customer's account IDs, then queries `sourceAccountId ∈ ids OR destinationAccountId ∈ ids`; `explain` evidence for API-15, 22, 23 on the test replica set before the gate; no new index unless evidence and owner approval | 08 §4.3; Stage 06 practice |
| E8-06 | API-23 `search` is an escaped, anchored, case-insensitive prefix on `transactionNumber`, as D7-08 for account numbers | Consistency with the approved account search |
| E8-07 | Deterministic concurrency tests use the existing test seams of `concurrency.db.test.ts`; the reconciliation test checks snapshot chains order-agnostically (each account's before→after edges form one trail from 0 to the balance) | Commit order can differ from `createdAt` |
| E8-08 | No new dependency; the account picker, money input, review summary, steps, and banner reuse `client/src/components/` | CLAUDE.md |
| E8-09 | OpenAPI entries in the same sub-stage as each endpoint | 12 §1 |
| E8-10 | Fault injection for T-FIN-16 and unknown commits through the runner's injectable session in tests only; never a production switch | Safety |
| E8-11 | The five operation endpoints are numbered **API-51** register, **API-52** pending, **API-53** execute by ID, **API-54** cancel by ID, **API-55** cancel by key; the inventory grows from 50 to 55 | Numbers after the Stage 07 inventory; no renumbering of approved IDs |
| E8-12 | Two indexes on `financialOperations` only: `performedBy_idempotencyKey_unique` and the partial unique `performedBy_pending_unique`; the third listing index of the plan is dropped because the partial index serves the pending lookup (explain evidence: one document examined) | Fewer indexes, same guarantees |
| E8-13 | Registration (API-51) performs only the static checks (amount, description, same-account transfer, permission, one-pending rule); account and customer state, funds, and the balance limit are decided at execution, inside the money transaction | A decision taken at registration could be stale at execution; only the execution decision is authoritative |
| E8-14 | A cancellation of an unknown key writes a payload-less `cancelled` record (tombstone) so that a registration arriving later is refused with `OPERATION_CANCELLED` (R7) | Defeats a delayed registration after the employee gave up |
| E8-15 | A conditional write that contradicts the reads of the same transaction raises `FinancialIntegrityError` (500, logged) and aborts the whole transaction; it is never turned into a business rejection | Review H1 |
| E8-16 | After the runner gives up (`CONCURRENT_MODIFICATION`) or a ledger key collision, the service reads the record again outside the transaction and answers its terminal outcome if one exists; otherwise the non-final error stands and the record stays pending | Never report an unknown outcome as a rejection (BR-IDM-07) |
| E8-17 | API-52 answers `{ operation: FinancialOperation | null }` rather than a list, because at most one can exist (FD-02) | Contract matches the guarantee |
| E8-18 | The pending lookup, execution by ID, and cancellation by ID filter on `performedBy`; another employee's operation answers `OPERATION_NOT_FOUND` exactly as an unknown ID | FD-03, no existence oracle |
| E8-19 | The development database needs `npm run db:provision` and `npm run db:init` (additive: creates the tenth collection, its validator and indexes, and grants the application role its new privileges) before the Stage 08 server starts; neither drops or changes data | FD-06, preserve development data |

## 3. If FD-01 is not B+

| Answer | Consequence |
|---|---|
| D (accept the gap in writing) | No new collection or endpoint. Client keeps the key in tab-session storage (05 §7 as written). FD-02 becomes "exact match, client only" or "strict, client only"; FD-03 "authentication only, own tab only"; FD-04 unchanged. T-FIN-27 and AC-UI-04 PARTIAL, written into the closure. Sub-stage 08.1 becomes wording only |
| B as written | As B+, plus several pending entries per employee; more tests (T-OPS-15 to 16) |
| A or C | Not recommended; the plan would be revised and resubmitted |

## 4. Owner decisions at closure (2026-12-05)

| ID | Decision | State |
|---|---|---|
| C8-01 | Close Stage 08 with owner acceptance exceptions: T01 to T13 accepted (T12b, T12c, T12d, T13 PASS), T14 accepted without manual confirmation of the final balance and single record, T15 to T25 waived (NOT_TESTED_MANUALLY / OWNER_WAIVED) ([acceptance](../reports/STAGE_08_OWNER_ACCEPTANCE_REPORT.md)) | APPROVED |
| C8-02 | Reuse the G3 automated evidence for the unchanged source; rerun only the inexpensive gates at closure | APPROVED |
| C8-03 | Local closure commit; no push | APPROVED |
| C8-04 | The visual acceptance of the Stage 08 screens (check 25) is waived, not given; the 0.2.0 financial safety design stays without the owner's visual inspection | Recorded |
| C8-05 | Stage 09 (Dashboard and reports) is authorized in the same instruction; routine technical decisions are delegated | APPROVED |
