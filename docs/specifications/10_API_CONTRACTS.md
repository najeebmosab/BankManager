# 10 — API Contracts

Status: inventory **APPROVED** (54 versioned endpoints + 1 health = 55; API-51 to API-55 added on 2026-12-04 by the owner's approval of [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md) B+, FD-01). Field-level contracts are the design baseline; items citing an OI marked PROPOSED in the register are **PROPOSED**. **Implemented: API-01 to API-08** (Stage 04), **API-09 to API-13** (Stage 06), **API-14 and API-16 to API-22** (Stage 07), **API-28 to API-39** (Stage 05), **API-15, API-23 to API-27, and API-51 to API-55** (Stage 08, closed 2026-12-05), **API-47 to API-49** (Stage 10, 2026-12-06), **API-40 to API-46** (Stage 09, field-level shapes in the [Stage 09 plan §2](../progress/STAGE_09_PLAN.md#2-response-contracts-as-implemented-field-level-detail-of-10-9-and-10), awaiting owner acceptance) **and API-50** (Stage 01); the OpenAPI document describes implemented endpoints only. All 55 operations are implemented. Any additional endpoint needs a documented justification and approval.

## 1. Conventions

- Base path `/api/v1`. JSON UTF-8. JSON request body limit 100 KB, that is 102,400 bytes (OI-24, **APPROVED**); it applies to every route. Compressed request bodies (`Content-Encoding` other than `identity`) are refused with 400 `MALFORMED_REQUEST`. A non-empty body whose content type is not `application/json` is refused with the same status and code (S4-6, **APPROVED**; implemented in Stage 04). Timestamps ISO 8601 UTC. Money as integer agorot (`amountMinor`). IDs are 24-character hex strings.
- All request schemas are Zod objects that **reject unknown fields**. Query parameters are allowlisted; operator-like objects are rejected.
- Authentication: **Bearer** (access token), **Cookie** (refresh cookie plus CSRF controls), or **Public**. **Unless an endpoint states otherwise, authentication is Bearer.**
- OpenAPI schemas are generated from the validation definitions where practical.
- Static routes are registered before parameterized routes.
- Documentation routes `/api/docs` and `/api/openapi.json` are technical routes outside this inventory (OI-14, **APPROVED**). They are served when `NODE_ENV` is `development` or `test` and are not registered in production.
- Every response carries a server-generated `X-Request-Id` header, equal to `error.requestId` in failures.

### 1.1 Envelopes

```json
{ "success": true, "data": {} }
```
```json
{ "success": true, "data": [], "pagination": { "page": 1, "pageSize": 20, "totalItems": 100, "totalPages": 5 } }
```
```json
{ "success": false, "error": { "code": "INSUFFICIENT_BALANCE", "message": "Insufficient account balance.", "requestId": "req_123" } }
```

Validation errors may add `error.details: [{ "field", "message" }]`, with field and message only and never a submitted sensitive value (OI-24). Messages never include secrets or internals.

### 1.2 Lists

`page` (≥1, default 1), `pageSize` (1–100, default 20), `sort` (allowlisted field), `order` (`asc` `desc`, default `desc` for `createdAt`). Every sort ends with `_id` as tie-breaker, except a sort on a unique key, which is already total and needs none (owner decision P6-02, 2026-12-03: API-09 `sort=customerNumber`). `search` ≤100 characters, escaped. Date filters `from`, `to` are `YYYY-MM-DD` business dates with `from ≤ to` (BR-RPT-03).

### 1.3 Errors common to endpoints

| Applies to | Status and code |
|---|---|
| All | 400 `VALIDATION_ERROR`, 400 `MALFORMED_REQUEST`, 413 `PAYLOAD_TOO_LARGE`, 429 `RATE_LIMITED`, 500 `INTERNAL_ERROR`, 503 `SERVICE_UNAVAILABLE` |
| Bearer | 401 `UNAUTHENTICATED`, 401 `TOKEN_EXPIRED`, 401 `SESSION_REVOKED` |
| Permission-checked | 403 `FORBIDDEN` |
| Cookie, login, forgot password, reset password | 403 `CSRF_REJECTED` |
| A request of another website | 403 `CSRF_REJECTED` ([11 §10](11_SECURITY_ARCHITECTURE.md#10-csrf-cors-and-headers)) |
| Transactional mutations | 409 `CONCURRENT_MODIFICATION`, 503 `TRANSACTION_OUTCOME_UNKNOWN` |
| `:id` routes | 404 with the entity code, for example `CUSTOMER_NOT_FOUND` |
| Unmatched method or path | 404 `ROUTE_NOT_FOUND` (OI-28, **APPROVED**) |

Per-endpoint "Errors" lists only the additional codes.

**Exception (owner decision D2, Stage 04):** API-06 `POST /auth/forgot-password` answers 202 for every request that passes the request checks (origin, rate limit, body, validation). The work runs after the response, so a write conflict, a mail failure, or an unavailable database does not change the answer; it is logged without request data. This keeps the identical response of [11 §7](11_SECURITY_ARCHITECTURE.md#7-password-recovery).

`ROUTE_NOT_FOUND` means that no route matched. A matched `:id` route with a missing record answers with its entity code instead. No 405 is used. The request body is parsed before routing, so an oversized or malformed JSON body answers 413 or 400 even on an unmatched path.

## 2. Data transfer objects

| DTO | Fields |
|---|---|
| Me | `id, employeeNumber, firstName, lastName, email, phone, role {id, name}, permissions [key], lastLoginAt` |
| Customer | `id, customerNumber, firstName, lastName, nationalId, email, phone, dateOfBirth, address, status, createdAt, updatedAt` (list: `nationalId` masked, no address or date of birth; OI-10) |
| CustomerAcknowledgement | `id, customerNumber, status, updatedAt`: the answer of API-11 to API-13 to an actor without `customers.view`; no personal information (owner decision P6-04, 2026-12-03) |
| CustomerSummary | `id, customerNumber, firstName, lastName` |
| AccountAcknowledgement | `id, accountNumber, status, updatedAt`: the answer of API-18 to API-21 to an actor without `accounts.view`; no balance or customer (Stage 07 decision D7-04, following P6-04) |
| Account | `id, accountNumber, customerId, customer?: CustomerSummary (only with customers.view), accountType, balanceMinor, currency, status, createdAt, updatedAt, closedAt` |
| EmployeeRef | `id, employeeNumber, firstName, lastName` |
| FinancialOperation | `id, operation (deposit \| withdrawal \| transfer \| null for a cancelled unknown key), source?: {id, accountNumber?}, destination?: {id, accountNumber?}, amountMinor \| null, currency \| null, description \| null, status (pending \| executed \| rejected \| cancelled), transaction?: {id, transactionNumber} (executed), rejectionCode? (rejected), createdAt, resolvedAt \| null`. Account numbers only with `accounts.view`. Never the key or fingerprint (FD-01, 2026-12-04) |
| Transaction | `id, transactionNumber, type, source?: {id, accountNumber}, destination?: {id, accountNumber}, amountMinor, currency, description, balanceSnapshots (only with accounts.view, also in create and replay responses; OI-07), performedBy: EmployeeRef, createdAt` |
| Employee | `id, employeeNumber, firstName, lastName, email, phone, role {id, name}, status, activationPending, lastLoginAt, createdAt, updatedAt, allowedActions [update, changeStatus, assignRole]` |
| Role | `id, name, description, permissionKeys [], isSystemRole, assignedEmployeeCount, createdAt, updatedAt, allowedActions [update, delete]` |
| Permission | `key, name, module, description` |
| AuditLog | `id, employee: EmployeeRef \| null, action, entityType, entityId, changes, requestId, createdAt` |
| Settings | `bankName, currency, timezone` (+ `updatedBy, updatedAt` with `settings.manage`) |

`allowedActions` is computed by the server from the authority policy for the current actor; clients use it for presentation only, and every operation enforces authorization independently (owner decision 2026-12-03).

Never returned: `passwordHash`, token hashes, `credentialToken`, `idempotencyKey`, `requestFingerprint`, internal version fields.

Roles are referenced in requests by `permissionKeys`; the service maps keys to `permissionIds`.

## 3. Authentication

### API-01 `POST /auth/login`
Sign in. **Auth:** Public (Origin and CSRF header checked). **Permission:** none.
**Body:** `email` (email), `password` (string, non-empty, at most 1,024 characters; the service normalizes it and answers `INVALID_CREDENTIALS` above 72 bytes), `rememberMe` (boolean, default false).
**Response 200:** `{ accessToken, expiresInSeconds, user: Me }` and the refresh cookie.
**Errors:** 401 `INVALID_CREDENTIALS`.
**Rules:** BR-AUTH-01, 02, 03, 09, BR-CON-08.

### API-02 `POST /auth/logout`
Revoke the current session. **Auth:** Cookie. **Body:** none.
**Response 200:** `{}`; cookie cleared. Revokes the session named by any authentic token, current or superseded. Idempotent, also with a missing or invalid cookie.
**Rules:** BR-AUTH-09.

### API-03 `POST /auth/refresh`
Rotate the refresh token and issue an access token; used for restoration and renewal. **Auth:** Cookie. **Body:** none.
**Response 200:** `{ accessToken, expiresInSeconds, user: Me }` and a new cookie.
**Errors:** 401 `UNAUTHENTICATED`, 401 `SESSION_REVOKED`, 401 `REFRESH_REUSE_DETECTED`, 409 `REFRESH_CONFLICT_RETRY` (no credentials, cookie untouched).
**Rules:** BR-AUTH-03, 04, 05.

### API-04 `GET /auth/me`
Current identity and permissions. **Auth:** Bearer. **Permission:** none. **Response 200:** `Me`.
**Rules:** BR-RBAC-02, 10.

### API-05 `PATCH /auth/me`
Update own profile. **Auth:** Bearer. **Permission:** none.
**Body:** at least one of `firstName`, `lastName` (1–50), `phone`. Any other field, including `email`, `roleId`, `status`, `permissions`, is rejected.
**Response 200:** `Me`.
**Rules:** BR-EMP-08, BR-AUD-01.

### API-06 `POST /auth/forgot-password`
Request a password-reset or, for a pending employee, activation message. **Auth:** Public (Origin checked). **Body:** `email`.
**Response 202:** always `{ "message": "If the account exists, instructions have been sent." }`.
**Rules:** BR-AUTH-07, 08, 10.

### API-07 `POST /auth/reset-password`
Consume a reset or activation token and set the password. **Auth:** Public (Origin checked). **Body:** `token`, `newPassword`.
**Response 200:** `{}`; all sessions revoked; no automatic sign-in.
**Errors:** 400 `INVALID_OR_EXPIRED_TOKEN`, 400 `PASSWORD_POLICY_VIOLATION`.
**Rules:** BR-AUTH-06, 07, 08, 09.

### API-08 `POST /auth/change-password`
Change own password. **Auth:** Bearer. **Permission:** none. **Body:** `currentPassword`, `newPassword`.
**Response 200:** `{}`; all sessions including the current one revoked; cookie cleared.
**Errors:** 400 `CURRENT_PASSWORD_INCORRECT`, 400 `PASSWORD_POLICY_VIOLATION`.
**Rules:** BR-AUTH-06, 09, BR-EMP-08.

## 4. Customers

### API-09 `GET /customers`
List customers. **Permission:** `customers.view`.
**Query:** list parameters; `search` (number, name, national ID, email, phone): escaped, case-insensitive prefix match; the national ID only when the whole term is exactly 9 digits, and then exact (S6-04, OI-10); `status`; `from`, `to` (created); `sort`: `createdAt` `lastName` `customerNumber`.
**Response 200:** paginated Customer (list form). **Rules:** BR-CUS-01.

### API-10 `GET /customers/:id`
**Purpose:** View one customer.
**Permission:** `customers.view`. **Response 200:** Customer. Embeds no accounts, transactions, or audit data. **Rules:** BR-AUD-05.

### API-11 `POST /customers`
**Purpose:** Create a customer.
**Permission:** `customers.create`.
**Body:** `firstName, lastName, nationalId, email, phone, dateOfBirth, address` ([08 §4.1](08_DATABASE_DESIGN.md#41-customers)). Client may not set `customerNumber` or `status`.
**Response 201:** Customer with `customers.view`, otherwise CustomerAcknowledgement (P6-04; judged on the permissions read in the transaction). **Errors:** 409 `DUPLICATE_NATIONAL_ID`, 500 `IDENTIFIER_GENERATION_FAILED`.
**Rules:** BR-ID-01, BR-CUS-01, 02.

### API-12 `PATCH /customers/:id`
**Purpose:** Edit customer information.
**Permission:** `customers.update`.
**Body:** `expectedUpdatedAt` (required) and any of the API-11 fields (national ID editability: OI-10); at least one field. `expectedUpdatedAt` is the `updatedAt` of the record the edit was prepared from, exactly as the API returned it (ISO 8601, UTC, milliseconds).
**Optimistic concurrency** (owner decision P6-03, 2026-12-03): the edit applies only if the record's `updatedAt` still equals `expectedUpdatedAt`; the check and the write are atomic (the value is also in the update filter). Every change of the record's information or status gives it a new, strictly later `updatedAt`; account activity does not. Otherwise 409 `CONCURRENT_MODIFICATION`: nothing is written or audited. Authorization (403) and existence (404) are decided before the version. An unchanged request on the current version writes and audits nothing.
**Response 200:** Customer with `customers.view`, otherwise CustomerAcknowledgement (P6-04). **Errors:** 409 `CONCURRENT_MODIFICATION`, 409 `DUPLICATE_NATIONAL_ID`. **Rules:** BR-CUS-01, 02, BR-AUD-03.

### API-13 `PATCH /customers/:id/status`
**Purpose:** Change customer status.
**Permission:** `customers.manageStatus`. **Body:** `status`.
**Response 200:** Customer with `customers.view`, otherwise CustomerAcknowledgement (P6-04). A status change gives the record a new `updatedAt`, so an edit form opened before it is refused (P6-03). **Errors:** 409 `INVALID_STATUS_TRANSITION`, 409 `CUSTOMER_HAS_OPEN_ACCOUNTS`, 409 `CONCURRENT_MODIFICATION` (the status changed concurrently).
**Rules:** BR-CUS-04, 05, BR-CON-01, 02.

### API-14 `GET /customers/:id/accounts`
**Purpose:** List a customer's accounts.
**Permission:** `customers.view` **and** `accounts.view`. **Query:** `page`, `pageSize`, `sort`, `order` (no search field is named, so none is accepted: D7-12); `status`; `sort`: `createdAt`.
**Response 200:** paginated Account. **Errors:** 404 `CUSTOMER_NOT_FOUND`. **Rules:** BR-RBAC-08.

### API-15 `GET /customers/:id/transactions`
**Purpose:** List a customer's transaction history.
**Permission:** `customers.view` **and** `transactions.view`. **Query:** list parameters; `type`; `from`, `to`; `sort`: `createdAt` `amountMinor`.
**Response 200:** paginated Transaction. **Rules:** BR-RBAC-08.

## 5. Accounts

### API-16 `GET /accounts`
**Purpose:** List accounts.
**Permission:** `accounts.view`. **Query:** list parameters; `search` (account number: escaped, anchored prefix, case-insensitive for ASCII; D7-08); `status`; `accountType`; `customerId`; `sort`: `createdAt` `accountNumber` `balanceMinor` (`accountNumber` is unique and has no `_id` tie-breaker, as P6-02).
**Response 200:** paginated Account. **Rules:** BR-ACC-01.

### API-17 `GET /accounts/:id`
**Purpose:** View one account.
**Permission:** `accounts.view`. **Response 200:** Account. **Rules:** BR-ACC-06.

### API-18 `POST /accounts`
**Purpose:** Open an account.
**Permission:** `accounts.create`. **Body:** `customerId`, `accountType`.
**Response 201:** Account with zero balance, or AccountAcknowledgement without `accounts.view` (D7-04; judged on the permissions read in the transaction). **Errors:** 404 `CUSTOMER_NOT_FOUND`, 409 `CUSTOMER_NOT_ACTIVE`, 500 `IDENTIFIER_GENERATION_FAILED`.
**Rules:** BR-ACC-01, 02, BR-ID-01, BR-CON-02.

### API-19 `POST /accounts/:id/freeze`
**Purpose:** Freeze an account.
**Permission:** `accounts.freeze`. **Body:** none. **Response 200:** Account, or AccountAcknowledgement without `accounts.view` (D7-04).
**Errors:** 409 `INVALID_STATUS_TRANSITION`. **Rules:** BR-ACC-03, 07, BR-CON-03.

### API-20 `POST /accounts/:id/unfreeze`
**Purpose:** Unfreeze an account.
**Permission:** `accounts.unfreeze`. **Body:** none. **Response 200:** Account, or AccountAcknowledgement without `accounts.view` (D7-04).
**Errors:** 409 `INVALID_STATUS_TRANSITION`. **Rules:** BR-ACC-03, 07.

### API-21 `POST /accounts/:id/close`
**Purpose:** Close an account.
**Permission:** `accounts.close`. **Body:** none. **Response 200:** Account, or AccountAcknowledgement without `accounts.view` (D7-04).
**Errors:** 409 `INVALID_STATUS_TRANSITION`, 409 `ACCOUNT_BALANCE_NOT_ZERO`. **Rules:** BR-ACC-04, 05, 07, BR-CON-03.

### API-22 `GET /accounts/:id/transactions`
**Purpose:** List an account's transaction history.
**Permission:** `accounts.view` **and** `transactions.view`. **Query:** as API-15, without `search` (D7-12).
**Response 200:** paginated Transaction. **Rules:** BR-RBAC-08.

## 6. Transactions

### API-23 `GET /transactions`
**Purpose:** List transactions.
**Permission:** `transactions.view`. **Query:** list parameters; `search` (transaction number); `type`; `accountId`; `performedBy`; `from`, `to`; `sort`: `createdAt` `amountMinor`.
**Response 200:** paginated Transaction. **Rules:** BR-FIN-08.

### API-24 `GET /transactions/:id`
**Purpose:** View one transaction.
**Permission:** `transactions.view`. **Response 200:** Transaction. **Rules:** BR-FIN-08.

### Financial mutation contract (API-25 to API-27)

- **Header:** `Idempotency-Key: <UUID>` (required). The key must first be registered with API-51 (ADR-014 B+); the body must match the registered payload.
- **Response 201:** Transaction. A replay returns 201 with the original Transaction and header `Idempotent-Replayed: true` (OI-24; exposed through CORS where needed).
- **Errors:** 400 `IDEMPOTENCY_KEY_REQUIRED`, 409 `IDEMPOTENCY_KEY_CONFLICT`, 409 `OPERATION_NOT_REGISTERED`, 409 `OPERATION_CANCELLED`, 404 `ACCOUNT_NOT_FOUND`, 409 `ACCOUNT_NOT_ACTIVE`, 409 `CUSTOMER_NOT_ACTIVE`, 422 `AMOUNT_EXCEEDS_LIMIT`, 503 `TRANSACTION_OUTCOME_UNKNOWN`, 500 `IDENTIFIER_GENERATION_FAILED`.
- **Validation:** `amountMinor` positive integer (schema), maximum 100,000,000 checked by the service so that excess returns `AMOUNT_EXCEEDS_LIMIT`; `description` 1–200; no `currency` or balance fields accepted.
- **Definitive rejections** (`ACCOUNT_NOT_FOUND`, `ACCOUNT_NOT_ACTIVE`, `CUSTOMER_NOT_ACTIVE`, `INSUFFICIENT_BALANCE`, `BALANCE_LIMIT_EXCEEDED`) close the operation as `rejected` and are replayed with the same status and code for that key. Every other refusal leaves it `pending`.
- **Rules:** BR-LIM-01, BR-FIN-01..04, 08, BR-IDM-01..09, BR-CON-01, 03, 04, 06.
- Balance and ownership details never appear in error messages.

### API-25 `POST /transactions/deposit`
**Purpose:** Deposit into an account.
**Permission:** `transactions.deposit`. **Body:** `destinationAccountId, amountMinor, description`.
**Additional errors:** 422 `BALANCE_LIMIT_EXCEEDED`. **Rules:** BR-FIN-05, BR-LIM-02.

### API-26 `POST /transactions/withdraw`
**Purpose:** Withdraw from an account.
**Permission:** `transactions.withdraw`. **Body:** `sourceAccountId, amountMinor, description`.
**Additional errors:** 422 `INSUFFICIENT_BALANCE`. **Rules:** BR-FIN-02, 06.

### API-27 `POST /transactions/transfer`
**Purpose:** Transfer between internal accounts.
**Permission:** `transactions.transfer`. **Body:** `sourceAccountId, destinationAccountId, amountMinor, description`.
**Additional errors:** 422 `SAME_ACCOUNT_TRANSFER`, 422 `INSUFFICIENT_BALANCE`, 422 `BALANCE_LIMIT_EXCEEDED`. **Rules:** BR-FIN-07, BR-LIM-02.

### Financial operation records (API-51 to API-55; ADR-014 B+, approved 2026-12-04)

Owner only: each endpoint addresses only the caller's own records; another employee's record answers exactly as an unknown one. No new permission. Answers carry the FinancialOperation DTO; replays of API-51 answer 201 with `Idempotent-Replayed: true`.

### API-51 `POST /transactions/operations`
**Purpose:** Register a financial operation before executing it. Moves no money.
**Permission:** the operation's permission (`transactions.deposit`, `transactions.withdraw`, or `transactions.transfer`). **Header:** `Idempotency-Key: <UUID>`. **Body:** `{operation: 'deposit', destinationAccountId, amountMinor, description}` \| `{operation: 'withdrawal', sourceAccountId, ...}` \| `{operation: 'transfer', sourceAccountId, destinationAccountId, ...}`.
**Response 201:** FinancialOperation (`pending`, or the existing record for the same key and payload, marked replayed).
**Errors:** 400 `IDEMPOTENCY_KEY_REQUIRED`, 409 `IDEMPOTENCY_KEY_CONFLICT`, 409 `OPERATION_CANCELLED`, 409 `UNRESOLVED_OPERATION_EXISTS`, 422 `AMOUNT_EXCEEDS_LIMIT`, 422 `SAME_ACCOUNT_TRANSFER`. Account state, funds, and limits are decided at execution. **Rules:** BR-IDM-01..05, 09.

### API-52 `GET /transactions/operations/pending`
**Purpose:** The caller's unresolved operation, from any session or device.
**Permission:** Auth only. **Response 200:** `{operation: FinancialOperation \| null}`. **Rules:** BR-IDM-08, 09.

### API-53 `POST /transactions/operations/:id/execute`
**Purpose:** Execute (retry) the caller's operation from its stored payload; the client asks for an explicit confirmation first (FD-04).
**Permission:** Auth only at the route; the service requires the operation's permission, the live session, and an active employee, inside the money transaction. **Body:** none.
**Response 201:** Transaction (`Idempotent-Replayed: true` when already executed).
**Errors:** 404 `OPERATION_NOT_FOUND`, 409 `OPERATION_CANCELLED`, 403 `FORBIDDEN`, the definitive rejections of API-25 to 27, and the common transactional errors. **Rules:** BR-IDM-03..09.

### API-54 `POST /transactions/operations/:id/cancel`
**Purpose:** Cancel the caller's pending operation so that it can never execute.
**Permission:** Auth only (an active owner; no money permission needed, FD-03). **Body:** none.
**Response 200:** FinancialOperation: `cancelled`, or the record unchanged if it is already `executed` or `rejected` (a cancellation never reverses money).
**Errors:** 404 `OPERATION_NOT_FOUND`. **Audit:** `transaction.cancelled` when a pending record is cancelled. **Rules:** BR-IDM-07..09.

### API-55 `POST /transactions/operations/cancel`
**Purpose:** Cancel by key an operation whose registration answer was lost; writes a cancelled record when none exists, so that a delayed registration is refused (R7).
**Permission:** Auth only. **Header:** `Idempotency-Key: <UUID>`. **Body:** none.
**Response 200:** FinancialOperation. **Errors:** 400 `IDEMPOTENCY_KEY_REQUIRED`. **Audit:** `transaction.cancelled`. **Rules:** BR-IDM-07..09.

## 7. Employees

### API-28 `GET /employees`
**Purpose:** List and search employees.
**Permission:** `employees.view`. **Query:** list parameters; `search` (number, name, email); `status`; `roleId`; `sort`: `createdAt` `lastName` `employeeNumber`.
**Response 200:** paginated Employee. **Rules:** BR-RBAC-10.

### API-29 `GET /employees/:id`
**Purpose:** View one employee.
**Permission:** `employees.view`. **Response 200:** Employee. **Rules:** BR-RBAC-10.

### API-30 `POST /employees`
**Purpose:** Create an employee and start activation.
**Permission:** `employees.create` **and** `employees.assignRole`.
**Body:** `firstName, lastName, email, phone, roleId`. No password or status.
**Response 201:** Employee (`activationPending: true`).
**Errors:** 403 `PRIVILEGE_ESCALATION_DENIED`, 404 `ROLE_NOT_FOUND`, 409 `DUPLICATE_EMAIL`, 500 `IDENTIFIER_GENERATION_FAILED`.
**Rules:** BR-EMP-01, 02, BR-RBAC-03, BR-AUTH-07, BR-ID-01.

### API-31 `PATCH /employees/:id`
**Purpose:** Edit employee information.
**Permission:** `employees.update`. **Body:** any of `firstName, lastName, phone`. `email` cannot be changed (OI-27); a body containing it is rejected with `VALIDATION_ERROR`.
**Response 200:** Employee. **Errors:** 403 `PRIVILEGE_ESCALATION_DENIED`, 400 `VALIDATION_ERROR`.
An actor may edit their own name and phone here (Q-03); self role and status changes stay forbidden.
**Rules:** BR-EMP-03, 04, 05.

### API-32 `PATCH /employees/:id/status`
**Purpose:** Activate or deactivate an employee.
**Permission:** `employees.manageStatus`. **Body:** `status` (`active` `inactive`).
**Response 200:** Employee. **Errors:** 403 `PRIVILEGE_ESCALATION_DENIED`, 403 `SELF_OPERATION_FORBIDDEN`, 409 `LAST_ADMINISTRATOR`, 409 `INVALID_STATUS_TRANSITION`.
**Rules:** BR-EMP-03, 04, 06, 09, BR-RBAC-06, BR-CON-07.

### API-33 `PATCH /employees/:id/role`
**Purpose:** Assign an employee's role.
**Permission:** `employees.assignRole`. **Body:** `roleId`.
**Response 200:** Employee. **Errors:** 403 `PRIVILEGE_ESCALATION_DENIED`, 403 `SELF_OPERATION_FORBIDDEN`, 404 `ROLE_NOT_FOUND`, 409 `LAST_ADMINISTRATOR`.
**Rules:** BR-EMP-03, 04, BR-RBAC-03, 06, BR-CON-05, 07.

## 8. Roles and permissions

### API-34 `GET /roles`
Two documented modes.
- **Default — Permission:** `roles.view`. **Query:** list parameters; `search`; `sort`: `name` `createdAt`. **Response 200:** paginated Role.
- **Assignable — `?assignable=true` — Permission:** `employees.assignRole`. No other parameters. **Response 200:** unpaginated `[{ id, name, description }]` of assignable roles only.
**Rules:** BR-RBAC-07, 10.

### API-35 `GET /roles/permissions`
Permission catalog. **Permission:** `roles.view`. **Response 200:** `Permission[]` (all 26, unpaginated). **Rules:** BR-RBAC-10.

### API-36 `GET /roles/:id`
**Purpose:** View one role.
**Permission:** `roles.view`. **Response 200:** Role. **Rules:** BR-RBAC-10.

### API-37 `POST /roles`
**Purpose:** Create a custom role.
**Permission:** `roles.create`. **Body:** `name`, `description?`, `permissionKeys` (unique, known keys, at least one; Q-05).
**Response 201:** Role. **Errors:** 403 `PRIVILEGE_ESCALATION_DENIED`, 409 `DUPLICATE_ROLE_NAME`.
**Rules:** BR-RBAC-03, 09.

### API-38 `PATCH /roles/:id`
**Purpose:** Edit a role.
**Permission:** `roles.update`. **Body:** any of `name, description, permissionKeys` (if present: unique, known keys, at least one; Q-05).
**Response 200:** Role. **Errors:** 403 `PRIVILEGE_ESCALATION_DENIED`, 409 `PROTECTED_ROLE`, 409 `DUPLICATE_ROLE_NAME`.
**Rules:** BR-RBAC-02..05, BR-CON-07.

### API-39 `DELETE /roles/:id`
**Purpose:** Delete an unassigned role.
**Permission:** `roles.delete`. **Response 200:** `{}`.
**Errors:** 403 `PRIVILEGE_ESCALATION_DENIED`, 409 `PROTECTED_ROLE`, 409 `ROLE_IN_USE`.
**Rules:** BR-RBAC-04, 05, 09, BR-CON-05.

## 9. Dashboard

### API-40 `GET /dashboard/summary`
**Purpose:** Provide dashboard summary figures.
**Permission:** `dashboard.view`; fields filtered per BR-RPT-05.
**Response 200:** `{ totalBalanceMinor?, customers?: {total, byStatus}, activeAccounts?, today?: {deposits, withdrawals, transfers} }` where each activity item is `{count, amountMinor}`.
**Errors:** 422 `AGGREGATE_OUT_OF_RANGE`. **Rules:** BR-RPT-01, 02, 03, 05, 06.

### API-41 `GET /dashboard/activity`
**Purpose:** Provide the daily activity series.
**Permission:** `dashboard.view` **and** `transactions.view`. **Query:** `days` (7, 30, 90; default 30).
**Response 200:** `[{ date, deposits, withdrawals, transfers }]`, one entry per business date.
**Errors:** 422 `AGGREGATE_OUT_OF_RANGE`. **Rules:** BR-RPT-02, 03, 05.

### API-42 `GET /dashboard/recent-transactions`
**Purpose:** List recent transactions.
**Permission:** `dashboard.view` **and** `transactions.view`. **Query:** `limit` (1–20, default 10).
**Response 200:** `Transaction[]`. **Rules:** BR-RPT-05.

## 10. Reports

All: **Permission:** `reports.view` (OI-06). **Query:** `from`, `to` (required, ≤366 days). **Errors:** 422 `AGGREGATE_OUT_OF_RANGE`. **Rules:** BR-RPT-01..04, 06.

### API-43 `GET /reports/financial`
**Purpose:** Financial report.
**Response 200:** `{ period, deposits, withdrawals, netExternalFlowMinor, transfers, daily [], currentTotalBalanceMinor, asOf }`.

### API-44 `GET /reports/customers`
**Purpose:** Customer statistics.
**Response 200:** `{ period, currentByStatus, newCustomers: {total, daily []}, asOf }`.

### API-45 `GET /reports/accounts`
**Purpose:** Account statistics.
**Response 200:** `{ period, currentByTypeAndStatus, currentBalanceByTypeMinor, opened, closed, asOf }`.

### API-46 `GET /reports/employees`
**Purpose:** Employee activity report.
**Response 200:** paginated `{ employee: EmployeeRef, deposits, withdrawals, transfers }` for employees with at least one transaction in the period. **Query:** `page`, `pageSize`, `sort` (`lastName` default, `employeeNumber`), `order` (default `asc`), tie-breaker `_id` (OI-24).

## 11. Audit logs

### API-47 `GET /audit-logs`
**Purpose:** Browse audit records.
**Permission:** `auditLogs.view`. **Query:** list parameters; `entityType`; `entityId` (requires `entityType`); `action`; `employeeId`; `from`, `to`; `sort`: `createdAt`.
**Response 200:** paginated AuditLog. Read-only; no other audit endpoint exists. **Rules:** BR-AUD-03, 05.

## 12. Settings

### API-48 `GET /settings`
**Purpose:** Read the settings needed for display.
**Auth:** Bearer. **Permission:** none (any active employee). **Response 200:** Settings. **Rules:** BR-SET-02.

### API-49 `PATCH /settings`
**Purpose:** Change the bank name.
**Permission:** `settings.manage`. **Body:** `bankName` only; `currency` or `timezone` → 400.
**Response 200:** Settings. **Rules:** BR-SET-01.

## 13. Health

### API-50 `GET /health`
Unversioned, outside `/api/v1`. **Auth:** Public. **Response 200:** `{ "success": true, "data": { "status": "ok" } }`.
Liveness only; no versions, hosts, or dependency details (OI-19, **APPROVED**). A database readiness check is deferred and not approved. Sent with `Cache-Control: no-store`. **Errors:** 429, 500, 503 (only 500 can occur until rate limiting and a readiness check exist).

## 14. Endpoint-to-permission matrix

"Auth only" = valid session, no permission key.

| ID | Method | Path | Requirement | A | M | T | C | U |
|---|---|---|---|:-:|:-:|:-:|:-:|:-:|
| API-01 | POST | /auth/login | Public | – | – | – | – | – |
| API-02 | POST | /auth/logout | Cookie | – | – | – | – | – |
| API-03 | POST | /auth/refresh | Cookie | – | – | – | – | – |
| API-04 | GET | /auth/me | Auth only | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-05 | PATCH | /auth/me | Auth only | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-06 | POST | /auth/forgot-password | Public | – | – | – | – | – |
| API-07 | POST | /auth/reset-password | Public + token | – | – | – | – | – |
| API-08 | POST | /auth/change-password | Auth only | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-09 | GET | /customers | customers.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-10 | GET | /customers/:id | customers.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-11 | POST | /customers | customers.create | ✓ | ✓ | | ✓ | |
| API-12 | PATCH | /customers/:id | customers.update | ✓ | ✓ | | ✓ | |
| API-13 | PATCH | /customers/:id/status | customers.manageStatus | ✓ | ✓ | | ✓ | |
| API-14 | GET | /customers/:id/accounts | customers.view + accounts.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-15 | GET | /customers/:id/transactions | customers.view + transactions.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-16 | GET | /accounts | accounts.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-17 | GET | /accounts/:id | accounts.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-18 | POST | /accounts | accounts.create | ✓ | ✓ | | ✓ | |
| API-19 | POST | /accounts/:id/freeze | accounts.freeze | ✓ | ✓ | | ✓ | |
| API-20 | POST | /accounts/:id/unfreeze | accounts.unfreeze | ✓ | ✓ | | ✓ | |
| API-21 | POST | /accounts/:id/close | accounts.close | ✓ | ✓ | | ✓ | |
| API-22 | GET | /accounts/:id/transactions | accounts.view + transactions.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-23 | GET | /transactions | transactions.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-24 | GET | /transactions/:id | transactions.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-25 | POST | /transactions/deposit | transactions.deposit | ✓ | ✓ | ✓ | | |
| API-26 | POST | /transactions/withdraw | transactions.withdraw | ✓ | ✓ | ✓ | | |
| API-27 | POST | /transactions/transfer | transactions.transfer | ✓ | ✓ | ✓ | | |
| API-28 | GET | /employees | employees.view | ✓ | ✓ | | | |
| API-29 | GET | /employees/:id | employees.view | ✓ | ✓ | | | |
| API-30 | POST | /employees | employees.create + employees.assignRole | ✓ | | | | |
| API-31 | PATCH | /employees/:id | employees.update | ✓ | ✓ | | | |
| API-32 | PATCH | /employees/:id/status | employees.manageStatus | ✓ | ✓ | | | |
| API-33 | PATCH | /employees/:id/role | employees.assignRole | ✓ | | | | |
| API-34 | GET | /roles | roles.view (assignable mode: employees.assignRole) | ✓ | | | | |
| API-35 | GET | /roles/permissions | roles.view | ✓ | | | | |
| API-36 | GET | /roles/:id | roles.view | ✓ | | | | |
| API-37 | POST | /roles | roles.create | ✓ | | | | |
| API-38 | PATCH | /roles/:id | roles.update | ✓ | | | | |
| API-39 | DELETE | /roles/:id | roles.delete | ✓ | | | | |
| API-40 | GET | /dashboard/summary | dashboard.view (fields filtered) | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-41 | GET | /dashboard/activity | dashboard.view + transactions.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-42 | GET | /dashboard/recent-transactions | dashboard.view + transactions.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-43 | GET | /reports/financial | reports.view | ✓ | ✓ | | | ✓ |
| API-44 | GET | /reports/customers | reports.view | ✓ | ✓ | | | ✓ |
| API-45 | GET | /reports/accounts | reports.view | ✓ | ✓ | | | ✓ |
| API-46 | GET | /reports/employees | reports.view | ✓ | ✓ | | | ✓ |
| API-47 | GET | /audit-logs | auditLogs.view | ✓ | ✓ | | | ✓ |
| API-48 | GET | /settings | Auth only | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-49 | PATCH | /settings | settings.manage | ✓ | | | | |
| API-50 | GET | /health | Public | – | – | – | – | – |
| API-51 | POST | /transactions/operations | the operation's permission (deposit, withdraw, or transfer) | ✓ | ✓ | ✓ | | |
| API-52 | GET | /transactions/operations/pending | Auth only (own record) | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-53 | POST | /transactions/operations/:id/execute | Auth only at the route; the operation's permission in the service (own record) | ✓ | ✓ | ✓ | | |
| API-54 | POST | /transactions/operations/:id/cancel | Auth only (own record) | ✓ | ✓ | ✓ | ✓ | ✓ |
| API-55 | POST | /transactions/operations/cancel | Auth only (own key) | ✓ | ✓ | ✓ | ✓ | ✓ |

Role columns show default-role access before target-level authority rules (BR-EMP-03) are applied.
