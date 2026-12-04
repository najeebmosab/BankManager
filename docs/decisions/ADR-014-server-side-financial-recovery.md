# ADR-014 — Server-side recovery of unresolved financial operations

- **Status:** APPROVED — option **B+** (option B with refinements R1–R8), owner decision FD-01 of 2026-12-04, subject to independent verification in Stage 08 gate G1. See [Decision](#decision-b) and the [Stage 08 decision register](../progress/STAGE_08_DECISION_REGISTER.md).
- **Related requirements:** FR-TXN-05, FR-TXN-06; BR-IDM-01 to BR-IDM-08; [ADR-007](ADR-007-financial-idempotency.md)
- **Date:** 2026-11-28 (proposed); 2026-12-04 (approved)

## Context

An approved rule requires that an operation with no definitive result is never treated as failed or unsent, and that elapsed time, absence from history, a reload, a closed tab, an interrupted session, or a similar historical record never authorize a replacement (BR-IDM-07, BR-IDM-08).

The approved architecture cannot guarantee this:

| Gap | Cause |
|---|---|
| The key is lost when the tab closes, the storage is cleared, or the employee uses another computer | The client holds the only record of an unresolved key ([05 §7](../specifications/05_UI_UX_SPECIFICATION.md#7-financial-review-flow)) |
| A history record cannot be proven to belong to a request | The API never returns the idempotency key ([08](../specifications/08_DATABASE_DESIGN.md#43-transactions)) |
| The server can never say "this will not execute" | A rejected request stores nothing and may later succeed with the same key (BR-IDM-03) |
| A request that retries keep refusing stays unresolved without end | The only terminal answer is a recorded transaction |

## Required guarantees (any chosen option)

1. The original key and payload identity survive tab closure, sign-out, session expiry, and another computer.
2. The server gives one of two authoritative terminal answers for a key: **executed**, with the transaction, or **permanently not executed**, after which that key can never execute.
3. The two answers are mutually exclusive under concurrency, including a delayed original request that arrives afterwards.
4. Only terminal answer 1 or 2 lifts a replacement block.
5. Authorization is enforced by the server; recovery exposes no more data than the employee may see.

## Options

| Option | Content | Assessment |
|---|---|---|
| A | Keep the unresolved entry in durable browser storage | No schema change. Survives closure on one browser only; gives no "not executed" answer; leaves financial data on shared computers. Fails guarantees 1 and 2 |
| B | **Server operation record**: the key is registered before money is requested; execution and cancellation are mutually exclusive state changes of that record | Meets all guarantees. Needs a tenth collection, new endpoints, and changes to ADR-007 |
| C | Cancellation tombstone only, without registration | Can answer "never execute", but a lost client cannot discover its unresolved keys. Fails guarantee 1 |

## Proposal: option B

The original proposal, kept for the record. The approved detailed design is in [Decision: B+](#decision-b).

**Record.** A new collection holds, per `{performedBy, idempotencyKey}` (unique): the **complete canonical payload** that BR-IDM-02 fingerprints (operation, accounts, amount, description), the fingerprint, status `pending`, `executed`, or `cancelled`, the transaction reference, and timestamps. It stores no balance. Records are never deleted or expired.

**Rules.**

1. Registration commits **before** the money request and is idempotent for the same key and payload. A registration without a confirmed answer is itself **unresolved**: the client does not treat it as unsent and sends no money request until it is confirmed.
2. The money endpoint **refuses** a key that has no `pending` or `executed` record and never creates one.
3. Execution moves `pending` to `executed` with a conditional write **inside the database transaction** that writes the ledger record.
4. Cancellation moves `pending` to `cancelled` with a conditional update of the same record, so exactly one of execution and cancellation succeeds. Cancelling a key with no record atomically writes a `cancelled` record, which defeats a registration that arrives later.
5. Cancellation is idempotent. If execution won, it answers `executed` with the transaction. A cancellation without a confirmed answer leaves the operation unresolved.
6. A cancelled key is refused for ever, including by registration and replay.
7. Reading `pending`, including after an unknown commit result, is **not** a terminal answer.
8. A definitive business rejection (for example insufficient balance) no longer releases the client entry by itself: the entry is released only after a confirmed cancellation, or after the server closes the record atomically with the rejection. This amends the release rule of BR-IDM-07 and the retry behaviour of BR-IDM-03; the choice is part of the detailed design.
9. Before financial entry is offered on any device or tab, the client loads the employee's pending operations and blocks entry if that load fails. Whether the server must also refuse a matching new operation is decided with D-12.

**Contract.** The employee can list their own pending operations after signing in anywhere, retry one, or ask for cancellation. The API today never returns the key or fingerprint ([10](../specifications/10_API_CONTRACTS.md), [08](../specifications/08_DATABASE_DESIGN.md#43-transactions)); the detailed design addresses a pending operation by its own record ID, executed by the server from the stored payload, so that rule stays. Listing, retrying, and cancelling are restricted to the owner of the record; retry also requires the operation permission. New endpoints (names and contracts to be designed): register, list own pending, execute by record, cancel. New error code for a cancelled key.

## Impact if approved

| Area | Change |
|---|---|
| Database | A tenth collection with validator and indexes; runtime role privileges; the nine-collection statement of [08](../specifications/08_DATABASE_DESIGN.md) |
| API | Endpoints beyond the current count in [10](../specifications/10_API_CONTRACTS.md); changed financial mutation contract |
| Rules and tests | BR-IDM amendments; concurrency tests for execute against cancel; T-FIN-27 extension |
| Permissions | None proposed. Cancelling another employee's operation would need a new permission and is **not** proposed |
| Design | Recovery lists server records; a cancellation action with its own review. A material design change needing approval |
| Audit | Registration and cancellation events |

## Decision: B+

Approved by the owner on 2026-12-04 (FD-01 to FD-04). It refines option B as follows; the reasoning is in the [financial architecture review](../reports/STAGE_08_FINANCIAL_ARCHITECTURE_REVIEW.md).

**Record.** Collection `financialOperations` (the tenth). One document per `{performedBy, idempotencyKey}` (unique index `performedBy_idempotencyKey_unique`), holding the canonical payload, the fingerprint, `status` (`pending`, `executed`, `rejected`, `cancelled`), `transactionId` when executed, `rejectionCode` when rejected, `createdAt`, and `resolvedAt`. A partial unique index `performedBy_pending_unique` allows **at most one `pending` record per employee** (FD-02). The validator ties the state fields together; records are never deleted, expired, or moved out of a terminal state (Mongoose guard and runtime role without `remove`). A cancellation of an unknown key writes a payload-less `cancelled` record (tombstone).

**Refinements R1–R8, as built.**

| | Rule |
|---|---|
| R1 | Registration (API-51) commits before any money request, is idempotent for the same key and payload, moves no money, and checks only the request itself, the permission, and the one-pending rule |
| R2 | API-25 to API-27 refuse a key without a record (`OPERATION_NOT_REGISTERED`) and never create one; an execution must match the stored fingerprint |
| R3 | Execution moves `pending` to `executed` with a write filtered on `status: 'pending'`, inside the transaction that writes balances, ledger, and audit |
| R4 | A definitive business rejection (`ACCOUNT_NOT_FOUND`, `ACCOUNT_NOT_ACTIVE`, `CUSTOMER_NOT_ACTIVE`, `INSUFFICIENT_BALANCE`, `BALANCE_LIMIT_EXCEEDED`) closes the record as `rejected` in its own transaction, after reads only; it is replayed for ever. Non-final answers (authorization, conflict, unknown commit) leave it `pending` |
| R5 | Cancellation moves `pending` to `cancelled` with the same conditional filter, so exactly one of execution, rejection, and cancellation wins; it answers a terminal record unchanged and never reverses money |
| R6 | A cancelled key is refused for ever (`OPERATION_CANCELLED`), by registration, execution by key, and execution by ID |
| R7 | Cancellation by key (API-55) writes a tombstone when no record exists, which defeats a delayed registration |
| R8 | Nothing executes automatically: an uncertain registration, a lost answer, a reload, a restart, or another device never triggers an execution; the client retries only after an explicit confirmation (FD-04), with the original identity |

**Access (FD-03).** Every operation endpoint is limited to the record's owner; another employee's record answers exactly like an unknown one (`OPERATION_NOT_FOUND`). Registration and execution require the operation permission, re-checked inside the money transaction together with the live session and the employee's active status. Cancellation requires only an authenticated, active owner. A deactivated employee's pending record stays inert; after reactivation it is shown at sign-in and executes only on an explicit retry. No new permission and no administrative override.

**Endpoints.** API-51 register, API-52 own pending operation, API-53 execute by record ID, API-54 cancel by record ID, API-55 cancel by key ([10](../specifications/10_API_CONTRACTS.md)). Error codes `IDEMPOTENCY_KEY_REQUIRED`, `OPERATION_NOT_FOUND`, `OPERATION_NOT_REGISTERED`, `OPERATION_CANCELLED`, `UNRESOLVED_OPERATION_EXISTS`. Audit action `transaction.cancelled` on entity type `FinancialOperation`; registration is not audited separately (the record is its trace), executions are audited as `transaction.deposit`, `transaction.withdrawal`, `transaction.transfer`.

**Guarantees replaced in the rules.** BR-IDM-03 (a rejection no longer leaves the key reusable: the record is closed), BR-IDM-06 to 08, and BR-AUD-02 are amended in [09](../specifications/09_BUSINESS_RULES.md).

## Open questions for the owner (answered 2026-12-04)

Answered: option B+ (FD-01); owner only, cancellation without the money permission, a deactivated employee's operation stays inert (FD-03); a retry needs an explicit confirmation (FD-04). The original questions:


1. Approve option B, choose another, or accept in writing that the tab-closure guarantee is not met in this version.
2. Who may resolve an operation of an employee who is unavailable or lost a permission (Q-11)?
3. Does a retry of a cash operation require a confirmation (Q-12)?

## Review history

- 2026-11-28: proposed.
- 2026-12-04: Stage 08 planning review recommends option B with refinements R1–R8 ("B+"), independently reviewed ([financial architecture review](../reports/STAGE_08_FINANCIAL_ARCHITECTURE_REVIEW.md)).
- 2026-12-04: **approved** by the owner as B+ (FD-01 to FD-04); implemented in Stage 08.

## Before the decision (historical)

Until 2026-12-04 Stage 08 could not be accepted as meeting BR-IDM-07 and BR-IDM-08 across tab closure. With B+ the guarantee rests on the server record; it is verified by the Stage 08 tests T-OPS-01 to 14 and T-FIN-24, 27, and remains subject to the owner's acceptance of Stage 08.
