# Stage 09 — independent reviews

Date: 2026-12-05. Reviewers were read-only agents, independent of the implementing agents; the main agent verified each finding in the code before acting.

## 1. Backend: financial correctness and security (after WP 09.1)

Scope: `server/src/modules/dashboard/`, `server/src/modules/reports/`, shared money and business-date helpers, error mapping, routes, OpenAPI, database tests. **Result: 0 Critical, 0 High, 0 Medium.**

Verified: transfers only in `transfers` (BR-RPT-02); balances only from `accounts.balanceMinor`; half-open Asia/Jerusalem ranges and `$dateToString` grouping, zero-fill by calendar date (BR-RPT-03); int64 sums arrive as `bigint` (`useBigInt64`), every result passes `aggregateToBigInt` and `fromStoredMinor`, 422 `AGGREGATE_OUT_OF_RANGE` with no partial data (BR-LIM-03); API-40 fields absent and their queries not run without permission (BR-RPT-05); API-41 and 42 need both permissions; reports need `reports.view` only; strict query schemas; bounded responses; minimal `EmployeeRef`.

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| S9-L1 | Low | API-46 `lastName` sort lacked the `firstName` step used by the employee list | Fixed: `lastName, firstName, _id`. The database fixture now gives the two same-name employees ID order opposite to name order; the test fails without the fix (mutation check run) |
| S9-L2 | Low | If the MongoDB and Node.js time-zone databases ever disagree, a movement could fall outside the zero-filled dates | Accepted: it fails closed with a 500, never a wrong figure; noted in the report |
| S9-I1 | Info | `fromAggregateMinor` used by tests only | Kept; tested helper |
| S9-I2 | Info | `asOf` and `today.date` added beyond 10 §9 | Recorded as D9-02 |

## 2. Frontend: code quality, design fidelity, accessibility (after WP 09.2)

Scope: `client/src/features/dashboard/`, `client/src/features/reports/`, chart components, shared component changes, invalidation. **Result: 0 Critical, 0 High, 1 Medium.**

Verified: no activity or recent request without `transactions.view`; quick actions follow BR-RPT-05 exactly; no money computed on the client (only counts are summed); Asia/Jerusalem dates; 366-day validation identical to the server; URL state; all specified states; chart `role="img"` with a full table alternative; reduced motion; tokens only; no `any` or unsafe assertions.

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| F9-M1 | Medium | On phones an invalid report range showed "Correct the date range" while the field error stayed hidden behind **Filters** | Fixed: `FilterBar` `forceOpen` keeps the panel open while the range is invalid; the group is named "Report period"; tests added |
| F9-L1 | Low | Client response schemas use `z.object`, the server `z.strictObject` | Accepted: the client convention of every feature (for example `transaction-model.ts`) |
| F9-L2 | Low | Duplicate chart skeleton | Fixed: shared `LoadingSkeleton shape="chart"` |
| F9-L3 | Low | Recent-transactions skeleton had 6 rows, the table 10 | Fixed |
| F9-L4 | Low | A comment overstated the colour independence of distribution fills | Corrected; distributions also list values and shares as text |
| F9-L5 | Low | Employee changes did not refresh the employee report or recent transactions | Fixed: `refreshAdministration` also refreshes the figures |
| F9-L6 | Low | The summary out-of-range state has no "Figures as of" line | Accepted: no time can be shown when no figure is shown |

## 3. Found by the visual run (QA)

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| Q9-01 | Medium (axe `landmark-unique`, blocking) | DSH-01 had two region landmarks named "Recent transactions" at 1440 and 768 px | Fixed: the outer section is no longer a landmark; a component test asserts one region (fails without the fix) and the visual run passes |
| Q9-02 | — | Three end-to-end failures on the first run | Test-harness and expectation errors, not product defects: a response body read after navigation, a request-order assumption, and a hand-added total (₪1,622.45 is correct: 12,345 + 10,000 + 40,000 + 99,900 agorot) |

No Critical, High, or Medium finding is open.

## 4. Found in the final regression (G3)

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| Q9-03 | Low (test defect, Stage 08) | `transactions-visual.spec.ts` picked the funded account from a picker that lists only 5 accounts by account number, while two accounts with random numbers are added per width; it failed at random (320 px, then 390 px) | The spec searches the account number first, as an employee would; p10 passed 5 of 5. No product change |
