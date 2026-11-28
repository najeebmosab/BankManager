# Stage 02 Database Verification

Date: 2026-11-27. Read-only evidence from `npm run db:verify` against the **development** instance after the final code change, plus the commands named below. It contains no credential.

## 1. Server

| Property | Value |
|---|---|
| Version | 8.0.38 |
| Replica set | `rs0`, writable primary: true, member `127.0.0.1:27117` |
| Bind address | `127.0.0.1`, port 27117 |
| Authorization | enabled |
| WiredTiger cache | 0.25 GB |
| Unauthenticated read | refused (Unauthorized) |
| Schema problems | 0 |
| Windows service | None installed or used |

## 2. Users

| User | Authentication database | Roles |
|---|---|---|
| `bankmanager_admin` | `admin` | `userAdminAnyDatabase`, `clusterAdmin` |
| `bankmanager_dev_app` | `bankmanager_dev` | `bankmanagerApp` |
| `bankmanager_dev_owner` | `bankmanager_dev` | `bankmanagerDevelopmentOwner` |

The test instance has its own users.

## 3. Role permission totals

| Role | Permissions |
|---|---:|
| Auditor | 6 |
| Bank Manager | 20 |
| Bank Teller | 7 |
| Customer Service Officer | 11 |
| System Administrator | 26 |

## 4. Collections and indexes

9 collections, 49 indexes (40 secondary).

| Collection | Validator | Documents | Indexes with `_id` |
|---|:-:|---:|---:|
| `customers` | ✔ | 0 | 9 |
| `accounts` | ✔ | 0 | 7 |
| `transactions` | ✔ | 0 | 9 |
| `employees` | ✔ | 0 | 8 |
| `roles` | ✔ | 5 | 3 |
| `permissions` | ✔ | 26 | 3 |
| `sessions` | ✔ | 0 | 3 |
| `auditLogs` | ✔ | 0 | 6 |
| `settings` | ✔ | 1 | 1 |

### customers

| Index | Keys | Properties |
|---|---|---|
| `_id_` | _id |  |
| `customerNumber_unique` | customerNumber | unique |
| `nationalId_unique` | nationalId | unique |
| `status_createdAt_id` | status, createdAt, _id |  |
| `lastName_firstName_id` | lastName, firstName, _id |  |
| `firstName_id` | firstName, _id |  |
| `email` | email |  |
| `phone` | phone |  |
| `createdAt_id` | createdAt, _id |  |

### accounts

| Index | Keys | Properties |
|---|---|---|
| `_id_` | _id |  |
| `accountNumber_unique` | accountNumber | unique |
| `customerId_status` | customerId, status |  |
| `status_accountType_createdAt_id` | status, accountType, createdAt, _id |  |
| `createdAt_id` | createdAt, _id |  |
| `balanceMinor_id` | balanceMinor, _id |  |
| `closedAt` | closedAt |  |

### transactions

| Index | Keys | Properties |
|---|---|---|
| `_id_` | _id |  |
| `transactionNumber_unique` | transactionNumber | unique |
| `performedBy_idempotencyKey_unique` | performedBy, idempotencyKey | unique |
| `sourceAccountId_createdAt_id` | sourceAccountId, createdAt, _id |  |
| `destinationAccountId_createdAt_id` | destinationAccountId, createdAt, _id |  |
| `type_createdAt_id` | type, createdAt, _id |  |
| `performedBy_createdAt_id` | performedBy, createdAt, _id |  |
| `createdAt_id` | createdAt, _id |  |
| `amountMinor_id` | amountMinor, _id |  |

### employees

| Index | Keys | Properties |
|---|---|---|
| `_id_` | _id |  |
| `employeeNumber_unique` | employeeNumber | unique |
| `email_unique` | email | unique |
| `credentialTokenHash_unique` | credentialToken.tokenHash | unique, partial |
| `roleId_status` | roleId, status |  |
| `status_createdAt_id` | status, createdAt, _id |  |
| `lastName_firstName_id` | lastName, firstName, _id |  |
| `createdAt_id` | createdAt, _id |  |

### roles

| Index | Keys | Properties |
|---|---|---|
| `_id_` | _id |  |
| `name_unique_caseInsensitive` | name | unique, case-insensitive |
| `systemKey_unique` | systemKey | unique, partial |

### permissions

| Index | Keys | Properties |
|---|---|---|
| `_id_` | _id |  |
| `key_unique` | key | unique |
| `module` | module |  |

### sessions

| Index | Keys | Properties |
|---|---|---|
| `_id_` | _id |  |
| `employeeId_revokedAt` | employeeId, revokedAt |  |
| `expiresAt_ttl` | expiresAt | TTL 0 s |

### auditLogs

| Index | Keys | Properties |
|---|---|---|
| `_id_` | _id |  |
| `entityType_entityId_createdAt_id` | entityType, entityId, createdAt, _id |  |
| `entityType_createdAt_id` | entityType, createdAt, _id |  |
| `employeeId_createdAt_id` | employeeId, createdAt, _id |  |
| `action_createdAt_id` | action, createdAt, _id |  |
| `createdAt_id` | createdAt, _id |  |

### settings

| Index | Keys | Properties |
|---|---|---|
| `_id_` | _id |  |

## 5. Seed, transactions, concurrency

| Check | Result |
|---|---|
| New throwaway test instance: replica set, administrator, roles, users, 9 collections, seed (26 permissions, 5 roles, settings) | PASS; repeat made no change |
| Development setup repeated | No change |
| Transaction commit, rollback, retry (`transactions.db.test.ts`, 21 tests) | PASS |
| Concurrency (`concurrency.db.test.ts`, 30 tests) | PASS |
| Idempotency (`idempotency.db.test.ts`, 11 tests) | PASS |

The first development setup performed the same bootstrap; later setups only verified it and refreshed validators when they changed.

## 6. Process cleanup

After the checks both instances were stopped and no `mongod` process remained.
