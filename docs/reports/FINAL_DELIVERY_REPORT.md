# BankManager — final delivery report

Date: 2026-12-06. State: **development complete; closed locally; not pushed; not production ready.** Simulated money and synthetic data only.

## 1. Architecture

MERN modular monolith in a feature-based monorepo ([06](../specifications/06_SYSTEM_ARCHITECTURE.md), [07](../specifications/07_PROJECT_STRUCTURE.md)).

- `server/`: Express 5 and Mongoose. Per module: routes (access declaration) → controller → service → model. Modules: `auth`, `employees`, `roles`, `customers`, `accounts`, `transactions` (with the financial operation recovery of ADR-014 B+), `dashboard`, `reports`, `audit-logs`, `settings`, `health`. Cross-cutting code in `server/src/shared`, `middlewares`, `database`, `config`, `docs` (OpenAPI).
- `client/`: React 19, React Router data router, TanStack Query, Tailwind 4 with the Midnight Indigo tokens. Features mirror the server modules; route-level lazy loading; the showcase and the development preview exist only in development builds.
- `tests/`: Playwright `ui` (stubbed API) and `e2e` (real server and database).
- Data: MongoDB 8 replica set on 127.0.0.1. Every financial and administrative multi-document change uses `runInTransaction`.

As built, modules import each other's services and models directly without barrels; the dependency direction is acyclic as reviewed. Per-module public surfaces are a possible future refinement (recorded in the [Stage 11 code review](STAGE_11_CODE_REVIEW.md)).

## 2. API inventory

55 operations (54 versioned and `/health`), all implemented and described in the OpenAPI document (asserted by `docs.test.ts`). The table with method, path, permission and default-role access is [10 §14 Endpoint-to-permission matrix](../specifications/10_API_CONTRACTS.md#14-endpoint-to-permission-matrix); the generated document is served in development only.

## 3. Permission matrix

26 permission keys and the five default roles: [03 §5](../specifications/03_REQUIREMENTS_AND_SCOPE.md#5-user-roles-and-permissions). Enforced by deny-by-default route access (`authenticated` or `permissions`), re-checked inside transactions for mutations (`confirmLiveActor`). The route inventory test lists all 54 guarded routes. No authorization logic uses a role name.

## 4. Database inventory

Ten collections: employees, roles, permissions, sessions, customers, bank accounts, transactions, audit logs, settings, financial operations. Validators, indexes and rationale: [database documentation](../database/README.md) and [08](../specifications/08_DATABASE_DESIGN.md). Money is int64 minor units. Only sessions have a TTL; finished financial operation records are retained (acceptable for the educational scope).

## 5. Test summary (fresh unless stated)

| Layer | Result |
|---|---|
| Server unit | 1274 passed, 1 skipped |
| Client unit | 1002 passed |
| Database (real replica set) | 1376 passed |
| Browser UI, stubbed API (all routes, 320 to 2560 px, axe, keyboard, touch, motion) | 769 runs passed |
| End to end, real server | 90 passed (13 parts) |
| Typecheck, lint (no warnings), format, build | clean |

4,511 is the sum of executions recorded in the table. Distinct test definitions are fewer (about 4,150): the browser layer repeats the same test across viewports and projects (406 distinct titles in 758 listed runs today; the recorded 769 runs come from the Stage 11 verification). Details and gate table: [Stage 11 test plan](STAGE_11_TEST_PLAN.md).

## 6. Security and financial review

[Security review](STAGE_11_SECURITY_REVIEW.md) and [financial integrity review](STAGE_11_FINANCIAL_REVIEW.md): no Critical, High or Medium finding; three Low observations recorded. Dependency audit: no production vulnerability; one low advisory in a development-only linter dependency. Secret scan: none; only synthetic redaction fixtures in tests.

## 7. Publication and deployment blockers

1. Legacy credential remediation: `OWNER_ACTION_REQUIRED`; blocks any push or publication.
2. S4-9 compromised-password source: `DEFERRED`; production fails closed; blocks deployment.
3. No production mail delivery.
4. Rate limits are per process and in memory; a shared store is needed for more than one instance.
5. AC-PERF-01 to 03 (p95 measurements) `NOT_TESTED`.
6. GitHub Actions jobs have never run (nothing was pushed).
7. Human accessibility audit, screen readers, other browsers, physical devices: `NOT_TESTED`.
8. Node.js security release pre-announced for 2026-12-09: the isolated runtime update needs approval.
9. The dev-only `minimatch` low advisory: fix needs a dependency change, which needs approval.
10. Owner manual acceptance. **Stage 08:** checks T01 to T14 were performed by the owner to the documented degree (T01 to T13 accepted; T14 accepted with the final balance and the single record not separately confirmed by hand; results and limits in the [owner acceptance report](STAGE_08_OWNER_ACCEPTANCE_REPORT.md)); T15 to T25 were waived, including the visual check T25. **Stages 09 to 11:** the manual checks were waived, not performed. The visual design of the Stage 08 to 11 screens (including the 0.2.0 financial safety screens) was never accepted by the owner.

## 8. Visual report

Automated captures at 390, 768, 1440, 1920 and 2560 for every shell route and state (`tests/ui/captures.spec.ts`, output under `test-results`, not committed); responsive and overflow checks at 320, 390, 768, 1440, 1920 and an ultrawide viewport; axe on every route at 1440, 768 and 390. Comparison with the approved design is by these checks only: the owner did not inspect the result (`OWNER_WAIVED`).
