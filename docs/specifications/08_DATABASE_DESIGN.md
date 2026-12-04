# 08 — Database Design

Status: **APPROVED** and implemented in Stage 02 as models, validators, indexes, and coordination primitives; used by the business services of Stages 04 to 08. The tenth collection `financialOperations` (§4.10) was added on 2026-12-04 (ADR-014 B+, FD-01). As-built detail is in [docs/database](../database/README.md). Rules are in [09](09_BUSINESS_RULES.md).

## 1. Conventions

- Collections: `customers`, `accounts`, `transactions`, `employees`, `roles`, `permissions`, `sessions`, `auditLogs`, `settings`. No tenth collection without approval.
- `_id` is an ObjectId unless stated. Timestamps are UTC `Date`.
- Money is an integer number of agorot (`...Minor`), validated as a safe integer.
- Strings are trimmed; emails are stored lowercase. Schemas reject unknown fields (`strict: "throw"`).
- References are validated by services; MongoDB does not enforce them.
- R = required. Dashboard and report data are computed from these collections.

## 2. Entity relationships

```mermaid
erDiagram
  customers ||--o{ accounts : owns
  accounts ||--o{ transactions : "source of"
  accounts ||--o{ transactions : "destination of"
  employees ||--o{ transactions : performs
  employees ||--o{ customers : creates
  employees ||--o{ accounts : opens
  roles ||--o{ employees : assigned
  roles }o--o{ permissions : grants
  employees ||--o{ sessions : has
  employees |o--o{ auditLogs : acts
  employees |o--o{ settings : updates
```

## 3. Identifiers (BR-ID-01)

`customerNumber`, `accountNumber`, `employeeNumber`, `transactionNumber` have the form `CUS-`, `ACC-`, `EMP-`, `TRX-` followed by 8 characters from Crockford Base32 (`0123456789ABCDEFGHJKMNPQRSTVWXYZ`), generated with a cryptographically secure random source (OI-12). Pattern: `^(CUS|ACC|EMP|TRX)-[0-9A-HJKMNP-TV-Z]{8}$`.

On a duplicate-key error **for that identifier index**, generate a new value; at most 5 identifier attempts in total, then fail with `IDENTIFIER_GENERATION_FAILED`. Inside a transaction a duplicate key aborts the transaction, so the whole unit of work is retried. Identifiers are immutable, not sequential, and never an authorization mechanism.

## 4. Collections

### 4.0 Collection summary

A field without a stated default has none. "None" under concurrency means no cross-document coordination is needed.

| Collection | Purpose | Lifecycle | Sensitive data | Concurrency |
|---|---|---|---|---|
| customers | Bank customers | Status per BR-CUS-04; never deleted | National ID, contact data, birth date, address | Coordination field (§7) |
| accounts | Customer accounts and balances | Active, frozen, closed; never deleted | Balances (financial) | Conditional updates (§7) |
| transactions | Immutable ledger | Insert only | Amounts, descriptions, idempotency metadata | Unique idempotency index |
| employees | Staff identity and credentials | Derived states (§4.4); never deleted | Email, phone, password hash, token hash | Version-conditional writes (§7) |
| roles | Permission sets | Editable and deletable per rules; protected role fixed | Authority configuration | Administration guard (§7) |
| permissions | Application permission catalog | Seeded; read-only | None | None; seed upserts by unique key |
| sessions | Sign-in sessions | Created, rotated, revoked, expired by TTL | Token hashes | Conditional rotation and revocation |
| auditLogs | Activity record | Append only | Redacted changes, actor references | None |
| settings | One system record | Seeded once; only bank name changes | None | Single-document atomic update; last write wins |
| financialOperations | Registered financial operations and their resolution (ADR-014 B+, added 2026-12-04) | `pending` → exactly one of `executed`, `rejected`, `cancelled`; terminal for ever; never deleted or expired | Amounts, descriptions, idempotency metadata | Unique `{performedBy, idempotencyKey}`; partial unique `{performedBy}` where `pending`; transitions filtered on `status: 'pending'` (§7) |

### 4.1 customers

Purpose: bank customers (never sign in).

