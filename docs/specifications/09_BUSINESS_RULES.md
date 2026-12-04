# 09 — Business Rules

Status: **APPROVED** unless a rule cites an open item (**PROPOSED**, [03 §9](03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register)). No business rule is implemented as a service; Stage 02 implements only the database constraints and primitives listed in [database 05](../database/05_DATABASE_CONSTRAINTS.md). Rule IDs are stable: retire, never renumber. Tests are defined in [13 §2](13_ACCEPTANCE_CRITERIA.md#2-test-catalog).

## 1. Identifiers

| ID | Rule |
|---|---|
| BR-ID-01 | Business identifiers are random, prefixed, unique, immutable, generated per [08 §3](08_DATABASE_DESIGN.md#3-identifiers-br-id-01) with bounded collision retry. No counters collection. Never used for authorization. Test: T-CON-05. |

## 2. Customers

| ID | Rule |
|---|---|
| BR-CUS-01 | Authorized employees create and update customers. Number is generated; new customers are `active`. Test: T-DOM-01. |
| BR-CUS-02 | `nationalId` is nine digits, unique, synthetic. Duplicates are rejected, including concurrent ones, by the unique index. Test: T-DOM-01. |
| BR-CUS-03 | A customer may own multiple accounts. Customers are never permanently deleted. |
| BR-CUS-05 | Suspended and inactive customers cannot take part in any financial operation. Suspension changes no account status. Tests: T-FIN-08, T-FIN-26. |

### BR-CUS-04 — Status lifecycle (critical)

```mermaid
stateDiagram-v2
  [*] --> active
  active --> suspended
  suspended --> active
  active --> inactive: all accounts closed
  inactive --> active
```

- **Preconditions:** `customers.manageStatus`; target status differs from current.
- **Behavior:** only the four transitions above. Update is conditional on the current status and writes the customer coordination field.
- **Rejections:** any other transition, including `suspended → inactive` and no-op (`INVALID_STATUS_TRANSITION`); deactivation with any `active` or `frozen` account (`CUSTOMER_HAS_OPEN_ACCOUNTS`).
- **Postconditions:** status changed; audit entry in the same transaction; accounts unchanged.
- **Tests:** T-DOM-02, T-CON-01, T-FIN-15.

## 3. Accounts

| ID | Rule |
|---|---|
| BR-ACC-01 | Accounts are `current` or `savings`, with identical financial behavior and no interest. Currency is ILS. |
| BR-ACC-06 | Closed accounts and their history are retained. No endpoint edits a balance. |
| BR-ACC-07 | Freeze, unfreeze, and close do not depend on customer status (OI-11). Test: T-DOM-04. |

### BR-ACC-02 — Opening (critical)

- **Preconditions:** `accounts.create`; customer exists and is `active`.
- **Behavior:** create with generated number, balance 0, status `active`; write the customer coordination field in the same transaction.
- **Rejections:** `CUSTOMER_NOT_FOUND`, `CUSTOMER_NOT_ACTIVE`; any client-supplied balance, currency, number, or status.
- **Postconditions:** account exists; audit entry.
- **Tests:** T-DOM-03, T-CON-01.

### BR-ACC-03 — Freeze and unfreeze

- `active → frozen` needs `accounts.freeze`; `frozen → active` needs `accounts.unfreeze`. Other states: `INVALID_STATUS_TRANSITION`.
- Frozen accounts take part in no financial operation. Audit entry in the same transaction.
- Tests: T-DOM-04, T-FIN-07, T-FIN-14.

### BR-ACC-04 — Closure (critical)

- **Preconditions:** `accounts.close`; status `active`; balance exactly 0.
- **Rejections:** frozen (must be unfrozen first) or closed → `INVALID_STATUS_TRANSITION`; non-zero balance → `ACCOUNT_BALANCE_NOT_ZERO`.
- **Behavior:** one conditional update on status and balance.
- **Postconditions:** `closed`, `closedAt` set, audit entry.
- **Tests:** T-DOM-04, T-FIN-14, T-FIN-20.

| ID | Rule |
|---|---|
| BR-ACC-05 | Closed accounts cannot be reopened, frozen, or used. Test: T-FIN-26. |

A suspended customer's funds move only after reactivation; a frozen account must be unfrozen before it can be emptied and closed.

## 4. Monetary limits

| ID | Rule |
|---|---|
| BR-LIM-01 | Transaction amount: integer 1 to **100,000,000** agorot (ILS 1,000,000.00). Zero, negative, fractional, string, unsafe, or non-finite values → `VALIDATION_ERROR`; above the maximum → `AMOUNT_EXCEEDS_LIMIT`. Tests: T-FIN-02, T-FIN-21, T-FIN-23. |
| BR-LIM-02 | Account balance: **0** to **1,000,000,000** agorot (ILS 10,000,000.00). A resulting destination balance above the maximum rejects the whole operation (`BALANCE_LIMIT_EXCEEDED`). Test: T-FIN-22. |
| BR-LIM-03 | All arithmetic is integer arithmetic. Aggregates are verified as safe integers; otherwise `AGGREGATE_OUT_OF_RANGE`, never an approximate figure. Test: T-FIN-17. |

These are technical limits of a portfolio application, not banking regulations.

## 5. Financial operations

| ID | Rule |
|---|---|
| BR-FIN-01 | Integer agorot, ILS only. No floating-point arithmetic, including in the client. Test: T-FIN-23. |
| BR-FIN-02 | No overdraft, no negative balance, no credit limit. Test: T-FIN-04. |
| BR-FIN-03 | Every participating account is `active` and every owning customer is `active`, evaluated inside the transaction. Tests: T-FIN-07, T-FIN-08, T-FIN-26. |
| BR-FIN-04 | Balance changes and the transaction record commit or fail together. No non-atomic fallback. Test: T-FIN-16. |
| BR-FIN-08 | Transaction records are never modified or deleted. Test: T-FIN-25. |
| BR-FIN-09 | Corrections are new compensating transactions with a clear description, subject to all normal rules. No reversal or approval workflow. Test: T-FIN-25. |
| BR-FIN-10 | For every account, balance equals credits minus debits; the total of all balances equals total deposits minus total withdrawals. Snapshots chain consistently. Tests: T-FIN-18, T-FIN-19. |

### BR-FIN-05 — Deposit (critical)

- **Preconditions:** `transactions.deposit`; valid `Idempotency-Key`; BR-LIM-01; BR-FIN-03.
- **Behavior:** conditionally increase the destination while the result stays within BR-LIM-02; insert the record with before/after snapshot.
- **Rejections:** `ACCOUNT_NOT_FOUND`, `ACCOUNT_NOT_ACTIVE`, `CUSTOMER_NOT_ACTIVE`, `AMOUNT_EXCEEDS_LIMIT`, `BALANCE_LIMIT_EXCEEDED`.
- **Postconditions:** balance increased by exactly the amount; one record; audit entry.
- **Tests:** T-FIN-01, T-FIN-22, T-FIN-16.

### BR-FIN-06 — Withdrawal (critical)

- **Preconditions:** `transactions.withdraw`; key; BR-LIM-01; BR-FIN-03.
- **Behavior:** conditionally decrease the source only if `balance ≥ amount`.
- **Rejections:** as deposit, plus `INSUFFICIENT_BALANCE`.
- **Postconditions:** balance decreased exactly; never negative; record and audit.
- **Tests:** T-FIN-03, T-FIN-04, T-FIN-12, T-FIN-14.

### BR-FIN-07 — Internal transfer (critical)

- **Preconditions:** `transactions.transfer`; key; BR-LIM-01; both accounts satisfy BR-FIN-03; accounts differ (same customer allowed).
- **Behavior:** debit and credit in one transaction with one record.
- **Rejections:** `SAME_ACCOUNT_TRANSFER`, `INSUFFICIENT_BALANCE`, `BALANCE_LIMIT_EXCEEDED`, account or customer errors.
- **Postconditions:** sum of the two balances unchanged; record with two snapshots; audit entry.
- **Tests:** T-FIN-05, T-FIN-06, T-FIN-13, T-FIN-16, T-FIN-22.

## 6. Idempotency

| ID | Rule |
|---|---|
| BR-IDM-01 | Registration (API-51), deposit, withdrawal, transfer, and cancellation by key (API-55) require an `Idempotency-Key` header containing a UUID. Missing → `IDEMPOTENCY_KEY_REQUIRED`; malformed → `VALIDATION_ERROR`. Test: T-FIN-10. |
| BR-IDM-02 | The fingerprint is SHA-256 over a canonical JSON serialization (fixed key order) of operation, source account ID, destination account ID, amount, currency, and normalized description. Test: T-FIN-10. |
| BR-IDM-03 | Keys are scoped to the authenticated employee. Every key is first registered as a financial operation record (`financialOperations`, [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md) B+), which keeps the payload and fingerprint permanently; a successful execution also stores them on the transaction record. A definitive business rejection closes the record as `rejected`; the same key then answers that rejection for ever and never executes. Non-final refusals (authorization, conflict, unknown outcome) leave it `pending`. *Amended 2026-12-04 (FD-01).* Tests: T-FIN-10, T-OPS-06. |
| BR-IDM-04 | Same employee, key, and fingerprint → the original result, with no further execution, even if account or customer state has since changed. Authentication and the operation permission are still required. Test: T-FIN-09. |
| BR-IDM-05 | Same employee and key with a different fingerprint, including another operation → `IDEMPOTENCY_KEY_CONFLICT`. Test: T-FIN-10. |
| BR-IDM-06 | Concurrent duplicates execute once, guaranteed by the unique index. Each attempt looks up the key **before** evaluating business conditions, and again after a duplicate-key error or a business rejection, so a duplicate of a committed request receives the original result rather than, for example, insufficient funds. The same lookup runs, as a new read outside any aborted transaction, after retries are exhausted and before `CONCURRENT_MODIFICATION` is returned; with B+ the lookup reads the operation record, whose terminal state (`executed`, `rejected`, `cancelled`) is answered. Test: T-FIN-11. |
| BR-IDM-07 | After a network error, timeout, 5xx, or `TRANSACTION_OUTCOME_UNKNOWN`, the outcome is unresolved: the client retries only with the same key and payload, and no later error response (including `CONCURRENT_MODIFICATION`, 429, 401, or 403) releases the key. Only an authoritative server answer for that key resolves it: the returned transaction, a stored definitive rejection, or a confirmed cancellation (API-53 to 55). *Amended 2026-12-04 (FD-01, FD-04).* A history check informs the employee and resolves nothing. An unresolved operation is never presented as failed or unsent. The key is registered on the server (API-51) before the first money request, bound to one employee, and kept until resolved; if the registration answer is not confirmed, no money request is sent, and the operation is treated as unresolved (the employee may retry the registration, or cancel by key). Nothing executes automatically: a retry needs the employee's explicit confirmation (FD-04). The client never retries a financial mutation with a new key automatically. Tests: T-FIN-24, T-FIN-27. |
| BR-IDM-08 | While an outcome is unresolved, none of these authorizes a new key or a replacement operation: elapsed time; absence from transaction history; a similar historical record, including one the employee selects; a reload; a closed tab; sign-out or session interruption. The key survives a closed tab, sign-out, and another computer because it is held by the server record ([ADR-014](../decisions/ADR-014-server-side-financial-recovery.md), APPROVED B+ 2026-12-04). Tests: T-FIN-27, T-OPS-05, T-OPS-11. |
| BR-IDM-09 | At most one `pending` financial operation exists per employee, enforced by a partial unique index. While one exists, every new registration of that employee is refused with `UNRESOLVED_OPERATION_EXISTS`, from any session, tab, browser, or device, until it is executed, rejected, or cancelled. Only the owner can see, execute, or cancel it; another employee's operation answers `OPERATION_NOT_FOUND`. Execution needs the live session, an active employee, the operation permission, and every business rule; cancellation needs only an authenticated active owner and never reverses an executed operation. A deactivated employee's pending operation stays inert. *Added 2026-12-04 (FD-02, FD-03).* Tests: T-OPS-04, 05, 07, 08, 12. |

### Idempotent execution (critical; BR-IDM-01 to 09)

- **Preconditions:** authenticated active employee with the operation permission; well-formed key; valid body.
- **Behavior:** register the operation (API-51); look up employee and key; replay a terminal record (executed, rejected, cancelled) on a matching fingerprint; otherwise execute once in a transaction that writes balances, the ledger record with key and fingerprint, the audit entry, and the `pending` → `executed` transition.
- **Rejections:** missing or malformed key; `IDEMPOTENCY_KEY_CONFLICT`; `OPERATION_NOT_REGISTERED`; `OPERATION_CANCELLED`; `UNRESOLVED_OPERATION_EXISTS` (registration); the operation's business errors.
- **Postconditions:** at most one transaction per employee and key; a definitive rejection closes the record; a cancelled key never executes.
- **Tests:** T-FIN-09, T-FIN-10, T-FIN-11, T-FIN-24, T-FIN-27, T-OPS-01 to 14.

BR-IDM-07 was amended and BR-IDM-08 added on 2026-11-28 by the owner's financial safety instruction. BR-IDM-01, 03, 06, 07, and 08 were amended and BR-IDM-09 added on 2026-12-04 by the owner's approval of ADR-014 B+ (FD-01 to FD-04).

## 7. Concurrency

Mechanics: [08 §7](08_DATABASE_DESIGN.md#7-concurrency-coordination).

| ID | Rule (must hold under concurrency) | Tests |
|---|---|---|
| BR-CON-01 | A financial operation cannot commit against a customer suspended or deactivated concurrently: both write the customer. | T-FIN-15 |
| BR-CON-02 | An account cannot be opened for a concurrently deactivated customer. | T-CON-01 |
| BR-CON-03 | Withdrawals cannot commit against concurrently frozen or closed accounts. | T-FIN-14 |
| BR-CON-04 | Concurrent withdrawals and transfers never overdraw or lose updates. | T-FIN-12, T-FIN-13 |
| BR-CON-05 | Role deletion and role assignment cannot both succeed so as to leave a dangling reference. | T-CON-02 |
| BR-CON-06 | Transient conflicts allow at most 5 body attempts in total with full revalidation, then `CONCURRENT_MODIFICATION`; an unknown commit result allows at most 3 commit calls and never reruns the body (OI-12). | T-FIN-13, T-FIN-24 |
| BR-CON-07 | Concurrent administrative changes never leave zero active administrators. | T-CON-03 |
| BR-CON-08 | No session or token survives a password change, reset, or deactivation that it raced: sign-in and token issuance write the employee conditionally on the version they read. | T-CON-06, T-CON-07 |

### Conflicting operations (critical; BR-CON-01 to 08)

- **Preconditions:** replica-set transactions available; the shared documents of [08 §7](08_DATABASE_DESIGN.md#7-concurrency-coordination) are written by every competing operation.
- **Behavior:** conditional writes, then bounded retry with all conditions re-read.
- **Rejections:** the business error found on revalidation, or `CONCURRENT_MODIFICATION` after exhaustion.
- **Postconditions:** the invariant named by each rule holds.
- **Tests:** as listed per rule.

## 8. Employees

| ID | Rule |
|---|---|
| BR-EMP-01 | Email and employee number are unique. Each employee has one role. Employees are never deleted. Test: T-DOM-06. |
| BR-EMP-06 | Deactivation revokes all sessions and clears pending tokens in the same transaction. Reactivation restores no session; a never-activated employee requests a new link (OI-02, OI-03). Test: T-SEC-02. |
| BR-EMP-07 | No payroll, attendance, shifts, or other HR functions. |
| BR-EMP-08 | Every active employee may view their profile, change first name, last name, and phone, and change their password. Email, role, status, permissions, and other privileged fields are never writable through self-service; unknown fields are rejected. Tests: T-DOM-12, T-SEC-24. |

### BR-EMP-02 — Creation (critical)

- **Preconditions:** `employees.create` **and** `employees.assignRole`; assigned role's permissions within the actor's (BR-RBAC-03); protected role only by its holders.
- **Behavior:** create `active`, not activated, without password; issue activation token; audit. The message is sent after commit; if sending fails the employee can request a new link once the 5-minute reissue cooldown has passed (OI-09).
- **Rejections:** `FORBIDDEN`, `PRIVILEGE_ESCALATION_DENIED`, `DUPLICATE_EMAIL`, `ROLE_NOT_FOUND`.
- **Postconditions:** cannot sign in until activation. No default or emailed password.
- **Tests:** T-DOM-05, T-SEC-19.

### BR-EMP-03 — Administering another employee (critical)

- Applies to edit, activation, deactivation, and role assignment.
- **Preconditions:** operation permission; target's current effective permissions ⊆ actor's; resulting permissions ⊆ actor's; a protected-role target only by a protected-role holder. Equal authority qualifies (OI-26, approved 2026-12-03). Evaluated inside the transaction.
- **Behavior:** take the administration guard, re-read actor, target, and roles, check authority, apply the change, increment the employee version.
- **Rejections:** `PRIVILEGE_ESCALATION_DENIED`; `LAST_ADMINISTRATOR`.
- **Postconditions:** change and audit committed. The sign-in email never changes (BR-EMP-05).
- **Tests:** T-SEC-10, T-SEC-11.

| ID | Rule |
|---|---|
| BR-EMP-04 | Administrative endpoints reject the actor targeting themselves for role or status change (`SELF_OPERATION_FORBIDDEN`) (OI-03). Own name and phone change through self-service, or through API-31 when the actor holds `employees.update` (Q-03, owner decision 2026-12-03); the email never changes. Test: T-SEC-24. |
| BR-EMP-05 | The sign-in and recovery email is set at creation and cannot be changed through any application API, by anyone (OI-27). Password recovery delivers only to it. No administrator sets, sees, or receives another employee's password or token. Tests: T-SEC-10, T-SEC-27. |
| BR-EMP-09 | Employee status transitions are `active → inactive` and `inactive → active` only; a no-op is rejected (`INVALID_STATUS_TRANSITION`). Activation through the link is not a status change. Tests: T-SEC-02, T-SEC-19. |

## 9. Roles and permissions

| ID | Rule |
|---|---|
| BR-RBAC-01 | Authorization uses permission keys, never role names; backend enforced; deny by default. Test: T-SEC-08. |
| BR-RBAC-02 | Effective permissions are loaded for each request, so changes apply to subsequent requests (OI-20). Test: T-SEC-09. |
| BR-RBAC-03 | Nobody grants, assigns, or creates authority beyond their own: every permission added to or present in an assigned or edited role must be held by the actor. Test: T-SEC-10. |
| BR-RBAC-04 | Editing or deleting a role requires its current and resulting permissions ⊆ actor's. Test: T-SEC-10. |
| BR-RBAC-05 | The System Administrator role is identified by immutable `systemKey = SYSTEM_ADMINISTRATOR`, holds all 26 permissions, and cannot be deleted, modified, or re-identified (`PROTECTED_ROLE`) (OI-04). It is the only permanently protected role. Tests: T-DOM-07, T-SEC-11. |
| BR-RBAC-07 | `GET /roles?assignable=true` needs `employees.assignRole` and returns only `id`, `name`, `description` of roles the actor may assign. Test: T-DOM-07. |
| BR-RBAC-08 | Nested resources require both permissions: customer accounts (`customers.view` + `accounts.view`), customer transactions (`customers.view` + `transactions.view`), account transactions (`accounts.view` + `transactions.view`). Test: T-SEC-22. |
| BR-RBAC-09 | Custom roles can be created and edited; names are unique; every custom role holds at least one valid permission key (Q-05, owner decision 2026-12-03; otherwise `VALIDATION_ERROR`); assigned roles cannot be deleted (`ROLE_IN_USE`). Tests: T-DOM-07, T-CON-02. |
| BR-RBAC-10 | Read access: permission catalog and role details need `roles.view`; employee list and detail need `employees.view`; own profile and minimum settings need only authentication. No broad permission is granted to fill a dropdown. |

### BR-RBAC-06 — Last active administrator (critical)

- **Definition:** an *active administrator* is `status = active`, activated, and assigned the protected role.
- **Preconditions:** the operation would deactivate or reassign a protected-role holder.
- **Behavior:** deactivation or reassignment is rejected if it would leave none; enforced in a transaction holding the administration guard.
- **Rejection:** `LAST_ADMINISTRATOR`. Pending-activation administrators do not count. Retained and enforced on the server even though self-targeting is refused, because concurrent administrative requests can reach it (Q-04, owner decision 2026-12-03; T-CON-03).
- **Postcondition:** at least one active administrator at all times after bootstrap.
- **Tests:** T-SEC-11, T-CON-03.

## 10. Authentication

| ID | Rule |
|---|---|
| BR-AUTH-01 | Sign-in requires correct credentials, `active` status, and completed activation. All failures, including over-long passwords, return `INVALID_CREDENTIALS` (OI-23) and are audited. Tests: T-SEC-01, T-SEC-02. |
| BR-AUTH-02 | Access tokens are JWTs valid 15 minutes, held in memory, sent as Bearer; signature, expiry, issuer, audience, and live session are validated. Tests: T-SEC-03, T-SEC-04, T-SEC-05. |
| BR-AUTH-03 | Sessions end absolutely after 24 hours, or 7 days with Remember Me. Refresh tokens live in HttpOnly cookies and only their hashes are stored. Test: T-SEC-05. |
| BR-AUTH-04 | Each refresh rotates the token atomically. Exactly one of several concurrent requests with the same token succeeds. Tests: T-SEC-07. |
| BR-AUTH-05 | Reuse of a superseded token revokes the session. Within the grace window (OI-08) the immediately previous token receives a retryable conflict and **no** credentials. Tests: T-SEC-06, T-SEC-07. |
| BR-AUTH-06 | Passwords: at least 15 characters (Unicode code points) and at most 72 UTF-8 bytes after NFC normalization; no truncation; no NUL; common passwords blocked; bcrypt with benchmarked cost; no composition rules or periodic change. The common and compromised password list is **DEFERRED** (S4-9): until it is approved only the [interim policy](11_SECURITY_ARCHITECTURE.md#6-password-security-and-employee-activation) applies, this part of the rule is not met, and production startup is refused. Test: T-SEC-20. |
| BR-AUTH-07 | New employees set their password through a random, hashed, purpose-bound, expiring, single-use activation token. Test: T-SEC-19. |
| BR-AUTH-08 | Reset tokens expire after 15 minutes, are single-use, consumed atomically, and replaced by any newer token. A new token is not issued within 5 minutes of the previous one (OI-09). Forgot-password responses are identical whether or not the account exists. Tests: T-SEC-16, T-CON-04. |
| BR-AUTH-09 | Password change or reset, and deactivation revoke all of the employee's sessions and remove any pending token. Logout revokes the session named by any authentic refresh token, current or superseded; sign-in revokes the session named by a presented authentic cookie. Tests: T-SEC-02, T-SEC-06, T-SEC-17. |
| BR-AUTH-10 | Development email is written to an ignored local directory, never sent, never printed to logs. The adapter starts only when `NODE_ENV` is explicitly `development` or `test`, the application URL is loopback, and the directory is inside `.local/`. Test: T-SEC-25. |

### Refresh rotation (critical; BR-AUTH-03 to 05)

- **Preconditions:** authentic token; session not revoked or expired; employee active.
- **Behavior:** one conditional rotation of the current token.
- **Rejections:** retryable conflict within the grace window; reuse detection otherwise; expired or revoked session.
- **Postconditions:** exactly one current token; a superseded token never yields credentials.
- **Tests:** T-SEC-05, T-SEC-06, T-SEC-07.

### Token consumption (critical; BR-AUTH-07, 08)

- **Preconditions:** matching unexpired token of a stored purpose; employee active; password meets BR-AUTH-06.
- **Behavior:** conditional atomic consumption with the changes in [08 §4.4](08_DATABASE_DESIGN.md#44-employees).
- **Rejections:** `INVALID_OR_EXPIRED_TOKEN`, `PASSWORD_POLICY_VIOLATION` (token remains usable).
- **Postconditions:** password set, token removed, sessions revoked, audit written.
- **Tests:** T-SEC-16, T-SEC-19, T-CON-04.

## 11. Settings

| ID | Rule |
|---|---|
| BR-SET-01 | Exactly one settings record. Currency `ILS` and timezone `Asia/Jerusalem` are read-only; only `bankName` is editable with `settings.manage`. Test: T-DOM-08. |
| BR-SET-02 | Every active employee may read `bankName`, `currency`, `timezone`; update metadata is returned only with `settings.manage` (OI-24). Test: T-DOM-08. |

## 12. Reporting and dashboard

| ID | Rule |
|---|---|
| BR-RPT-01 | All figures are calculated from stored data; none is hard-coded. Test: T-DOM-10. |
| BR-RPT-02 | Internal transfers change no total-balance figure and are never counted as deposits or withdrawals; their volume is reported separately. Test: T-DOM-10. |
| BR-RPT-03 | Dates are Asia/Jerusalem business dates. A range `from..to` is inclusive and converted to the UTC half-open interval from local start of `from` to local start of the day after `to`, correct across daylight-saving changes. At most 366 days (OI-15). Test: T-DOM-10. |
| BR-RPT-04 | Transaction volume (flows in a period) and account balances (a point-in-time stock, "as of now") are labelled separately. Historical balance reconstruction is not in scope. |
| BR-RPT-06 | Aggregates respect BR-LIM-03. |

### Calculation definitions

| Figure | Definition |
|---|---|
| Total customer balances | Sum of `balanceMinor` over all accounts (closed accounts are zero) |
| Customer count | All customers, with a per-status breakdown |
| Active accounts | Accounts with status `active` |
| Deposits, withdrawals | Count and sum by type in the period |
| Net external flow | Deposits minus withdrawals |
| Transfer volume | Count and sum of transfers in the period |
| New customers, opened and closed accounts | By `createdAt` or `closedAt` in the period |
| Employee activity | Transaction count and amount per type per performing employee in the period |

### BR-RPT-05 — Dashboard permissions (OI-05)

All dashboard endpoints need `dashboard.view`. Unauthorized values are **absent from the response**.

| Element | Additional permission |
|---|---|
| Total customer balances | `accounts.view` |
| Customer count | `customers.view` |
| Active account count | `accounts.view` |
| Today's transaction counts and amounts | `transactions.view` |
| Activity chart (`/dashboard/activity`) | `transactions.view` (else 403) |
| Recent transactions (`/dashboard/recent-transactions`) | `transactions.view` (else 403) |
| Quick action: new customer | `customers.create` |
| Quick action: open account | `accounts.create` + `customers.view` |
| Quick action: deposit / withdraw / transfer | matching `transactions.*` + `accounts.view` |

Test: T-SEC-23.

## 13. Audit

| ID | Rule |
|---|---|
| BR-AUD-01 | Sensitive state changes write their audit entry **in the same transaction**; if auditing fails, the change fails. Refresh-reuse revocation is a state change and is audited with it. Failed sign-ins and other events without a state change are recorded separately and their failure never reveals information. Tests: T-DOM-09, T-FIN-16. |
| BR-AUD-02 | Action catalog: `auth.login.succeeded`, `auth.login.failed`, `auth.logout`, `auth.refresh.reuse_detected`, `auth.password.changed`, `auth.password.reset_requested`, `auth.password.reset`, `auth.account.activated`, `profile.updated`, `customer.created`, `customer.updated`, `customer.status_changed`, `account.opened`, `account.frozen`, `account.unfrozen`, `account.closed`, `transaction.deposit`, `transaction.withdrawal`, `transaction.transfer`, `transaction.cancelled` (entity type `FinancialOperation`; added 2026-12-04, FD-01), `employee.created`, `employee.updated`, `employee.status_changed`, `employee.role_changed`, `role.created`, `role.updated`, `role.deleted`, `settings.updated`. |
| BR-AUD-03 | Never record passwords, hashes, tokens, cookies, idempotency keys, or reset links. For personal data (`nationalId`, email, phone, date of birth, address) record only that the field changed, as `[REDACTED]`. Attempted emails of failed sign-ins are not stored. Status, role, permission, bank-name, and amount values may be recorded. Test: T-SEC-26. |
| BR-AUD-04 | `employeeId` is null when no authenticated employee exists. |
| BR-AUD-05 | Audit data is read only through `GET /audit-logs` with `auditLogs.view`; customer activity uses entity filtering (OI-16) and is never embedded in customer responses. Entries are immutable. Test: T-DOM-09. |
| BR-AUD-06 | The audit writer is built in Stage 04; the viewer in Stage 10. |
