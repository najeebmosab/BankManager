# 06 — Transactions, Concurrency, and Idempotency

## Transaction runner (`shared/transaction-runner.ts`)

Options: primary reads, `snapshot` read concern, `majority` write concern with a 5 s timeout, `maxCommitTimeMS` 5 s.

| Situation | Behaviour |
|---|---|
| Body fails with `TransientTransactionError` | Abort, back off (5–100 ms, jittered), run the whole body again |
| Body fails with an error accepted by `retryOn` | Same, using the same attempt budget |
| Any other body error | Abort and rethrow unchanged (business and duplicate-key errors) |
| The first commit answer is `TransientTransactionError` (and not labelled unknown) | The transaction did not commit: retry the body |
| Any other commit error, labelled or not | Treated as unknown: send **only the commit** again; the body is never rerun |
| Still failing after 3 calls, or a non-unknown error after an unknown one | `TRANSACTION_OUTCOME_UNKNOWN` |
| Attempts exhausted after transient conflicts | `CONCURRENT_MODIFICATION` |

Limits: **5 body attempts in total**, **3 commit calls** per attempt, and no new body attempt after 15 s. Sessions are always ended. Nested use is refused.

The body must pass the session to every operation, must not run them in parallel, and must have no external effect.

Limitations: the MongoDB driver may itself resend a commit inside a single `commitTransaction` call, so the limit counts runner calls, not commands sent. An unlabelled error is deliberately not trusted as proof of failure, so a rare definitive commit error is also reported as unknown. The 15 s deadline is checked between attempts; a single running body is bounded only by the server's transaction lifetime (60 s by default) and driver timeouts. `TRANSACTION_OUTCOME_UNKNOWN` must never lead to a new operation; resolving it is Stage 08 work.

## Identifiers

`CUS-`, `ACC-`, `EMP-`, `TRX-` plus 8 Crockford Base32 characters from a cryptographic source. Collisions on the identifier's unique index allow at most **5 identifier attempts in total**. Inside a transaction a collision aborts it, so it consumes both an identifier attempt and a body attempt; a transient conflict keeps the identifier.

## Coordination writes

Snapshot isolation alone does not stop two transactions that only read a shared fact. Each operation therefore writes the shared document.

| Function | Serializes | Changes `updatedAt` |
|---|---|:-:|
| `debitActiveAccount`, `creditActiveAccount` | Balance changes on one account; the funds and limit conditions are in the filter | yes |
| `touchActiveCustomer` | Account opening and financial activity against customer status change | no |
| `replaceCustomerStatus` | Status change, conditional on the expected status | yes |
| `claimEmployeeVersion` | Competing changes to one employee | no |
| `takeAdministrationGuard` | All administrative employee and role changes | no |
| `touchRole` | Role assignment against role deletion | no |

A function returning `undefined` or `false` means its condition no longer holds; the caller must abort.

These are primitives. They write no ledger or audit record and apply no permission. Their tests show database behaviour, not that any banking service is complete.

## Idempotency foundation (`shared/idempotency.ts`)

- The key is a UUID stored in lowercase.
- The fingerprint is SHA-256 over operation, account identifiers, amount, currency, and normalized description (Unicode NFC, trimmed, 1–200 characters).
- The unique index `performedBy_idempotencyKey_unique` allows one ledger record per employee and key, also under concurrent insertion.
- Same fingerprint means replay; a different one means conflict.

Implemented in Stage 08 (`modules/transactions/financial.service.ts`): HTTP handling, authorization before replay, the `Idempotent-Replayed` header, and recovery when the outcome is unknown through the `financialOperations` record ([ADR-014](../decisions/ADR-014-server-side-financial-recovery.md) B+). Every key is registered first; execution, definitive rejection, and cancellation each move the record out of `pending` with a write filtered on `status: 'pending'`, so exactly one wins. Execution writes, in one transaction: the session (live check), customers and accounts in ascending ID order, the ledger record, the audit entry, and the record transition; all decisions are taken from reads before the first write, and a conditional write that then misses aborts everything (`FinancialIntegrityError`). A timeout, reload, failure, or expired wait must never cause a new key or a replacement operation while the outcome is unknown.