| Field | Type | R | Default | Rules |
|---|---|:-:|---|---|
| customerNumber | string | ✓ | generated | unique, immutable |
| firstName, lastName | string | ✓ | | 1–50 characters |
| nationalId | string | ✓ | | exactly 9 digits, unique, synthetic; no checksum validation. Sensitive |
| email | string | ✓ | | valid email, ≤254. Sensitive. Not unique |
| phone | string | ✓ | | `^\+?[0-9]{7,15}$`. Sensitive |
| dateOfBirth | string `YYYY-MM-DD` | ✓ | | real calendar date, in the past, not more than 120 years ago. Sensitive |
| address | string | ✓ | | 1–200 characters. Sensitive |
| status | `active` `suspended` `inactive` | ✓ | `active` | BR-CUS-04 |
| activityVersion | int | ✓ | 0 | coordination field (§7) |
| createdBy | ObjectId → employees | ✓ | | immutable |
| createdAt, updatedAt | Date | ✓ | auto | |

Field validation is approved (OI-10). The database checks the date-of-birth format; the application checks that it is a real past date within 120 years.
Indexes: unique `customerNumber`; unique `nationalId`; `{status, createdAt, _id}`; `{lastName, firstName, _id}`; `{firstName, _id}`; `email`; `phone`; `{createdAt, _id}`. The `lastName` sort order is last name, first name, `_id`.
Lifecycle: never deleted.

### 4.2 accounts

| Field | Type | R | Default | Rules |
|---|---|:-:|---|---|
| accountNumber | string | ✓ | generated | unique, immutable |
| customerId | ObjectId → customers | ✓ | | immutable |
| accountType | `current` `savings` | ✓ | | immutable |
| balanceMinor | long | ✓ | 0 | 0 ≤ value ≤ 1,000,000,000; changed only by financial operations |
| currency | `ILS` | ✓ | `ILS` | immutable |
| status | `active` `frozen` `closed` | ✓ | `active` | BR-ACC |
| version | int | ✓ | 0 | incremented on every change |
| openedBy | ObjectId → employees | ✓ | | immutable |
| createdAt, updatedAt | Date | ✓ | auto | |
| closedAt | Date \| null | | null | set exactly when closed |

Indexes: unique `accountNumber`; `{customerId, status}`; `{status, accountType, createdAt, _id}`; `{createdAt, _id}`; `{balanceMinor, _id}`; `{closedAt}`.
Concurrency: balance changes use conditional atomic updates inside transactions; schema validators do not run for `$inc`, so bounds are enforced in update filters and additionally by a collection-level validator.

### 4.3 transactions

Immutable ledger of **successful** operations. No update or delete path exists in the application.

| Field | Type | R | Rules |
|---|---|:-:|---|
| transactionNumber | string | ✓ | unique |
| type | `deposit` `withdrawal` `transfer` | ✓ | |
| sourceAccountId | ObjectId → accounts | withdrawal, transfer | null for deposit |
| destinationAccountId | ObjectId → accounts | deposit, transfer | null for withdrawal; differs from source |
| amountMinor | long | ✓ | 1 ≤ value ≤ 100,000,000 |
| currency | `ILS` | ✓ | |
| balanceSnapshots | array of `{accountId, beforeMinor, afterMinor}` | ✓ | one entry per affected account |
| performedBy | ObjectId → employees | ✓ | |
| idempotencyKey | string (UUID) | ✓ | scoped to `performedBy` |
| requestFingerprint | string | ✓ | SHA-256 hex (BR-IDM-02). Internal |
| description | string | ✓ | 1–200 characters (required; OI-24) |
| createdAt | Date | ✓ | immutable; no `updatedAt` |

Indexes: unique `transactionNumber`; **unique `{performedBy, idempotencyKey}`**; `{sourceAccountId, createdAt, _id}`; `{destinationAccountId, createdAt, _id}`; `{type, createdAt, _id}`; `{performedBy, createdAt, _id}`; `{createdAt, _id}`; `{amountMinor, _id}`.
Sensitive: `idempotencyKey` and `requestFingerprint` are never returned by the API.
Customer history is resolved through the customer's account IDs; account ownership never changes.

