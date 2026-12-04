# Stage 08 — Security review (gate G1)

Date: 2026-12-04. Reviewer: an independent, read-only sub-agent. It edited nothing, ran nothing, and opened no secret or environment file. The main agent verified every finding against the code. Scope:

- `server/src/modules/transactions/`
- `server/src/docs/openapi-transactions.ts`
- the changed router, CORS, administration, account, audit, and error modules
- the database role definition

## Result

**No Critical or High finding.**

## Findings and resolution

| # | Severity | Finding | Resolution | Status |
|---|---|---|---|---|
| 1 | Low | API-53 reload path could answer a replay without a permission confirmed in this request | Fixed together with integrity finding 4: the replay requires a confirming load in this request | FIXED |
| 2 | Low | `cancelByKey`: a second duplicate-key error became a generic 500 | Answers 409 `CONCURRENT_MODIFICATION` | FIXED |
| 3 | Low | `register`: a second key collision answered `UNRESOLVED_OPERATION_EXISTS` | A key collision answers 409 `CONCURRENT_MODIFICATION`; a pending-index collision keeps `UNRESOLVED_OPERATION_EXISTS` | FIXED |
| 4 | Low, design-accepted | Any authenticated active employee can create permanent tombstones and `transaction.cancelled` audit entries with fresh keys (API-55), bounded only by the per-employee rate limit (1,000 per 15 minutes) | Accepted for this internal, educational application: every record names the employee, nothing is anonymous, and R7 requires tombstones to be permanent. A dedicated lower limit for API-55 is a possible later hardening; it needs the owner's approval because it changes approved rate-limit settings | ACCEPTED (recorded) |
| 5 | Info | Definitive rejections (`INSUFFICIENT_BALANCE`, `BALANCE_LIMIT_EXCEEDED`, `ACCOUNT_NOT_FOUND`, `ACCOUNT_NOT_ACTIVE`) reveal facts to a holder of the money permission, without an audit entry | Required by the contract (10 §6); messages carry no figures; every probe leaves a permanent `rejected` record naming the employee | ACCEPTED |
| 6 | Info | A Transaction answer (API-25 to 27, 53) includes account numbers even without `accounts.view` | The Transaction DTO of 10 §2 gates only the balance snapshots. The FinancialOperation DTO (recovery) gates account numbers, as FD-03 requires | ACCEPTED (as specified) |
| 7 | Info | Terminal-state immutability is application-level (the role has `update`) | See integrity finding 10 | ACCEPTED |
| 8 | Info | OpenAPI: the cancel endpoints do not list the rare 409 of finding 2 | Verified already covered: every non-GET operation of the document receives 409 `CONCURRENT_MODIFICATION` and 503 `TRANSACTION_OUTCOME_UNKNOWN` (`server/src/docs/openapi.ts`, error assembly); no change needed | NO_CHANGE_NEEDED |

## Found satisfied

- **Authorization:**
  - Routes match the plan. Money routes are permission-gated at the route and again inside the transaction.
  - Registration and execution by ID check the operation's permission in the service.
  - Cancellation requires a live session and an active owner only.
  - Deny by default; no role names and no administrative override.
- **Ownership:**
  - Every lookup filters on `performedBy`.
  - Another employee's ID answers exactly like an unknown ID, and the check comes before any permission check, so there is no existence oracle.
  - Keys are scoped per employee by the unique index.
- **Injection:** global `sanitizeFilter`; `odm.trusted` only for server-built `$in`, date ranges, and the escaped, anchored number prefix; strict schemas everywhere; a repeated `Idempotency-Key` header fails validation.
- **Leakage:**
  - The key and fingerprint are never selected, returned, logged, or audited.
  - Balance snapshots appear only with `accounts.view`.
  - Messages have fixed wording.
  - The error handler logs only the error name and stack frames.
- **Audit:** money movements and cancellations are audited in the same transaction, actor required.
- **Database:** `financialOperations` has find, insert, and update, without remove; the validator is closed.

## Final verification at G3 (2026-12-04)

The server source is unchanged since G1, apart from the demo-data command and a read-only end-to-end data tool.

The independent G3 review confirmed the following in the code:
- authorization runs on the server, inside each transaction;
- each employee sees only their own operations;
- request schemas are strict;
- error messages are fixed: no balance and no cause detail;
- the audit entry is written in the same transaction;
- the client keeps nothing in browser storage.

Fresh checks on the final source:
- `test:db` security and role tests passed, as part of the 1289;
- the secret scan of 115 changed or new files found only synthetic fixtures;
- `package-lock.json` is unchanged since `0d8dc1c` (audit: 0 vulnerabilities; signatures: 502 verified).

No new finding.
