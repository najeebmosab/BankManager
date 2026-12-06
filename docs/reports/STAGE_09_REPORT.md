# Stage 09 — Dashboard and reports: stage report

Date: 2026-12-05. Branch `rebuild/v2`, baseline `68234e9` (Stage 08 closure). Status: **ENGINEERING COMPLETE — READY FOR OWNER MANUAL ACCEPTANCE.** Stage 09 is **not closed**; closure needs the owner's manual acceptance ([checklist](STAGE_09_MANUAL_ACCEPTANCE_CHECKLIST.md)). Nothing is pushed. Stage 10 is not started. Production readiness is not claimed.

## 1. Delivered

**Server** (`server/src/modules/dashboard/`, `server/src/modules/reports/`):

| Endpoint | Content | Permission |
|---|---|---|
| API-40 `GET /dashboard/summary` | Total customer balances, customers by status, active accounts, today's deposits, withdrawals, transfers; each field absent, and its query not run, without its permission | `dashboard.view` + per field (BR-RPT-05) |
| API-41 `GET /dashboard/activity` | 7, 30, or 90 zero-filled business dates | `dashboard.view` + `transactions.view` |
| API-42 `GET /dashboard/recent-transactions` | 1–20 newest transactions (Transaction DTO, snapshots only with `accounts.view`) | `dashboard.view` + `transactions.view` |
| API-43 `GET /reports/financial` | Deposits, withdrawals, net external flow, transfers, daily series, current total balance with `asOf` | `reports.view` |
| API-44 `GET /reports/customers` | Current status counts, new customers (total and daily) | `reports.view` |
| API-45 `GET /reports/accounts` | Current type × status counts, balance by type, opened and closed in the period | `reports.view` |
| API-46 `GET /reports/employees` | Paginated activity per performing employee (minimal `EmployeeRef`) | `reports.view` |

Every figure is a MongoDB aggregation over stored data (BR-RPT-01): `$match` on the indexed `createdAt` range, `$group` by Asia/Jerusalem business date (`$dateToString` with the time zone) and type. Transfers are reported only as transfers; balances come only from account balances (BR-RPT-02). Sums are int64 in the database and are accepted only as `bigint` or safe integers, then range-checked; otherwise 422 `AGGREGATE_OUT_OF_RANGE` with no figure (BR-LIM-03). Ranges are inclusive business dates converted to half-open UTC intervals, correct across daylight-saving changes; at most 366 days (BR-RPT-03, OI-15). OpenAPI entries added. No collection, index, validator, permission, or dependency was added.

**Client** (`client/src/features/dashboard/`, `client/src/features/reports/`): DSH-01 Overview (quick actions per BR-RPT-05 reusing the existing dialogs, stat cards, activity chart with 7/30/90 range in the URL, customers by status, recent transactions) and RPT-01 to RPT-04 (tabs, shared Asia/Jerusalem date range in the URL, period figures apart from as-of figures, employee report with server-side sort and pagination). In-house accessible charts (`BarChart`, `Distribution`: `role="img"` with a descriptive name, "View as table", patterned series) following the approved prototype; no chart library. Loading, updating, empty, error with request ID, partial-error, out-of-range, range-invalid, and range-too-long states. Dashboard and report queries are refreshed after money, customer, account, and employee changes.

## 2. Decisions

The owner authorized Stage 09 on 2026-12-05 and delegated routine decisions ([register](../progress/STAGE_09_DECISION_REGISTER.md)): D9-02 to D9-13 (contracts, time zone, precision, permissions, bounded responses, no new index, in-house charts, URL state, invalidation, no account distribution). **D9-01** (OI-05, OI-06, OI-15 implemented exactly as specified) awaits the owner's confirmation at the gate.

## 3. Reviews

[Code review](STAGE_09_CODE_REVIEW.md): backend financial correctness and security — 0 Critical, High, or Medium (S9-L1 fixed with a test proven to fail without the fix); frontend — 0 Critical or High, 1 Medium (F9-M1, fixed with tests), Low findings fixed or accepted; the visual run found one blocking axe finding (Q9-01, duplicate landmark name), fixed with a test proven to fail without the fix. No finding is open above Low.

## 4. Verification (final, G3)

Gates one at a time under the memory guard; evidence in `<dev-root>\tools\verify-stage09\out\g3`, `g3-ui`, `g3-e2e`. All results are fresh on the final source unless stated.

| Gate | Result |
|---|---|
| typecheck, lint (three parts), format, build | PASS |
| server | 1272 PASS, 1 platform skip (48 files) |
| client | 988 PASS (56 files) |
| `test:db` (real replica set) | 1342 PASS (32 files; 53 new in `dashboard-reports.db.test.ts`) |
| `test:ui` | 764 runs PASS in 7 batches; union 0 differences |
| `test:e2e` | 84 PASS in 12 parts (13 new); union 0 differences |
| Visual | 80 captures, 0 blocking axe violations, no overflow |
| Dependencies, secret scan | No dependency change; only known synthetic fixtures |

Full manifest, interruptions, and reruns: [test plan §2](STAGE_09_TEST_PLAN.md#2-execution-manifest-g3-final-source). The background runs stopped by the harness for low memory were rerun in full in the foreground. One Stage 08 test defect (Q9-03) was found and fixed.

## 5. Visual evidence

80 captures (DSH-01: empty, default, chart table, quick deposit, restricted to customers, restricted to accounts, no figures; RPT-01 to 04: empty, default, range-invalid; RPT-01: range-too-long; each at 1440, 768, 390, 320 px) with axe (no blocking violation) and no page overflow: `<dev-root>\tools\verify-stage09\captures` (with `report.jsonl`). Compared with the approved references (`docs/design/screenshots/DSH-01`, `RPT-01`): layout, components, order, and states match. Differences come from data and branding (the footer reads "Educational project …"; bars group per day only where a day has several types). Recorded deviations: the chart is built from HTML elements with CSS fills (as the prototype), the chart tables show full dates, the report browser titles name the report, the subtitle "Figures as of" appears once the summary has loaded, and the out-of-range summary state shows no time.

## 6. Limitations and open items

- D9-01 awaits the owner's confirmation.
- The current-stock reads (total balance, account grid, customer status counts) scan `accounts` and `customers`; this is bounded by the bank's size and allowed by D9-08; no plan assertion exists for them.
- S9-L2: if MongoDB's and Node.js's time-zone databases ever disagree, a report fails with a 500 rather than giving a wrong figure.
- Figures are read with separate queries, without a snapshot transaction; `asOf` is taken before the reads.
- Screen readers, Firefox, Safari, physical devices: NOT_TESTED. Automated accessibility checks are not a WCAG claim.
- Carried blockers, unchanged: legacy credential remediation (before any publication); production email; the compromised-password source (S4-9, before any deployment); the Node.js security release pre-announced for 2026-12-09. Stage 08's waived manual checks T15 to T25 stay recorded as waived.

## 7. Manual acceptance

The owner runs the [checklist](STAGE_09_MANUAL_ACCEPTANCE_CHECKLIST.md) (14 checks and D9-01). No database provisioning is needed. After approval, Stage 09 is closed and committed locally; nothing is pushed; Stage 10 is not started.