### 4.4 employees

| Field | Type | R | Default | Rules |
|---|---|:-:|---|---|
| employeeNumber | string | ✓ | generated | unique |
| firstName, lastName | string | ✓ | | 1–50 |
| email | string | ✓ | | unique, lowercase. Sensitive; recovery identity |
| passwordHash | string \| null | | null | bcrypt; null until activation. **Never returned or logged** |
| phone | string | ✓ | | as customers.phone |
| roleId | ObjectId → roles | ✓ | | exactly one |
| status | `active` `inactive` | ✓ | `active` | |
| activatedAt | Date \| null | | null | null means awaiting activation |
| passwordChangedAt | Date \| null | | null | |
| credentialToken | subdocument \| absent | | absent | at most one live token |
| credentialToken.tokenHash | string | ✓* | | SHA-256 of the random token. Secret |
| credentialToken.purpose | `activation` `password_reset` | ✓* | | |
| credentialToken.expiresAt | Date | ✓* | | activation 24h (OI-02); reset 15 minutes |
| credentialToken.issuedAt | Date | ✓* | | |
| credentialToken.issuedBy | ObjectId \| null | | null | null for self-requested |
| lastLoginAt | Date \| null | | null | |
| version | int | ✓ | 0 | incremented on identity, role, status, credential changes |
| createdAt, updatedAt | Date | ✓ | auto | |

\* required when `credentialToken` is present.
Indexes: unique `employeeNumber`; unique `email`; **partial unique `credentialToken.tokenHash`**; `{roleId, status}`; `{status, createdAt, _id}`; `{lastName, firstName, _id}`; `{createdAt, _id}`.
Lifecycle (derived state, no new status value):

| Condition | Meaning | Can sign in |
|---|---|:-:|
| `active`, `activatedAt` null | Awaiting activation | No |
| `active`, `activatedAt` set | Active | Yes |
| `inactive` | Deactivated (activated or not) | No |

Tokens are consumed by a conditional atomic update matching hash, purpose, expiry, and `active` status, which sets the password, sets `activatedAt` for an activation token, removes `credentialToken`, and increments `version` in the same transaction as session revocation and audit. A TTL index is not used, as it would delete the employee.

### 4.5 roles

| Field | Type | R | Default | Rules |
|---|---|:-:|---|---|
| name | string | ✓ | | 2–60; unique case-insensitively |
| description | string | ✓ | `""` | ≤250 |
| permissionIds | ObjectId[] → permissions | ✓ | [] | no duplicates |
| isSystemRole | boolean | ✓ | false | true only for the protected role; not settable through the API |
| systemKey | string \| absent | | | `SYSTEM_ADMINISTRATOR`; immutable; the only identifier used for protection decisions |
| version | int | ✓ | 0 | written by role changes and assignments |
| guardVersion | int | | 0 | on the protected role only: administration guard (§7) |
| createdAt, updatedAt | Date | ✓ | auto | |

Indexes: unique `name` with case-insensitive collation; unique partial `systemKey`.
Lifecycle: the protected role cannot be modified or deleted through the API (OI-04). Others may be edited under BR-RBAC rules and deleted only when unassigned. Re-seeding never overwrites edits to non-protected roles and always restores the full catalog on the protected role.

### 4.6 permissions

