# 03 — Collection Schemas

Generated from the implemented definitions (`server/src/modules/*/*.model.ts`) and then reviewed. "Required" is what the **database validator** requires. Every collection rejects unknown fields. Fixed values on immutable fields (currency, time zone, the system-role mark, and the null references of ledger and audit records) are assigned by the model when a document is created, not by a schema default. Meaning and lifecycle are specified in [08](../specifications/08_DATABASE_DESIGN.md).

## customers

Model `Customer`.

| Field | BSON type | Required | Default | Database rules | Application behavior |
|---|---|:-:|---|---|---|
| `_id` | objectId | yes |  |  |  |
| `customerNumber` | string | yes |  | pattern `^CUS-[0-9A-HJKMNP-TV-Z]{8}(?![\s\S])` | immutable |
| `firstName` | string | yes |  | length 1–50; pattern `^(\S([\s\S]*\S)?)?(?![\s\S])` | trimmed |
| `lastName` | string | yes |  | length 1–50; pattern `^(\S([\s\S]*\S)?)?(?![\s\S])` | trimmed |
| `nationalId` | string | yes |  | pattern `^\d{9}(?![\s\S])` |  |
| `email` | string | yes |  | length 0–254; pattern `^[a-z0-9_'+.-]*[a-z0-9_+-]@([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}(?![\s\S])` | lowercased, trimmed |
| `phone` | string | yes |  | pattern `^\+?[0-9]{7,15}(?![\s\S])` | trimmed |
| `dateOfBirth` | string | yes |  | pattern `^\d{4}-(0[1-9]\|1[0-2])-(0[1-9]\|[12]\d\|3[01])(?![\s\S])` |  |
| `address` | string | yes |  | length 1–200; pattern `^(\S([^\r\n]*\S)?)?(?![\s\S])` | trimmed |
| `status` | string | yes | `"active"` | one of `active`, `suspended`, `inactive` |  |
| `activityVersion` | int | yes | `0` | min 0 |  |
| `createdBy` | objectId | yes |  |  | immutable |
| `createdAt` | date | yes | automatic |  | immutable |
| `updatedAt` | date | yes | automatic |  |  |

## accounts

Model `Account`.

| Field | BSON type | Required | Default | Database rules | Application behavior |
|---|---|:-:|---|---|---|
| `_id` | objectId | yes |  |  |  |
| `accountNumber` | string | yes |  | pattern `^ACC-[0-9A-HJKMNP-TV-Z]{8}(?![\s\S])` | immutable |
| `customerId` | objectId | yes |  |  | immutable |
| `accountType` | string | yes |  | one of `current`, `savings` | immutable |
| `balanceMinor` | long | yes | `0` | min 0; max 1,000,000,000 |  |
| `currency` | string | yes |  | one of `ILS` | immutable |
| `status` | string | yes | `"active"` | one of `active`, `frozen`, `closed` |  |
| `version` | int | yes | `0` | min 0 |  |
| `openedBy` | objectId | yes |  |  | immutable |
| `closedAt` | date \| null | yes | `null` |  |  |
| `createdAt` | date | yes | automatic |  | immutable |
| `updatedAt` | date | yes | automatic |  |  |

## transactions

Model `Transaction`.

| Field | BSON type | Required | Default | Database rules | Application behavior |
|---|---|:-:|---|---|---|
| `_id` | objectId | yes |  |  |  |
| `transactionNumber` | string | yes |  | pattern `^TRX-[0-9A-HJKMNP-TV-Z]{8}(?![\s\S])` | immutable |
| `type` | string | yes |  | one of `deposit`, `withdrawal`, `transfer` | immutable |
| `sourceAccountId` | objectId \| null | yes |  |  | immutable |
| `destinationAccountId` | objectId \| null | yes |  |  | immutable |
| `amountMinor` | long | yes |  | min 1; max 100,000,000 | immutable |
| `currency` | string | yes |  | one of `ILS` | immutable |
| `balanceSnapshots` | array | yes |  | min items 1; max items 2 | immutable |
| `balanceSnapshots.accountId` | objectId | yes |  |  |  |
| `balanceSnapshots.beforeMinor` | long | yes |  | min 0; max 1,000,000,000 |  |
| `balanceSnapshots.afterMinor` | long | yes |  | min 0; max 1,000,000,000 |  |
| `performedBy` | objectId | yes |  |  | immutable |
| `idempotencyKey` | string | yes |  | pattern `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?![\s\S])` | immutable, not selected by default, lowercased |
| `requestFingerprint` | string | yes |  | pattern `^[0-9a-f]{64}(?![\s\S])` | immutable, not selected by default |
| `description` | string | yes |  | length 1–200; pattern `^(\S([\s\S]*\S)?)?(?![\s\S])` | immutable, trimmed |
| `createdAt` | date | yes | automatic |  | immutable |

