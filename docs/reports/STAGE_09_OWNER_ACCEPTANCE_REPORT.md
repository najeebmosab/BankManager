# Stage 09 — owner acceptance report

Date: 2026-12-05. Branch `rebuild/v2`. Stage: 09 — Dashboard and reports. Checks of the [manual acceptance checklist](STAGE_09_MANUAL_ACCEPTANCE_CHECKLIST.md).

## 1. Nature of this acceptance

The owner approved closing Stage 09 **without performing the manual acceptance checks**, accepting the existing automated verification, the independent reviews, and the implementation evidence ([stage report](STAGE_09_REPORT.md), [manifest](STAGE_09_TEST_PLAN.md), [reviews](STAGE_09_CODE_REVIEW.md)). No manual check was executed or observed. No result below is a manual PASS.

## 2. Manual checks

| # | Check | Result | Automated coverage that exists |
|---|---|---|---|
| 1 | Overview figures equal stored data | NOT_TESTED_MANUALLY / OWNER_WAIVED | `dashboard-reports.db.test.ts`; `dashboard-reports.spec.ts` "DSH-01 figures equal the stored data" |
| 2 | Today's cards by type; transfers apart | NOT_TESTED_MANUALLY / OWNER_WAIVED | Same; component "shows transfers apart" |
| 3 | Activity 7/30/90 and table | NOT_TESTED_MANUALLY / OWNER_WAIVED | End to end "the activity range is 7, 30, or 90 days"; component chart-table test |
| 4 | Quick-action deposit updates figures | NOT_TESTED_MANUALLY / OWNER_WAIVED | End to end "a quick-action deposit uses the existing dialog, and the figures follow" |
| 5 | Recent transaction details and View all | NOT_TESTED_MANUALLY / OWNER_WAIVED | End to end "a recent transaction opens its details" |
| 6 | Restricted role (dashboard + customers) | NOT_TESTED_MANUALLY / OWNER_WAIVED | End to end "BR-RPT-05: each element follows its permission"; database 8-combination test |
| 7 | `reports.view` alone | NOT_TESTED_MANUALLY / OWNER_WAIVED | Database and end-to-end tests with `reports.view` only |
| 8 | Restore the teller's role | NOT_APPLICABLE (not performed; no role was changed) | — |
| 9 | Financial report | NOT_TESTED_MANUALLY / OWNER_WAIVED | End to end "RPT-01 to 04: reports.view alone …"; database figures |
| 10 | Invalid ranges send nothing | NOT_TESTED_MANUALLY / OWNER_WAIVED | Component and end-to-end range tests (from > to, 367 days) |
| 11 | Other tabs; employee sort and pages | NOT_TESTED_MANUALLY / OWNER_WAIVED | End to end "RPT-04 sort and pagination"; database sort tests |
| 12 | Phone width | NOT_TESTED_MANUALLY / OWNER_WAIVED | Visual spec at 390 and 320 px (axe, no overflow) |
| 13 | Keyboard | NOT_TESTED_MANUALLY / OWNER_WAIVED | Visual spec "Stage 09 controls work from the keyboard" |
| 14 | Visual acceptance | NOT_TESTED_MANUALLY / OWNER_WAIVED | **No automated substitute** for the owner's visual judgement; 80 captures exist for inspection |

Check 8 only restores the role changed in check 6; since check 6 was not performed, it is recorded as not applicable. All 14 checks are waived; none is a manual PASS.

## 3. Decision D9-01

The owner authorized closure "based on the existing approved specifications, including D9-01, provided its implementation matches the previously approved permission and date-range rules". The agent verified the match against the tests of the final source:

| Rule | Specification | Evidence |
|---|---|---|
| OI-05 / BR-RPT-05 | Each dashboard element with its permission; unauthorized values absent | Database test of all 8 permission combinations (exact key sets); unit test that unrun queries are not called; end-to-end request capture; quick-action map test |
| OI-06 | `reports.view` alone grants the four reports with minimal employee identity | Database tests (all 25 other keys get 403; `reports.view` alone gets 200; only `id, employeeNumber, firstName, lastName`) and end to end |
| OI-15 | Reports at most 366 days inclusive; activity 7, 30, 90 | Unit, database, component, end-to-end tests: 366 accepted, 367 refused, other `days` refused |
| BR-RPT-03 | Asia/Jerusalem business dates, half-open UTC interval, correct across daylight-saving changes | Database boundary tests on both 2026 and 2027 change days |

On this basis D9-01 is recorded **APPROVED**, and OI-05, OI-06, OI-15 are marked APPROVED in the [open items register](../specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register).

## 4. Owner decision

Close Stage 09 with these exceptions; local closure commit; no push; do not start Stage 10 or 11 tonight.

## 5. Limitations of this acceptance

- No manual check was executed. The visual design of DSH-01 and RPT-01 to 04 as implemented was not inspected by the owner (check 14).
- No development data changed during Stage 09; no record was created by an acceptance check.
