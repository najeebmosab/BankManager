# Stage 09 — decision register

Date: 2026-12-05. The owner authorized Stage 09 and delegated routine technical decisions ([plan](STAGE_09_PLAN.md)). Every decision below is consistent with the approved specifications; none changes a financial rule, permission, collection, index, or dependency.

## 1. Open items

| ID | Decision | State |
|---|---|---|
| D9-01 | OI-05 (dashboard permission map, BR-RPT-05), OI-06 (`reports.view` alone grants the four reports with minimal employee identity), OI-15 (reports at most 366 days; activity 7, 30, 90 days) are implemented **exactly as written** in the specifications. The owner's instruction of 2026-12-05 requires the approved contracts and server-side widget visibility; the agent records them as implemented and asks the owner to confirm them at the Stage 09 gate | Implemented as specified; owner confirmation requested at the gate |

## 2. Engineering decisions (delegated)

| ID | Decision | Reason |
|---|---|---|
| D9-02 | Field-level response shapes of [plan §2](STAGE_09_PLAN.md#2-response-contracts-as-implemented-field-level-detail-of-10-9-and-10); additions beyond 10 §9: `asOf` on API-40 and `today.date` | The page header shows the time of the figures; the day is explicit |
| D9-03 | Ranges use `businessDayStart(from)` to `businessDayEnd(to)` (half-open, UTC); daily grouping uses MongoDB `$dateToString` with `timezone: 'Asia/Jerusalem'` | BR-RPT-03, correct across daylight-saving changes |
| D9-04 | Sums are computed by the database as int64 and checked in the service: a result that is not a `bigint` or a safe integer, or outside the safe range, answers 422 `AGGREGATE_OUT_OF_RANGE` with no partial figure; net flow is computed with `bigint` | BR-LIM-03, BR-RPT-06 |
| D9-05 | Transfers are counted only in `transfers`; total balances are sums of account balances, never of transaction flows | BR-RPT-02 |
| D9-06 | API-40 route needs `dashboard.view`; the service adds each field only with its BR-RPT-05 permission and does not run the query of an absent field. API-41 and 42 need `dashboard.view` and `transactions.view` at the route | BR-RPT-05, deny by default, no role names |
| D9-07 | Zero-filled series (one entry per date) bounded by 90 (activity) and 366 (reports) entries; the employee report is grouped by the database and paginated | Bounded responses |
| D9-08 | No new index: the reads use `transactions.createdAt_id`, `customers.createdAt_id` and `status_createdAt_id`, `accounts.createdAt_id`, `closedAt`, and a bounded scan of `accounts` for the current stock; `explain` evidence in `test:db` | 04 index catalog; no schema change |
| D9-09 | Charts are an in-house SVG bar chart and distribution bar with a "View as table" alternative, following the approved prototype (patterned withdrawals, outlined transfers); no chart library is added | No new dependency (CLAUDE.md); approved design |
| D9-10 | Reports live at `/reports?report=financial|customers|accounts|employees&from=&to=`; the default range is the last 30 business dates ending today; the range is shared between tabs | Page specifications RPT-01 to 04 |
| D9-11 | The dashboard range lives in the URL (`?days=`); any other value falls back to 30 | DSH-01 validation |
| D9-12 | Dashboard queries are invalidated after a completed deposit, withdrawal, or transfer | DSH-01 interaction |
| D9-13 | The account distribution state of DSH-01 (`proposed-distribution`) is not built | Not approved; not in API-40 |

## 3. Owner decisions at closure (2026-12-05)

| ID | Decision | State |
|---|---|---|
| D9-01 | OI-05, OI-06, OI-15 as specified, on the owner's condition that the implementation matches the approved permission and date-range rules; the match was verified against the tests ([acceptance §3](../reports/STAGE_09_OWNER_ACCEPTANCE_REPORT.md#3-decision-d9-01)). The register in 03 §9 marks the three items APPROVED | APPROVED |
| C9-01 | Close Stage 09 without manual checks: all 14 recorded NOT_TESTED_MANUALLY / OWNER_WAIVED (check 8 not applicable); the automated verification, reviews, and evidence accepted | APPROVED |
| C9-02 | Reuse the G3 evidence for the unchanged source; only inexpensive closure gates rerun | APPROVED |
| C9-03 | Local closure commit; no push; Stage 10 and 11 not started on 2026-12-05 | APPROVED |