| Field | Type | R | Rules |
|---|---|:-:|---|
| key | string | ✓ | unique; one of the 26 keys in [03 §5.1](03_REQUIREMENTS_AND_SCOPE.md#51-permission-catalog-26-keys-application-defined) |
| name | string | ✓ | display name |
| module | string | ✓ | grouping |
| description | string | ✓ | |

Indexes: unique `key`; `{module}`. Application-defined and seeded; no API creates, edits, or deletes permissions.

### 4.7 sessions

One document per sign-in (the token family). The document `_id` is the session ID.

| Field | Type | R | Rules |
|---|---|:-:|---|
| employeeId | ObjectId | ✓ | |
| refreshTokenHash | string | ✓ | hash of the current token. Secret. Raw tokens never stored |
| previousTokenHash | string \| null | | immediately preceding token |
| rotatedAt | Date \| null | | |
| rotationCount | int | ✓ | default 0 |
| rememberMe | boolean | ✓ | |
| expiresAt | Date | ✓ | absolute: creation + 24h, or + 7d; never extended |
| revokedAt | Date \| null | | |
| revokedReason | `logout` `password_change` `password_reset` `employee_deactivated` `email_change` (reserved, OI-27) `reuse_detected` `replaced_at_sign_in` \| null | | |
| createdAt, updatedAt | Date | ✓ | |

Indexes: `{employeeId, revokedAt}`; **TTL on `expiresAt`**. Revoked sessions remain until `expiresAt` so replay stays detectable; every use checks `expiresAt` and `revokedAt` independently of TTL deletion.

### 4.8 auditLogs

| Field | Type | R | Rules |
|---|---|:-:|---|
| employeeId | ObjectId \| null | | null when no authenticated employee (for example failed sign-in) |
| action | string | ✓ | from the catalog in BR-AUD-02 |
| entityType | `Customer` `Account` `Transaction` `FinancialOperation` `Employee` `Role` `Session` `settings` | ✓ | `settings` is lowercase; `FinancialOperation` added 2026-12-04 (FD-01) |
| entityId | ObjectId \| null | | null when unknown, and always null for `settings`, whose identifier is the string `system` |
| changes | object \| null | | allowlisted, redacted (BR-AUD-03) |
| requestId | string | ✓ | correlation (OI-21) |
| createdAt | Date | ✓ | immutable |

Indexes: `{entityType, entityId, createdAt, _id}`; `{entityType, createdAt, _id}`; `{employeeId, createdAt, _id}`; `{action, createdAt, _id}`; `{createdAt, _id}`. Append-only. Retention: kept indefinitely in this version (OI-25).

### 4.9 settings

| Field | Type | R | Default | Rules |
|---|---|:-:|---|---|
| _id | string | ✓ | `system` | fixed value guarantees one record |
| bankName | string | ✓ | seeded | 2–100; editable |
| currency | `ILS` | ✓ | `ILS` | read-only |
| timezone | `Asia/Jerusalem` | ✓ | `Asia/Jerusalem` | read-only |
| updatedBy | ObjectId \| null | | null | null for seed |
| updatedAt | Date | ✓ | auto | |

### 4.10 financialOperations

Added on 2026-12-04 by the owner's approval of [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md) B+ (FD-01, FD-02).

| Field | Type | R | Rules |
|---|---|:-:|---|
| performedBy | ObjectId | ✓ | the owner; every endpoint filters on it |
| idempotencyKey | string | ✓ | lowercase UUID; never returned (`select: false`) |
| requestFingerprint | string \| null | ✓ | SHA-256 hex of BR-IDM-02; null only for a tombstone; never returned |
| operation | `deposit` `withdrawal` `transfer` \| null | ✓ | null only for a tombstone |
| sourceAccountId | ObjectId \| null | ✓ | withdrawal and transfer only |
| destinationAccountId | ObjectId \| null | ✓ | deposit and transfer only; differs from the source |
| amountMinor | int64 \| null | ✓ | 1 to 100,000,000; null only for a tombstone |
| currency | `ILS` \| null | ✓ | null only for a tombstone |
| description | string \| null | ✓ | normalized, 1–200; null only for a tombstone |
| status | `pending` `executed` `rejected` `cancelled` | ✓ | |
| transactionId | ObjectId \| null | ✓ | set exactly when `executed` |
| rejectionCode | one of `ACCOUNT_NOT_FOUND` `ACCOUNT_NOT_ACTIVE` `CUSTOMER_NOT_ACTIVE` `INSUFFICIENT_BALANCE` `BALANCE_LIMIT_EXCEEDED` \| null | ✓ | set exactly when `rejected` |
| createdAt | Date | ✓ | immutable |
| resolvedAt | Date \| null | ✓ | set exactly when not `pending` |

A **tombstone** is a `cancelled` record without payload, written when an employee cancels a key that has no record (API-55), so that a delayed registration is refused.

Indexes: `performedBy_idempotencyKey_unique` `{performedBy, idempotencyKey}` unique; `performedBy_pending_unique` `{performedBy}` unique with `partialFilterExpression {status: 'pending'}` (at most one pending operation per employee, BR-IDM-09). The validator is closed (no unknown field) and ties the state fields together. Records are never deleted or expired; the runtime role has `find`, `insert`, `update` only; the model refuses updates that are not filtered on `status: 'pending'`, deletions, and re-saves.

## 5. Relationships and referential integrity

No cascading deletes. Customers, accounts, transactions, employees, and audit entries are never deleted. Sessions expire. Roles are deletable only when unassigned.

## 6. Additions to the master field lists

Required by approved resolutions; approved (OI-21):

| Collection | Added fields | Driver |
|---|---|---|
| customers | activityVersion | G5 |
| accounts | version | G5 |
| employees | activatedAt, passwordChangedAt, credentialToken, version; passwordHash nullable; index `{createdAt, _id}` | G3, G4, G5 |
| roles | systemKey, version, guardVersion | G5, G16 |
| sessions | previousTokenHash, rotatedAt, rotationCount, rememberMe, revokedReason, timestamps | G7 |
| auditLogs | requestId; employeeId nullable | G12, audit rules |

## 7. Concurrency coordination

Under snapshot isolation, **reading** a document does not conflict with another transaction that changes it. Operations that must exclude each other therefore **write a common document**. A version field matters only because every competing operation writes it.

| Operation (in one transaction) | Writes |
|---|---|
| Deposit, withdrawal, transfer | the actor's **session** (live check, as Stages 05–07); each involved **customer** in ascending ID order (`activityVersion`+1, filter `status: active`, `updatedAt` unchanged); each involved **account** in ascending ID order (conditional balance update, `version`+1); insert transaction; audit; the **operation record** `pending` → `executed` (filter `status: 'pending'`). All decisions are taken from reads **before** the first write; a conditional write that then matches nothing aborts the whole transaction (review H1) |
| Definitive rejection of a registered operation | the actor's session; the **operation record** `pending` → `rejected` with the code (filter `status: 'pending'`); nothing else |
| Registration (API-51) | the actor's session; insert the **operation record** (`pending`; unique key and partial unique pending index) |
| Cancellation (API-54, 55) | the owner's session; the **operation record** `pending` → `cancelled` (filter `status: 'pending'`), or insert a tombstone; audit |
| Customer status change | customer (conditional on expected current status, `activityVersion`+1, new `updatedAt`); then, for deactivation, verify no non-closed account; audit |
| Customer edit (API-12) | customer (conditional on the `updatedAt` the client names, which is in the update filter; changed fields and a new, strictly later `updatedAt`; `activityVersion` unchanged); audit. Owner decision P6-03: `updatedAt` is the customer's edit version; `activityVersion` stays an internal coordination field that is never returned |
| Account opening | customer (`activityVersion`+1, filter `status: active`, `updatedAt` unchanged); insert account; audit |
| Freeze, unfreeze, close | account (conditional on status, and zero balance for close; `version`+1); audit |
| Any administrative employee or role mutation | **first** the protected role's `guardVersion`+1 (administration guard); then re-read actor, target, and roles; then writes |
| Role assignment, employee creation | guard; target **role** `version`+1 (must exist); employee |
| Role deletion | guard; verify no assigned employee; delete role document |
| Sign-in | employee (conditional on `active`, activated, and the `version` read before password verification; sets `lastLoginAt`); revoke the session named by a presented cookie; insert session; audit |
| Token issuance | employee (conditional on ID, the email to be mailed, `active`, and read `version`; sets token, `version`+1); audit; send only after commit and only to the matched email |
| Password change | employee (conditional on `active` and the `version` read before verification; new hash, remove `credentialToken`, `version`+1); revoke sessions; audit |
| Token consumption | employee (conditional on token hash, purpose, expiry, status; `version`+1); revoke sessions; audit |

| Race | Conflict point | Outcome |
|---|---|---|
| Transaction vs customer suspension | customer | One commits; the other retries and revalidates |
| Account opening vs deactivation | customer | No account is created for an inactive customer |
| Withdrawal vs freeze or closure | account | Frozen or closed accounts never receive balance changes; closure only at zero |
| Concurrent withdrawals or transfers | account | Funds are checked in the update filter; no negative balance |
| Concurrent duplicates | unique `{performedBy, idempotencyKey}` and account writes | Exactly one execution |
| Execution vs cancellation of one operation | operation record (both filter on `pending`) | Exactly one terminal state; a cancellation never reverses an execution |
| Two registrations of one employee | partial unique pending index | At most one pending operation (BR-IDM-09) |
| Sign-in vs password change, reset, or deactivation | employee | No session survives a revocation that it raced |
| Token issuance vs deactivation | employee | No token is written or mailed for a superseded identity |
| Role deletion vs assignment | guard and role | No employee references a deleted role |
| Last-administrator changes | guard | At least one active, activated administrator remains |

Operations that revoke **all** of an employee's sessions, or change credentials, status, or role, increment the employee `version`. Single-session revocation (logout, reuse detection, replacement at sign-in) writes only that session and its audit entry, even if the presented cookie belongs to another employee.

The administration guard serializes administrative mutations; their low volume makes this acceptable and also covers changes to the acting employee's own authority during the operation.

Transient conflicts (`TransientTransactionError`) rerun the whole unit of work, at most 5 body attempts in total with 5–100 ms jittered backoff, then `CONCURRENT_MODIFICATION`. Every attempt re-reads and revalidates. `UnknownTransactionCommitResult` retries only the commit, at most 3 commit calls; the body is never run again; if still unknown the API reports `TRANSACTION_OUTCOME_UNKNOWN`. Use majority write concern and snapshot read concern for these transactions.

Account updates within a transfer are applied in ascending account ID order (consistency of behavior; MongoDB aborts conflicting writers rather than deadlocking).

## 8. Seeds

Seeds are repeatable and arrive with the stage that can build them correctly.

| Stage | Seed content |
|---|---|
| 02 | Permissions (upsert by key) and settings (insert if missing). In one transaction, first check whether the roles collection is empty: if so, insert all five default roles; otherwise ensure only the protected role (OI-22) |
| 04 | Development administrator, only when `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` are provided and satisfy the password policy (OI-18) |
| 08 | Synthetic customers, accounts, and balances produced through ledger operations so reconciliation holds. Run on `bankmanager_test` in tests; on the development database only on the owner's separate instruction, additively (FD-06) |

Seeding runs only when `NODE_ENV` is explicitly `development` or `test`; an unset or other value is refused. No real personal or financial data.

## 9. Implementation verification

| # | Item | Stage 02 result |
|---|---|---|
| 1 | Stored BSON numeric types | Money is stored as int64 and read as `bigint`; counters as int32. Aggregate result types are verified with the reports (Stage 09) |
| 2 | Validators for balance and amount bounds | Implemented |
| 3 | Index usage for search and history queries (`explain`) | DEFERRED to the stages that write the queries; customers: Stage 06 recorded `explain` evidence (examined keys and documents, plans). Owner decision P6-01 (2026-12-03): the linear cost of name and national-ID search is **accepted** at the current educational scale, with no index or schema change; search optimization is a deferred scalability improvement. P6-02: `sort=customerNumber` is served by the unique index without the `_id` tie-breaker (no new index) |
| 4 | Search strategy (anchored, escaped prefix search proposed; no unescaped user regex) | **APPROVED for customers** (Stage 06, 2026-12-03, owner decision S6-04): escaped, case-insensitive prefix match on customer number, first name, last name, email, and phone; the national ID only when the whole term is exactly 9 digits, and then an exact match (OI-10). Other collections: DEFERRED to their stages |
| 5 | Conflict behaviour and retry bounds | Tested on MongoDB 8.0.38 |
| 6 | Case-insensitive unique role names | Implemented and tested |

Test results are recorded in the [Stage 02 test matrix](../reports/STAGE_02_TEST_MATRIX.md).