## employees

Model `Employee`.

| Field | BSON type | Required | Default | Database rules | Application behavior |
|---|---|:-:|---|---|---|
| `_id` | objectId | yes |  |  |  |
| `employeeNumber` | string | yes |  | pattern `^EMP-[0-9A-HJKMNP-TV-Z]{8}(?![\s\S])` | immutable |
| `firstName` | string | yes |  | length 1–50; pattern `^(\S([\s\S]*\S)?)?(?![\s\S])` | trimmed |
| `lastName` | string | yes |  | length 1–50; pattern `^(\S([\s\S]*\S)?)?(?![\s\S])` | trimmed |
| `email` | string | yes |  | length 0–254; pattern `^[a-z0-9_'+.-]*[a-z0-9_+-]@([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}(?![\s\S])` | immutable, lowercased, trimmed |
| `passwordHash` | string \| null | yes | `null` | pattern `^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}(?![\s\S])` | not selected by default |
| `phone` | string | yes |  | pattern `^\+?[0-9]{7,15}(?![\s\S])` | trimmed |
| `roleId` | objectId | yes |  |  |  |
| `status` | string | yes | `"active"` | one of `active`, `inactive` |  |
| `activatedAt` | date \| null | yes | `null` |  |  |
| `passwordChangedAt` | date \| null | yes | `null` |  |  |
| `credentialToken` | object | no |  |  | not selected by default |
| `credentialToken.tokenHash` | string | yes |  | pattern `^[0-9a-f]{64}(?![\s\S])` |  |
| `credentialToken.purpose` | string | yes |  | one of `activation`, `password_reset` |  |
| `credentialToken.expiresAt` | date | yes |  |  |  |
| `credentialToken.issuedAt` | date | yes |  |  |  |
| `credentialToken.issuedBy` | objectId \| null | yes | `null` |  |  |
| `lastLoginAt` | date \| null | yes | `null` |  |  |
| `version` | int | yes | `0` | min 0 |  |
| `createdAt` | date | yes | automatic |  | immutable |
| `updatedAt` | date | yes | automatic |  |  |

## roles

Model `Role`.

| Field | BSON type | Required | Default | Database rules | Application behavior |
|---|---|:-:|---|---|---|
| `_id` | objectId | yes |  |  |  |
| `name` | string | yes |  | length 2–60; pattern `^(\S([\s\S]*\S)?)?(?![\s\S])` | trimmed |
| `description` | string | yes | `""` | length 0–250; pattern `^(\S([\s\S]*\S)?)?(?![\s\S])` | trimmed |
| `permissionIds` | array | yes | `[]` | max items 26; unique items |  |
| `isSystemRole` | bool | yes |  |  | immutable |
| `systemKey` | string | no |  | one of `SYSTEM_ADMINISTRATOR` | immutable |
| `version` | int | yes | `0` | min 0 |  |
| `guardVersion` | int | no |  | min 0 |  |
| `createdAt` | date | yes | automatic |  | immutable |
| `updatedAt` | date | yes | automatic |  |  |

## permissions

Model `Permission`.

| Field | BSON type | Required | Default | Database rules | Application behavior |
|---|---|:-:|---|---|---|
| `_id` | objectId | yes |  |  |  |
| `key` | string | yes |  | one of 26 values | immutable |
| `name` | string | yes |  | length 1–60; pattern `^(\S([\s\S]*\S)?)?(?![\s\S])` | trimmed |
| `module` | string | yes |  | one of `Customers`, `Accounts`, `Transactions`, `Employees`, `Roles`, `System` |  |
| `description` | string | yes |  | length 1–200; pattern `^(\S([\s\S]*\S)?)?(?![\s\S])` | trimmed |

## sessions

Model `Session`.

| Field | BSON type | Required | Default | Database rules | Application behavior |
|---|---|:-:|---|---|---|
| `_id` | objectId | yes |  |  |  |
| `employeeId` | objectId | yes |  |  | immutable |
| `refreshTokenHash` | string | yes |  | pattern `^[0-9a-f]{64}(?![\s\S])` | not selected by default |
| `previousTokenHash` | string \| null | yes | `null` | pattern `^[0-9a-f]{64}(?![\s\S])` | not selected by default |
| `rotatedAt` | date \| null | yes | `null` |  |  |
| `rotationCount` | int | yes | `0` | min 0 |  |
| `rememberMe` | bool | yes |  |  | immutable |
| `expiresAt` | date | yes |  |  | immutable |
| `revokedAt` | date \| null | yes | `null` |  |  |
| `revokedReason` | string \| null | yes | `null` | one of `logout`, `password_change`, `password_reset`, `employee_deactivated`, `email_change`, `reuse_detected`, `replaced_at_sign_in`, `null` |  |
| `createdAt` | date | yes | automatic |  | immutable |
| `updatedAt` | date | yes | automatic |  |  |

