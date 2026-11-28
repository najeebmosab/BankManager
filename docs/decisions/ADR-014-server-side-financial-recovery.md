# ADR-014 — Server-side recovery of unresolved financial operations

- **Status:** PROPOSED — owner decision required before Stage 08. Nothing here changes an approved specification, API contract, collection, or permission.
- **Related requirements:** FR-TXN-05, FR-TXN-06; BR-IDM-01 to BR-IDM-08; [ADR-007](ADR-007-financial-idempotency.md)
- **Date:** 2026-11-28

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

Subject to approval and to detailed design in Stage 08.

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

## Open questions for the owner

1. Approve option B, choose another, or accept in writing that the tab-closure guarantee is not met in this version.
2. Who may resolve an operation of an employee who is unavailable or lost a permission (Q-11)?
3. Does a retry of a cash operation require a confirmation (Q-12)?

## Until this is decided

Stage 08 must not be accepted as meeting BR-IDM-07 and BR-IDM-08 across tab closure. The design and the prototype claim no such guarantee.
