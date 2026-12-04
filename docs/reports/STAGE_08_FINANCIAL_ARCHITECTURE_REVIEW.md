# Stage 08 — Financial architecture review

Status: **PROPOSED** (planning deliverable, 2026-12-04). Nothing here is approved, and nothing here changes an approved specification, ADR, collection, endpoint, or permission. The owner's decisions are collected in the [Stage 08 decision register](../progress/STAGE_08_DECISION_REGISTER.md); the plan is [STAGE_08_PLAN.md](../progress/STAGE_08_PLAN.md).

Sources read for this review: [ADR-005](../decisions/ADR-005-integer-minor-unit-money.md), [ADR-006](../decisions/ADR-006-atomic-financial-operations.md), [ADR-007](../decisions/ADR-007-financial-idempotency.md), [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md); [08 §4.2, §4.3, §7](../specifications/08_DATABASE_DESIGN.md); [09 §4–7, §13](../specifications/09_BUSINESS_RULES.md); [10 §1–2, §6](../specifications/10_API_CONTRACTS.md); [05 §7](../specifications/05_UI_UX_SPECIFICATION.md#7-financial-review-flow); [financial flows](../design/interaction-specifications/financial-flows.md); [approval status](../design/DESIGN_APPROVAL_STATUS.md); the as-built code listed in the plan §3.

## 1. Summary

1. The approved financial rules (integer money, limits, atomicity, conditional updates, coordination writes, idempotency by a unique ledger index, bounded retries, no body rerun after an unknown commit) are complete and correct for **server-side** exactly-once execution. Most of the database foundation for them already exists and is tested.
2. The approved architecture has one real gap, recorded in ADR-014: the **client** holds the only record of an unresolved key. A closed tab, another computer, or a lost session loses it, and the server can never answer "this will never execute". BR-IDM-08 therefore cannot be met across tab closure.
3. **Recommendation: approve ADR-014 option B with eight refinements (R1–R8, §4)**, which make it simpler than the ADR text: one round trip more per operation, no browser storage of financial data, at most one unresolved operation per employee enforced by the database, and a definitive rejection that closes the operation for ever.
4. Option B requires owner approval because it adds a tenth collection, four or five endpoints, new error codes, one audit action, and amendments to BR-IDM-03, 07, 08 and ADR-007. It needs **no new permission**.

## 2. What the approved design already guarantees

| Failure | Guarantee in the approved design | Holds? |
|---|---|---|
| Double click, repeated HTTP request | Same key and fingerprint replay the original (BR-IDM-04); unique `{performedBy, idempotencyKey}` | Yes |
| Concurrent duplicates | Unique index; key lookup before business checks and after a duplicate-key error or a rejection (BR-IDM-06) | Yes |
| Same key, different payload | `IDEMPOTENCY_KEY_CONFLICT` (BR-IDM-05) | Yes |
| Timeout after a successful commit | Retry with the same key replays | Yes, **while the tab keeps the key** |
| Unknown commit result | At most 3 commit calls, body never rerun, `TRANSACTION_OUTCOME_UNKNOWN` (BR-CON-06; `transaction-runner.ts`) | Yes |
| Transient conflicts | At most 5 body attempts with full revalidation | Yes |
| Browser refresh | Key in tab-session storage | Yes, same tab only |
| Tab or browser closure, another computer | Key lost | **No** |
| Logout then login | Entry hidden, kept in the tab session | Same tab only |
| Browser storage unavailable | Request not sent | Safe, but the employee is blocked |
| Retries keep being refused (403 after a revocation, 429, `CONCURRENT_MODIFICATION`) | Entry stays unresolved | **Never ends**; no terminal answer exists |
| Proof that an operation will never execute | None: a rejected key may succeed later (BR-IDM-03) | **No** |

## 3. Option comparison

Options A to C are those of ADR-014. Option D is the written acceptance of the gap, which ADR-014 lists as the third possible owner answer. B+ is option B with the refinements of §4.

| Criterion | A — durable browser storage | B — server operation record (as written) | **B+ — B refined (recommended)** | C — cancellation tombstone | D — accept the gap |
|---|---|---|---|---|---|
| Financial correctness (exactly once) | Same as today | Yes | Yes; the ledger unique index stays as a second guarantee | Yes | Same as today |
| Survives tab closure | One browser only | Yes | Yes | No (key undiscoverable) | No |
| Another computer, sign-out | No | Yes | Yes | No | No |
| Authoritative "never executes" | No | Yes (cancel) | Yes (cancel, and definitive rejection) | Yes, only if the key is still known | No |
| Delayed original request after resolution | Unsafe | Refused | Refused | Refused | Unsafe |
| An unresolved entry can always be ended | No | Yes | Yes | Partly | No |
| Authorization | Client only | Server, owner-only | Server, owner-only; cancel needs no operation permission | Server | Client only |
| Employee isolation | Client binding, fragile on shared computers | Server | Server; nothing financial stored in the browser | Server | Client binding |
| Data durability | Browser; financial data left on shared computers | Database, majority write | Database, majority write | Database | Browser tab |
| Database impact | None | Tenth collection | Tenth collection, 3 indexes, one partial unique | Small collection | None |
| API impact | None | Four or more endpoints, changed mutation contract | Four or five endpoints; API-25..27 paths, bodies, and success responses unchanged; one new precondition | One or two endpoints | None |
| Complexity | Low | High (registration without record, cancel-by-key, multiple entries) | Medium | Medium | Lowest |
| Maintenance | Low | Medium | Medium | Low | Low |
| Failure modes left | Tab closure, storage clearing, shared computer | Few | Few (§6) | Lost key | Tab closure, endless unresolved state |
| Meets ADR-014 guarantees 1–5 | 1 ✗, 2 ✗ | All | All | 1 ✗ | 1 ✗, 2 ✗ |
| Fit for an educational banking project | Poor (teaches an unsafe pattern) | Good, heavy | **Good: demonstrates a correct recovery design at moderate cost** | Partial | Acceptable only as a documented limitation |

**Recommendation: B+.** It is the only option that meets every guarantee ADR-014 sets, and the refinements remove the parts of B that cost the most (client storage, cancel-by-key, several unresolved entries) without weakening any guarantee. If the owner prefers not to change the schema, **D** is the only honest alternative: T-FIN-27 and AC-UI-04 are then accepted as PARTIAL with the tab-closure limitation written into the closure report. A and C are not recommended.

## 4. Recommended recovery architecture (B+)

### 4.1 Refinements to option B

| # | Refinement | Why |
|---|---|---|
| R1 | **Two steps on Confirm, automatic for the employee:** register the operation (key and payload), then execute it. The money request is sent only after the registration is confirmed | A registration that arrives late is visible and inert: money moves only through an explicit execution. A single-request design would leave an in-flight window in which a lost tab could not discover a request that still executes |
| R2 | **API-25 to API-27 keep their paths, header, bodies, and success responses**, and gain one precondition: a key without a matching registered operation is refused (`OPERATION_NOT_REGISTERED`, 409) | Keeps the approved inventory; this is still a behaviour change of the contract (every T-FIN call registers first). Considered alternative (review G1-S1): execute only by ID and retire the key path of API-25..27; not adopted because it removes approved endpoints |
| R3 | **Recovery executes by operation ID**, from the stored payload | The key and fingerprint are never returned (10 §2); another computer can still retry |
| R4 | **A definitive business rejection closes the operation as `rejected` in the same database transaction** that evaluated it. **Every business condition is decided by reads before the first write** (customer, account, or ledger); a rejection commits only the record write. A conditional balance write that later matches nothing is an internal inconsistency: the transaction aborts and never commits (fix of review finding H1). Only the codes `ACCOUNT_NOT_FOUND`, `ACCOUNT_NOT_ACTIVE`, `CUSTOMER_NOT_ACTIVE`, `INSUFFICIENT_BALANCE`, `BALANCE_LIMIT_EXCEEDED` are final; `CONCURRENT_MODIFICATION`, `TRANSACTION_OUTCOME_UNKNOWN`, 401, 403, 429, and 5xx never close a record (M3) | The server can say "no money moved and this request will never execute"; the client may then start a new operation with a new key. Amends BR-IDM-03 ("may later succeed with the same key") |
| R5 | **At most one `pending` operation per employee**, enforced by a partial unique index | Settles D-12 strictly and simply; no replacement is possible, at any amount; TXN-03 never lists several entries |
| R6 | **No financial data in browser storage.** The client keeps the key in memory for the open dialog; after a reload, sign-in, or another computer, it lists the server's pending operation | Removes storage failure, shared-computer exposure, and the employee binding in the browser |
| R7 | **Cancel by operation ID, and cancel by key for a registration whose answer was lost** (ADR-014 rule 4 kept: a key with no record gets a `cancelled` tombstone that defeats a later registration). Owner only, authentication only (no operation permission) | Cancelling moves no money and only removes risk; an employee who lost the permission can still end their own operation (Q-11). The tombstone closes the case of review finding H2 |
| R8 | **No automatic execution after an uncertain registration.** The client executes automatically only when the first registration answer was received. If it retried the registration after a lost answer, the returned operation is shown for review and the employee chooses Execute (with FD-04's confirmation) or Cancel | Fix of H2: a registration that lands after the employee already acted elsewhere can never move money by itself. `UNRESOLVED_OPERATION_EXISTS` on such a retry is not a final answer; the entry stays unresolved |

### 4.2 The operation record (proposed tenth collection `financialOperations`)

| Field | Type | Rules |
|---|---|---|
| performedBy | ObjectId → employees | immutable |
| idempotencyKey | string (lowercase UUID) | immutable; never returned |
| requestFingerprint | SHA-256 hex | immutable; never returned; BR-IDM-02, computed by the existing `requestFingerprint()` |
| operation | `deposit` `withdrawal` `transfer` | immutable |
| sourceAccountId, destinationAccountId | ObjectId \| null | as for transactions |
| amountMinor | long | 1 to 100,000,000 |
| currency | `ILS` | |
| description | string 1–200 | normalized (NFC, trimmed), as fingerprinted |
| status | `pending` `executed` `rejected` `cancelled` | `pending` → exactly one terminal state; terminal states never change |
| transactionId | ObjectId \| null | set exactly when `executed` |
| rejectionCode | string \| null | set exactly when `rejected`: one of the business codes of 10 §6 |
| createdAt, resolvedAt | Date | `resolvedAt` set exactly once, with the terminal state |

No balance is stored. Records are never deleted or expired. Indexes: unique `{performedBy, idempotencyKey}`; **partial unique `{performedBy}` where `status: 'pending'`** (R5); `{performedBy, status, createdAt, _id}` for the own list. Validator, indexes, and runtime role privileges are defined in the model's collection definition only, with tests and the `docs/database/` documents (CLAUDE.md).

### 4.3 Flows

```mermaid
stateDiagram-v2
  [*] --> pending: register (idempotent per key and payload)
  pending --> executed: execute (same transaction as ledger, balances, audit)
  pending --> rejected: execute finds a definitive business rejection
  pending --> cancelled: cancel by the owner
  executed --> [*]
  rejected --> [*]
  cancelled --> [*]
```

| Step | Server behaviour |
|---|---|
| Register | Validate the body statically (amount limits, same-account transfer, description) before storing anything. Same key and fingerprint: return the existing record, whatever its state (a `cancelled` tombstone answers `OPERATION_CANCELLED`). Same key, other fingerprint: `IDEMPOTENCY_KEY_CONFLICT`. Another pending operation of this employee: `UNRESOLVED_OPERATION_EXISTS` (409). After **any** duplicate-key error, look the key up again before mapping the error, because the partial index can be the one reported (M1; `isIdempotencyKeyCollision` distinguishes them). Requires the operation permission. Majority write |
| Execute (API-25..27 or by ID) | One `runInTransaction`: confirm the live actor (session, status, permission; a replay of `executed` or `rejected` also requires the operation permission, as BR-IDM-04); read the record; `executed` → replay with `Idempotent-Replayed: true`; `rejected` → the stored rejection; `cancelled` → `OPERATION_CANCELLED` (409); `pending` → business checks inside the transaction, then either (a) customer coordination writes, conditional account writes in ascending account ID order, ledger insert, audit, record `pending → executed` with `transactionId`, or (b) record `pending → rejected` with the code. All in the same commit. The ledger's own unique `{performedBy, idempotencyKey}` index remains |
| Cancel | Conditional update `pending → cancelled` (filter `status: 'pending'`, owner), or insert of a `cancelled` tombstone for an unregistered key (R7), with its audit entry (no key or fingerprint in it, BR-AUD-03), in one transaction. Already `cancelled`: idempotent answer. `executed` or `rejected`: answers that state with its result. Execution and cancellation both write the record, so exactly one wins under concurrency |
| List own | Read the employee's pending operation (at most one, R5). Authentication only; filter by the session's employee on the server. Execute and cancel answers already carry the final result, so no resolved list is needed |

Unknown commit result on any step: the record keeps whatever state committed; the client stays in "outcome not confirmed" and offers only Retry (same request) or, for a pending operation, Cancel. Neither the client nor the server ever infers a result from time or history.

### 4.4 Rule amendments that B+ needs (approval required)

| Text | Amendment |
|---|---|
| BR-IDM-03 | "Only successful operations are persisted …; a rejected request … may later succeed with the same key" → every registered key is persisted with its state; a definitive rejection is terminal for that key |
| BR-IDM-06 | The lookup reads the operation record first; the ledger index stays as a second guarantee |
| BR-IDM-07 | "The key is stored before the first request …" → the durable write is the server registration; the money request is sent only after it is confirmed; nothing financial is kept in browser storage |
| BR-IDM-08 | The tab-closure sentence is replaced by the server listing; elapsed time, history, reload, and sign-out still authorize nothing |
| New BR-IDM-09 | Registration, execution, rejection, and cancellation of an operation; one pending operation per employee |
| ADR-007 | Consequences: "Keys are retained permanently" unchanged; "A rejected request may succeed later" removed; ADR-014 becomes APPROVED |
| 08 | Nine → ten collections; §4.10 `financialOperations`; §7 rows for register, execute, cancel |
| 10 | Inventory 50 → 54 or 55: register, own pending operation, execute by ID, cancel by ID, and cancel by key if not folded into it (paths proposed in the plan §5); error codes `OPERATION_NOT_REGISTERED`, `OPERATION_NOT_FOUND`, `OPERATION_CANCELLED`, `UNRESOLVED_OPERATION_EXISTS`; DTO `FinancialOperation` |
| BR-AUD-02 | New action `transaction.cancelled`, entity type `FinancialOperation` (auditLogs validator enum). Registration and rejection are not audited: the record is their trace, as a refused operation is not audited today |
| 05 §7, financial flows, TXN-03, TXN-D1..D3 | Cancel action and its review; rejected-final wording; "blocked: resolve your unresolved operation first" replaces `with-unresolved` and `unresolved-match`; `several` removed |

## 5. Idempotency and recovery scenarios (B+)

"Unresolved" means the client has no authoritative terminal answer. In every row, uncertainty, elapsed time, or absence from history is never treated as failure, and no replacement key is generated because an outcome is unknown.

| # | Scenario | Behaviour | Terminal answer comes from |
|---|---|---|---|
| S1 | Double click | One request in flight (UI lock); a second would replay | Server |
| S2 | Repeated HTTP request, same key | Replay of the record's state | Server |
| S3 | Concurrent requests, same key | Both transactions write the record; one commits, the other retries and replays | Database (record write conflict, unique indexes) |
| S4 | Same key, different payload | `IDEMPOTENCY_KEY_CONFLICT`; the existing operation is unchanged and stays shown | Server |
| S5 | Network loss before the response (register or execute) | Unresolved; Retry repeats the same step with the same key | Next server answer |
| S6 | Timeout after a successful commit | Retry replays the transaction (`Idempotent-Replayed: true`) | Server |
| S7 | Unreadable success response | Treated as S5; never as success or failure | Server |
| S8 | Browser refresh | The shell loads the own pending operation; TXN-03 | Server list |
| S9 | Tab or browser closure | As S8 on the next sign-in, on any computer | Server list |
| S10 | Logout, then login (same or other employee) | Only the owner sees it; another employee sees nothing and is not blocked by it | Server (owner filter) |
| S11 | Multiple tabs | All read the same server state; the partial unique index prevents a second pending operation | Database |
| S12 | Different employees | Keys are scoped to the employee; no cross visibility; no cross resolution (Q-11) | Server |
| S13 | Permission revoked during recovery | Execute → 403, stays pending; Cancel still allowed (ownership only) | Owner's cancel |
| S14 | Employee deactivated or unavailable | The operation stays pending and can never execute without its owner (execution needs an active session); no other employee may resolve it (Q-11). If the employee is reactivated, the old operation is shown on sign-in and executes only through Retry with FD-04's confirmation. Whether deactivation should also cancel pending operations is an owner question (FD-03 b; review finding M2) | Owner's choice |
| S15 | Browser storage failure | Irrelevant: nothing financial is stored in the browser (R6) | — |
| S16 | MongoDB transient transaction error | Body rerun with full revalidation, at most 5 attempts; then `CONCURRENT_MODIFICATION`, which is **not** terminal | Next server answer |
| S17 | Unknown commit result | At most 3 commit calls; then `TRANSACTION_OUTCOME_UNKNOWN`; the record is either still `pending` or already terminal; the next request finds out | Next server answer |
| S18 | Delayed original request after cancellation | `OPERATION_CANCELLED`; nothing executes | Record state |
| S19 | Registration that lands after the employee looked | Appears as pending, inert; blocks new operations until retried or cancelled (R5) | Owner |
| S21 | Registration answer lost in tab A; the employee acts on computer B; tab A retries later | Tab A's retry returns a record or `UNRESOLVED_OPERATION_EXISTS`; nothing executes automatically (R8); the employee reviews, or cancels by key (tombstone, R7) | Owner's explicit choice |
| S20 | History shows a similar record | Information only; resolves nothing (D-13) | — |

## 6. Security threat and failure-mode analysis

| Threat or failure | Control | Residual risk |
|---|---|---|
| Overdraft through concurrent withdrawals or transfers | Balance condition in the update filter; account `version` write; ascending order | None known; proven by T-FIN-12, 13 |
| Money created by a partial transfer | One transaction; validator checks snapshot arithmetic; injected failures (T-FIN-16) | None known |
| Duplicate execution | Record state + ledger unique index + replay | None known |
| Movement against a frozen, closed, suspended, or inactive party | Status in update filters; customer `activityVersion` write (08 §7) | None known; T-FIN-07, 08, 14, 15, 26 |
| Stale authority (role changed, session revoked mid-operation) | `confirmLiveActor` inside the transaction (existing Stage 05–07 pattern): it writes the session and reads the role, so an operation racing a permission removal is serialized before it; it is never applied after a committed removal | Serializable ordering, not prevention (review L1) |
| Key guessing by another employee | Keys scoped to the employee; record lookups filter on the session's employee | None |
| Information leak through errors | Codes only; no balance or ownership in messages; `balanceSnapshots` only with `accounts.view`; account numbers in recovery only with `accounts.view` | None known; T-SEC-22 and DTO tests |
| Information leak through the record list | Own records only; no key or fingerprint | None |
| Replay without permission | Replay requires the operation permission (BR-IDM-04) | None |
| Cancellation used to hide activity | Cancellation is audited; a cancelled record is kept for ever | None |
| A stale pending record blocks an employee | Cancel is always available to the owner | Requires the employee's action |
| Ledger modification | Append-only model hooks, no update or delete route (T-FIN-25) | Database administrator outside the application |
| Floating point | Integer agorot, `bigint` storage, string parsing in the client (existing `money.ts`, both sides) | None known; T-FIN-23 |
| Snapshot chain checked by time order | Commit order may differ from `createdAt` under concurrency | Test-only: the reconciliation test checks the chain order-agnostically (plan §9) |

## 7. Financial invariants (checked after every successful or rejected operation in the integration tests)

| ID | Invariant |
|---|---|
| INV-01 | Every balance is an integer in 0 … 1,000,000,000 agorot |
| INV-02 | For every account: balance = Σ credits − Σ debits over its ledger records |
| INV-03 | Σ all balances = Σ deposits − Σ withdrawals (BR-FIN-10) |
| INV-04 | A transfer conserves the sum of its two balances |
| INV-05 | Each account's snapshots form one unbroken chain from 0 to the current balance |
| INV-06 | A rejected, refused, or failed request leaves balances, ledger, customers, and audit unchanged (except the record of R4 and the audit entry of a cancellation): R4 decides before any coordination write (review L2) |
| INV-07 | At most one ledger record per `{performedBy, idempotencyKey}`; with B+, `executed` ⇔ exactly one ledger record with that key, and `pending`, `rejected`, `cancelled` ⇔ none |
| INV-08 | Exactly one audit entry per ledger record, in the same commit |
| INV-09 | At most one `pending` operation per employee (B+) |
| INV-10 | No ledger record is ever modified or removed |
| INV-11 | No account that is frozen or closed, or whose customer is not active, gained a ledger record after the status change committed |

## 8. Independent review (2026-12-04)

A read-only financial integrity reviewer (a sub-agent that did not write this document) reviewed the first draft. Verdict: **sound with fixes**; no Critical. The main agent checked every finding against the code and the specifications, and corrected this document.

| Finding | Severity | Verified | Resolution |
|---|---|---|---|
| H1: `debitActiveAccount` and `creditActiveAccount` decide by writing; a rejection committed after a transfer's first write would create money | High | Yes (`account.coordination.ts`) | R4: decide by reads before any write; a write that later misses aborts |
| H2: lost registration answer, action on another computer, then an automatic execution in the old tab | High | Yes (scenario valid under R1 as drafted) | R7 keeps cancel-by-key tombstones; R8 forbids automatic execution after an uncertain registration; S21 |
| M1: duplicate-key error can name the partial index | Medium | Yes | Fresh key lookup after any duplicate-key error |
| M2: reactivated employee and an old pending operation | Medium | Yes | S14 rewritten; owner question FD-03 b |
| M3: which rejections are final | Medium | Yes | Final codes listed in R4 |
| L1 to L5 | Low | Yes | §6 wording, INV-06, audit without key, R2 wording, replay permission |
| Simplification: execute only by ID | — | — | Considered in R2; not adopted (approved inventory) |
| Partial unique index on MongoDB 8 inside transactions | — | Reviewer confirms support; to be proven by T-OPS-04 on the replica set | — |
