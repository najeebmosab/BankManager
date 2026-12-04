# 04 — Index Catalog

Generated from the implemented definitions. Every collection also has the automatic `_id_` index. The names, keys, and options below are compared with the running database by `npm run db:init`, by server startup, and by the T-DB-04 tests; the recorded inspection is in the [database verification report](../reports/STAGE_02_DATABASE_VERIFICATION.md).

| Collection | Index name | Keys (in order) | Unique | Partial filter | TTL | Collation |
|---|---|---|:-:|---|---|---|
| customers | `customerNumber_unique` | `customerNumber: 1` | yes |  |  |  |
| customers | `nationalId_unique` | `nationalId: 1` | yes |  |  |  |
| customers | `status_createdAt_id` | `status: 1, createdAt: 1, _id: 1` |  |  |  |  |
| customers | `lastName_firstName_id` | `lastName: 1, firstName: 1, _id: 1` |  |  |  |  |
| customers | `firstName_id` | `firstName: 1, _id: 1` |  |  |  |  |
| customers | `email` | `email: 1` |  |  |  |  |
| customers | `phone` | `phone: 1` |  |  |  |  |
| customers | `createdAt_id` | `createdAt: 1, _id: 1` |  |  |  |  |
| accounts | `accountNumber_unique` | `accountNumber: 1` | yes |  |  |  |
| accounts | `customerId_status` | `customerId: 1, status: 1` |  |  |  |  |
| accounts | `status_accountType_createdAt_id` | `status: 1, accountType: 1, createdAt: 1, _id: 1` |  |  |  |  |
| accounts | `createdAt_id` | `createdAt: 1, _id: 1` |  |  |  |  |
| accounts | `balanceMinor_id` | `balanceMinor: 1, _id: 1` |  |  |  |  |
| accounts | `closedAt` | `closedAt: 1` |  |  |  |  |
| transactions | `transactionNumber_unique` | `transactionNumber: 1` | yes |  |  |  |
| transactions | `performedBy_idempotencyKey_unique` | `performedBy: 1, idempotencyKey: 1` | yes |  |  |  |
| transactions | `sourceAccountId_createdAt_id` | `sourceAccountId: 1, createdAt: 1, _id: 1` |  |  |  |  |
| transactions | `destinationAccountId_createdAt_id` | `destinationAccountId: 1, createdAt: 1, _id: 1` |  |  |  |  |
| transactions | `type_createdAt_id` | `type: 1, createdAt: 1, _id: 1` |  |  |  |  |
| transactions | `performedBy_createdAt_id` | `performedBy: 1, createdAt: 1, _id: 1` |  |  |  |  |
| transactions | `createdAt_id` | `createdAt: 1, _id: 1` |  |  |  |  |
| transactions | `amountMinor_id` | `amountMinor: 1, _id: 1` |  |  |  |  |
| employees | `employeeNumber_unique` | `employeeNumber: 1` | yes |  |  |  |
| employees | `email_unique` | `email: 1` | yes |  |  |  |
| employees | `credentialTokenHash_unique` | `credentialToken.tokenHash: 1` | yes | `{"credentialToken.tokenHash":{"$exists":true}}` |  |  |
| employees | `roleId_status` | `roleId: 1, status: 1` |  |  |  |  |
| employees | `status_createdAt_id` | `status: 1, createdAt: 1, _id: 1` |  |  |  |  |
| employees | `lastName_firstName_id` | `lastName: 1, firstName: 1, _id: 1` |  |  |  |  |
| employees | `createdAt_id` | `createdAt: 1, _id: 1` |  |  |  |  |
| roles | `name_unique_caseInsensitive` | `name: 1` | yes |  |  | `en, strength 2` |
| roles | `systemKey_unique` | `systemKey: 1` | yes | `{"systemKey":{"$exists":true}}` |  |  |
| permissions | `key_unique` | `key: 1` | yes |  |  |  |
| permissions | `module` | `module: 1` |  |  |  |  |
| sessions | `employeeId_revokedAt` | `employeeId: 1, revokedAt: 1` |  |  |  |  |
| sessions | `expiresAt_ttl` | `expiresAt: 1` |  |  | after 0 s |  |
| auditLogs | `entityType_entityId_createdAt_id` | `entityType: 1, entityId: 1, createdAt: 1, _id: 1` |  |  |  |  |
| auditLogs | `entityType_createdAt_id` | `entityType: 1, createdAt: 1, _id: 1` |  |  |  |  |
| auditLogs | `employeeId_createdAt_id` | `employeeId: 1, createdAt: 1, _id: 1` |  |  |  |  |
| auditLogs | `action_createdAt_id` | `action: 1, createdAt: 1, _id: 1` |  |  |  |  |
| auditLogs | `createdAt_id` | `createdAt: 1, _id: 1` |  |  |  |  |
| settings | (only `_id_`) | | | | | |
| financialOperations | `performedBy_idempotencyKey_unique` | `performedBy: 1, idempotencyKey: 1` | yes |  |  |  |
| financialOperations | `performedBy_pending_unique` | `performedBy: 1` | yes | `{"status":"pending"}` |  |  |

Total secondary indexes: 42 (two added in Stage 08 for `financialOperations`; `explain` evidence for the pending lookup in the Stage 08 report).