## auditLogs

Model `AuditLog`.

| Field | BSON type | Required | Default | Database rules | Application behavior |
|---|---|:-:|---|---|---|
| `_id` | objectId | yes |  |  |  |
| `employeeId` | objectId \| null | yes |  |  | immutable |
| `action` | string | yes |  | one of 28 values (`transaction.cancelled` added in Stage 08) | immutable |
| `entityType` | string | yes |  | one of `Customer`, `Account`, `Transaction`, `FinancialOperation`, `Employee`, `Role`, `Session`, `settings` | immutable |
| `entityId` | objectId \| null | yes |  |  | immutable |
| `changes` | object \| null | yes |  |  | immutable |
| `changes.nationalId` | string | no |  | one of `[REDACTED]` | immutable |
| `changes.email` | string | no |  | one of `[REDACTED]` | immutable |
| `changes.phone` | string | no |  | one of `[REDACTED]` | immutable |
| `changes.dateOfBirth` | string | no |  | one of `[REDACTED]` | immutable |
| `changes.address` | string | no |  | one of `[REDACTED]` | immutable |
| `requestId` | string | yes |  | length 0–100; pattern `^[A-Za-z0-9_-]+(?![\s\S])` | immutable |
| `createdAt` | date | yes | automatic |  | immutable |

## financialOperations

Model `FinancialOperation` (Stage 08, [08 §4.10](../specifications/08_DATABASE_DESIGN.md#410-financialoperations)). Closed validator: a document is either a **tombstone** (`operation`, `requestFingerprint`, `sourceAccountId`, `destinationAccountId`, `amountMinor`, `currency`, `description` all null; `status: cancelled`) or a full payload of one of three shapes, and its state fields agree with its status.

| Field | BSON type | Required | Default | Database rules | Application behavior |
|---|---|:-:|---|---|---|
| `_id` | objectId | yes |  |  |  |
| `performedBy` | objectId | yes |  |  | owner filter on every read and write |
| `idempotencyKey` | string | yes |  | lowercase UUID pattern | `select: false`; never returned |
| `requestFingerprint` | string \| null | yes | `null` | 64 lowercase hex, or null for a tombstone | `select: false`; never returned |
| `operation` | string \| null | yes | `null` | `deposit`, `withdrawal`, `transfer` | |
| `sourceAccountId` | objectId \| null | yes | `null` | null for a deposit; set for withdrawal and transfer | |
| `destinationAccountId` | objectId \| null | yes | `null` | null for a withdrawal; set for deposit and transfer; differs from the source (`$expr`) | |
| `amountMinor` | long \| null | yes | `null` | 1–100,000,000 | through `shared/money.ts` |
| `currency` | string \| null | yes | `null` | one of `ILS` | |
| `description` | string \| null | yes | `null` | length 1–200 | normalized (NFC, trimmed) |
| `status` | string | yes |  | `pending`, `executed`, `rejected`, `cancelled` | only `pending` → terminal |
| `transactionId` | objectId \| null | yes | `null` | set exactly when `executed` | |
| `rejectionCode` | string \| null | yes | `null` | one of the five final rejection codes, exactly when `rejected` | |
| `createdAt` | date | yes | automatic |  | immutable |
| `resolvedAt` | date \| null | yes | `null` | set exactly when not `pending` | |

The model refuses an update whose filter does not include `status: 'pending'`, every deletion, document re-saves, and replacements (`OperationTransitionViolation`).

## settings

Model `Settings`.

| Field | BSON type | Required | Default | Database rules | Application behavior |
|---|---|:-:|---|---|---|
| `_id` | string | yes | `"system"` | one of `system` | immutable |
| `bankName` | string | yes |  | length 2–100; pattern `^(\S([\s\S]*\S)?)?(?![\s\S])` | trimmed |
| `currency` | string | yes |  | one of `ILS` | immutable |
| `timezone` | string | yes |  | one of `Asia/Jerusalem` | immutable |
| `updatedBy` | objectId \| null | yes | `null` |  |  |
| `updatedAt` | date | yes | automatic |  |  |
