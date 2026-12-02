# 10 — Database Testing

## Two suites

| Command | Content | Database |
|---|---|---|
| `npm test` | Unit, component, and API tests (`*.test.ts`) | None |
| `npm run test:db` | Integration tests (`*.db.test.ts`, `server/src/tests/database/`) against a real replica set | Test instance |
| `npm run test:e2e` | Browser smoke tests; the API server needs the database | Test instance |

`test:db` starts the test instance if needed, provisions and initializes it, runs the files one after another, and stops it only if it started it. Arguments after `--` go to Vitest:

```powershell
npm run test:db
npm run test:db -- src/tests/database/seed.db.test.ts
$env:PLAYWRIGHT_CHANNEL = 'msedge'; npm run test:e2e
```

## Test isolation

Destructive cleanup (`support/safety.ts`) is refused unless **all** hold:

1. `NODE_ENV=test` and `BANKMANAGER_ALLOW_TEST_DATABASE_RESET=true` (set by the `test:db` wrapper).
2. The database is exactly `bankmanager_test` (ending in `_test`), on `127.0.0.1`, on the configured test port, which is not a development port.
3. The server reports replica set `rs0` and that member address.
4. The connected user holds `bankmanagerTestOwner` on `bankmanager_test`. This role is the marker; no marker collection exists.
5. The open connection uses that database.

The name suffix alone is never sufficient. Test mode reads only `TEST_MONGODB_*` variables. The test instance has its own process, data directory, users, and key file, so test credentials do not work on the development instance.

Cleanup deletes documents from the nine collections and keeps collections, validators, and indexes; files using the shared lifecycle re-apply the schema and then check it. The test database is left empty. Model and coordination tests run as the least-privilege application user.

## Traceability

| ID | Subject | Main files |
|---|---|---|
| T-DB-01 | Connection and lifecycle | `connection.db.test.ts`, `config/database.test.ts`, `tests/server-database.test.ts` |
| T-DB-02 | Replica set and transaction capability | `connection.db.test.ts`, `standalone.db.test.ts`, `config/database.test.ts` |
| T-DB-03 | Schema validation | `schema-validation.db.test.ts`, `models.db.test.ts`, `modules/customers/customer-data.test.ts` |
| T-DB-04 | Index integrity | `indexes.db.test.ts` |
| T-DB-05 | Seeds | `seed.db.test.ts`, `seeds/seed-guard.test.ts`, `modules/roles/default-roles.test.ts` |
| T-DB-06 | Money limits and storage | `shared/money.test.ts`, `schema-validation.db.test.ts`, `models.db.test.ts`, `concurrency.db.test.ts` |
| T-DB-07 | Transaction commit, rollback, retry | `transactions.db.test.ts`, `shared/transaction-runner.test.ts` |
| T-DB-08 | Concurrency | `concurrency.db.test.ts` |
| T-DB-09 | Idempotency | `idempotency.db.test.ts`, `shared/idempotency.test.ts` |
| T-DB-10 | Environment and test isolation | `test-safety.db.test.ts`, `connection.db.test.ts`, `config/database-env.test.ts` |
| T-DB-11 | Authentication and privileges | `security.db.test.ts`, `tests/database-roles.test.ts` |
| T-DB-12 | Sensitive data | `models.db.test.ts`, `modules/audit-logs/audit-changes.test.ts`, `modules/customers/customer-data.test.ts`, `security.db.test.ts`, `config/database.test.ts` |
| T-CON-05 | Identifier collisions | `transactions.db.test.ts`, `shared/identifiers.test.ts`, `shared/transaction-runner.test.ts` |

Stage 04 added `auth-*.db.test.ts`, `audit-writer.db.test.ts`, and `administrator-seed.db.test.ts`; their test IDs are in the [Stage 04 test matrix](../reports/STAGE_04_TEST_MATRIX.md).

Results: [Stage 02 test matrix](../reports/STAGE_02_TEST_MATRIX.md).

## Real and simulated behaviour

**Real:** validators, indexes, privileges, authentication and connection failures, the server child process, seeds and rollback, write conflicts, retry exhaustion, duplicate keys, identifier collisions, concurrency (gates and barriers instead of timing), idempotency index races.

**Simulated:** unknown and transient commit errors (a real session whose commit call is replaced, really committing or aborting as each case states); the seed failure injected through a test hook; deadline and some branches of the runner with fake sessions; some error-code mapping; most unsafe variations of the cleanup guard.

The withdrawal, replay, suspension, account-opening, role, and administrator units of work in the tests are **test code** built from the production primitives. They do not show that any later service exists or is correct.

## Rotation

`rotation.db.test.ts` runs the credential and key-file rotation on a throwaway instance of its own (temporary folder, port 27219): new values work, old passwords are refused, a marker document survives, an interrupted password change resumes, a stopped instance stays stopped, an unproven new key file is replaced by the old one on the next run, and a lock refuses a second run. It is skipped only for an external instance, which includes CI; without a local `mongod` it fails. `standalone.db.test.ts` likewise starts a throwaway server without a replica set and expects the connection to be refused as `DATABASE_UNREACHABLE`. Not tested: a real process kill, an interrupted maintenance-user change, a server that refuses the new key during the run, and whether the server log redacts passwords (MongoDB's documented behaviour; logs are not opened).

## Not covered

- Actual TTL deletion of sessions (the index definition is checked).
- Index usage by `explain`.
- Real network-induced unknown commits, write-concern timeouts, failover.
- A real `DATABASE_NOT_AUTHORIZED` startup.
- Signal-driven graceful shutdown of the server, on any operating system (disconnection is tested by calling it directly).
- The development maintenance user against a real server (its role definition is unit-tested).
- Automated tests of starting, stopping, provisioning, and first secret generation (exercised manually and indirectly by the rotation test).
- Code-coverage measurement.
