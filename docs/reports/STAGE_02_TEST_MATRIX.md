# Stage 02 Test Matrix

Date: 2026-11-27, updated by the [final closure](STAGE_02_FINAL_CLOSURE.md) on 2026-11-28. Local results on Windows 11, Node.js 24.8.0, MongoDB 8.0.38. Nothing here ran on GitHub Actions. How the suites work: [database testing](../database/10_DATABASE_TESTING.md).

## 1. Suites

| Command | Files | Passed | Failed | Skipped |
|---|---:|---:|---:|---:|
| `npm test` (client) | 4 | 30 | 0 | 0 |
| `npm test` (server) | 19 | 337 | 0 | 0 |
| `npm run test:db` | 12 | 704 | 0 | 0 |
| `npm run test:e2e` | — | 5 | 0 | 0 |

## 2. Database files

| File in `server/src/tests/database/` | Tests |
|---|---:|
| `schema-validation.db.test.ts` | 362 |
| `models.db.test.ts` | 91 |
| `security.db.test.ts` | 62 |
| `indexes.db.test.ts` | 38 |
| `seed.db.test.ts` | 34 |
| `concurrency.db.test.ts` | 30 |
| `test-safety.db.test.ts` | 26 |
| `connection.db.test.ts` | 22 |
| `transactions.db.test.ts` | 21 |
| `idempotency.db.test.ts` | 11 |
| `rotation.db.test.ts` (own throwaway instance; skipped in CI) | 6 |
| `standalone.db.test.ts` (own throwaway server; skipped in CI) | 1 |

## 3. New or extended unit files

| File in `server/src/` | Tests |
|---|---:|
| `modules/audit-logs/audit-changes.test.ts` | 45 |
| `shared/money.test.ts` | 42 |
| `config/database-env.test.ts` | 28 |
| `shared/transaction-runner.test.ts` | 28 |
| `modules/customers/customer-data.test.ts` | 23 |
| `config/database.test.ts` | 21 |
| `shared/idempotency.test.ts` | 21 |
| `shared/identifiers.test.ts` | 15 |
| `seeds/seed-guard.test.ts` | 13 |
| `modules/roles/default-roles.test.ts` | 7 |
| `tests/database-roles.test.ts` | 2 |
| `tests/server-database.test.ts` | 2 |
| `tests/tooling.test.ts` | 5 |

The remaining server files are Stage 01 tests, to which the closure added 6 loopback-host cases.

## 4. Traceability and status

| ID | Subject | Status | Limits |
|---|---|---|---|
| T-DB-01 | Connection, startup failure, cleanup | PARTIAL | Signal-driven shutdown is not tested; disconnection is called directly |
| T-DB-02 | Replica set and transaction capability | PASS | Standalone refusal tested on a throwaway server; probe failure simulated |
| T-DB-03 | Models and validators, nine collections | PASS | — |
| T-DB-04 | Index inventory and drift | PASS | TTL deletion and `explain` not tested |
| T-DB-05 | Seeds | PASS | — |
| T-DB-06 | Money | PASS | — |
| T-DB-07 | Commit, rollback, retries | PASS | Unknown and transient commit errors are simulated |
| T-DB-08 | Concurrency | PASS | Primitives and test-only units of work |
| T-DB-09 | Idempotency foundation | PASS | HTTP replay is Stage 08 |
| T-DB-10 | Test isolation | PASS | Most unsafe targets are simulated |
| T-DB-11 | Authentication and privileges | PARTIAL | The development maintenance role is checked by definition only, not against a server |
| T-DB-12 | Sensitive data | PASS | — |
| T-CON-05 | Identifier collisions | PASS | — |
| T-SEC-18 | No secrets in trackable files | PASS | Local pattern scan ([security review](STAGE_02_SECURITY_REVIEW.md#3-secret-scan)) |
| T-SEC-27 | Employee email immutability through APIs | NOT_TESTED | Stages 04 and 05; only model immutability is tested |

## 5. Acceptance criteria

| ID | Status | Note |
|---|---|---|
| AC-DB-01 | PASS | Standalone refusal automated on 2026-11-28; T-DB-01 limit applies |
| AC-DB-02 | PASS | — |
| AC-DB-03 | PASS | — |
| AC-DB-04 | PASS | — |
| AC-DB-05 | PASS | — |
| AC-DB-06 | PASS | With the T-DB-11 limit |
| AC-SEC-12 | PASS | For this file set |
| AC-FIN-07 | PARTIAL | Storage only; services are Stage 08 |

## 6. Manual checks

| Check | Result |
|---|---|
| Development server, `npm run dev`, production build: `GET /health` | 200 |
| Production without database configuration; wrong password | Exit 1, no password in output |
| Database stopped | `DATABASE_UNREACHABLE` |
| Standalone server without replica set | Refused (`DATABASE_UNREACHABLE`) |
| Foreign `mongod` on the development port: `status`, `start`, `provision`, `stop` | Reported foreign or refused; the process kept running |
| New throwaway instance: start, stop before provisioning, setup, repeat | PASS; directory removed |
| Repeated development setup | No change |

The standalone refusal is now automated. The standalone and database-stopped checks ran before the review fixes and were not repeated afterwards. The foreign-process check ran before the final change to process matching.

## 7. Not tested

GitHub Actions, TTL deletion, `explain`, failover, write-concern timeouts, real network-induced unknown commits, a real `DATABASE_NOT_AUTHORIZED` startup, signal-driven shutdown, automated tests of most local tooling (start, stop, provision, secret generation; rotation and two settings rules are tested), a real process kill during rotation, server-log redaction, Playwright's bundled Chromium (Edge was used), code coverage.
