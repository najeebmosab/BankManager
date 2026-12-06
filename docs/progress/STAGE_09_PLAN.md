# Stage 09 — Dashboard and reports: implementation plan

Date: 2026-12-05. Branch `rebuild/v2`, baseline `68234e9` (Stage 08 closure). Status: **AUTHORIZED** by the owner on 2026-12-05 ("close Stage 08 and execute Stage 09"); routine technical decisions are delegated ([register](STAGE_09_DECISION_REGISTER.md)). Stage 09 ends at the owner approval gate; Stage 10 is not started; nothing is pushed.

## 1. Scope

| Item | Source |
|---|---|
| API-40 `GET /dashboard/summary`, API-41 `GET /dashboard/activity`, API-42 `GET /dashboard/recent-transactions` | [10 §9](../specifications/10_API_CONTRACTS.md#9-dashboard) |
| API-43 to API-46 `GET /reports/financial`, `/customers`, `/accounts`, `/employees` | [10 §10](../specifications/10_API_CONTRACTS.md#10-reports) |
| DSH-01 Overview; RPT-01 to RPT-04 | [page specifications](../design/page-specifications/), [05 §4](../specifications/05_UI_UX_SPECIFICATION.md#4-page-layouts) |
| Rules | BR-RPT-01 to 06, BR-LIM-03, BR-FIN-01 ([09 §12](../specifications/09_BUSINESS_RULES.md#12-reporting-and-dashboard)) |
| Open items | OI-05, OI-06, OI-15 (D9-01) |
| Tests | T-DOM-10, T-DOM-11, T-SEC-23; acceptance AC-FUN-08, AC-FUN-09 |

Out of scope: account distribution on DSH-01 (`proposed-distribution`, not approved), export, historical balance reconstruction (BR-RPT-04), any new collection, index, or dependency, Stage 10 pages.

## 2. Response contracts (as implemented; field-level detail of 10 §9 and §10)

`Activity` = `{ count: int ≥ 0, amountMinor: int ≥ 0 }` (agorot, safe integer).

| API | `data` |
|---|---|
| 40 | `{ asOf, totalBalanceMinor?, customers?: { total, byStatus: { active, suspended, inactive } }, activeAccounts?, today?: { date, deposits, withdrawals, transfers } }`. Each optional field is **absent** without its BR-RPT-05 permission |
| 41 | `[{ date, deposits, withdrawals, transfers }]`, exactly `days` entries, oldest first, ending with today's business date, zero-filled |
| 42 | `Transaction[]` (10 §2), newest first (`createdAt` desc, `_id` desc); `balanceSnapshots` only with `accounts.view` (OI-07) |
| 43 | `{ period: { from, to }, deposits, withdrawals, netExternalFlowMinor, transfers, daily: [{ date, deposits, withdrawals, transfers }], currentTotalBalanceMinor, asOf }`; `daily` has one zero-filled entry per date of the period |
| 44 | `{ period, currentByStatus: { active, suspended, inactive }, newCustomers: { total, daily: [{ date, count }] }, asOf }` |
| 45 | `{ period, currentByTypeAndStatus: { current: { active, frozen, closed }, savings: { active, frozen, closed } }, currentBalanceByTypeMinor: { current, savings }, opened, closed, asOf }`; `opened` and `closed` are counts |
| 46 | Paginated `[{ employee: EmployeeRef, deposits, withdrawals, transfers }]` for employees with at least one transaction in the period |

`date`, `from`, `to` are `YYYY-MM-DD` Asia/Jerusalem business dates; `asOf` is the ISO UTC instant at which the current figures were read.

Query validation (unknown parameters rejected, 400 `VALIDATION_ERROR`): API-41 `days` ∈ {7, 30, 90}, default 30; API-42 `limit` 1–20, default 10; API-43 to 46 `from`, `to` required calendar dates, `from ≤ to`, at most 366 days inclusive; API-46 `page`, `pageSize` (1–100, default 20), `sort` ∈ {`lastName` (default), `employeeNumber`}, `order` (default `asc`), tie-breaker `_id`.

## 3. Work packages

| WP | Content | Owner |
|---|---|---|
| 09.0 | Baseline, plan, decisions | Main agent |
| 09.1 | Server: `modules/dashboard/`, `modules/reports/`, router registration, OpenAPI, unit tests, `test:db` tests with fixed fixtures (transfer exclusion, DST boundaries, empty data, permission filtering, `AGGREGATE_OUT_OF_RANGE`, `explain` plans) | Backend agent (owns `server/**`) |
| 09.2 | Client: `features/dashboard/`, `features/reports/`, chart and distribution components, routes, query invalidation after money actions, component tests | Frontend agent (owns `client/**`) |
| 09.3 | End-to-end, visual (1440, 768, 390, 320 px), keyboard and axe specs; end-to-end data commands | QA agent (owns `tests/**`), runs by the main agent one at a time |
| 09.4 | Independent reviews: financial correctness and security; frontend, accessibility, and code quality | Read-only reviewers |
| 09.5 | Fixes, full regression G3 in bounded batches, reports, checklist, handoff, checkpoint commit; stop at the owner gate | Main agent |

## 4. Verification

Gates one at a time under the memory guard (`<dev-root>\tools\verify-stage08\run-gate.ps1`; evidence in `<dev-root>\tools\verify-stage09\out`): typecheck, lint, format, build, server, client, `test:db`, `test:ui` (batches), `test:e2e` (parts), audit, secret scan. Results are recorded as fresh or reused, never assumed.
