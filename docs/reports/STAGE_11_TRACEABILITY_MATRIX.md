# Stage 11 traceability matrix

2026-12-06. Requirements and criteria to implementation and evidence. Evidence classes: **U** server unit, **C** client unit, **D** database suite, **UI** browser suite, **E** end to end. Status words follow the project statuses. Source of the status of each criterion: [13](../specifications/13_ACCEPTANCE_CRITERIA.md) and its stage tables.

| Area | Requirements / criteria | Implementation | Evidence | Status |
|---|---|---|---|---|
| Authentication, sessions, recovery | FR-AUTH, AC-FUN-01, AC-SEC-01..07 | `modules/auth`, `features/auth` | U, D, C, UI, E | PASS; AC-FUN-01 and AC-SEC-02 PARTIAL (S4-9 DEFERRED) |
| Authorization (dynamic RBAC) | FR-RBAC, AC-SEC-03, T-SEC-08 | `route-registry`, `authorize`, `roles` | U (54-route inventory), D, E | PASS |
| Employees and roles | FR-EMP, FR-ROLE, AC-FUN-02, 03 | `modules/employees`, `modules/roles` | U, D, C, E | PASS |
| Customers | FR-CUS, AC-FUN-04 | `modules/customers` | U, D, C, UI, E | PASS |
| Bank accounts | FR-ACC, AC-FUN-06 | `modules/accounts` | U, D, C, UI, E | PASS |
| Financial operations | FR-TXN, AC-FIN-01..08, AC-FUN-07 | `modules/transactions` (ADR-014 B+) | D (concurrency, idempotency, money), E | PASS |
| Dashboard and reports | FR-DSH, FR-RPT, AC-FUN-08, 09 | `modules/dashboard`, `modules/reports` | D, C, UI, E | PASS |
| Settings, audit, profile | FR-SET, FR-AUD, FR-ME, AC-FUN-05, 10, 11, 12 | `modules/settings`, `modules/audit-logs`, profile | D (34), C, E | PASS |
| Database | AC-DB-01..06 | `server/src/database`, models | D | PASS |
| API documentation | AC-DOC, 55 operations | `server/src/docs` | U (`docs.test.ts`) | PASS |
| UI and design | AC-UI-01..06 | `client/src/components`, features | UI (769 runs) | PARTIAL: owner visual approval of Stages 08 to 11 waived (Stage 08 functional checks T01 to T14 were performed by hand; only the visual check T25 was waived) |
| Accessibility | AC-A11Y-01, 02 | components | UI (axe, keyboard, touch) | PARTIAL: manual audit, screen readers `NOT_TESTED` |
| Performance | AC-PERF-04 | route-level lazy | build output: 268,065 B gzipped | PASS |
| Performance | AC-PERF-01..03 | indexes | `explain` for customers and accounts only | NOT_TESTED (p95) |
| Security tooling | AC-SEC (dependencies, secrets) | — | `npm audit`, secret scan (Stage 11) | PASS with 1 dev-only low advisory |

Criteria with no evidence found: AC-PERF-01 to 03 (recorded as `NOT_TESTED`; blocker 5 of the delivery report).
