# Stage 04 — code review

Date: 2026-12-01. Independent read-only reviews of work package 8 (gate G3). Security findings are in the [security review](STAGE_04_SECURITY_REVIEW.md); this page covers architecture, behaviour, client, database, and tests. The full texts of rounds 1 and 2 are in the [WP8 review reports](../progress/STAGE_04_WP8_REVIEW_REPORTS.md).

## 1. Rounds 1 and 2

| Reviewer | Scope | Verdict | Findings |
|---|---|---|---|
| R1 | Authentication and authorization security | PASS, PASS | 1 Medium, 3 Low, 2 Info |
| R2 | Backend and business rules | PASS | 3 Low, 3 Info |
| R3 | Client, interface, accessibility | PASS, PASS | 2 Medium, 8 Low, 3 Info |
| R4 | Database security and isolation | PASS | 1 Low, 3 Info |
| R5 | Testing and quality | PASS | 3 Medium, 5 Low, 3 Info |

No Critical or High finding.

## 2. Findings outside the security table

| ID | Finding | State |
|---|---|---|
| R2-1 | Mail links and the allowed origin could differ | Fixed, re-reviewed |
| R2-2 | An outage inside a transaction answered 409 | Fixed, re-reviewed |
| R2-3 | Mail failures were logged without a reason | Fixed (see R1-6) |
| R2-4 | Unclear seed messages | Fixed, reviewed in round 3 |
| R2-5 | Documents behind the code | Fixed in the closure documents |
| R2-6 | `employees` and `auth` import each other at module level; deactivation has no caller yet | Stage 05: keep the orchestration in one owning service |
| R3-3 to R3-7, R3-11 | Sign-out feedback, unknown-address sign-out, focus after sign-in, stale notice, false "permissions changed", a comment | Fixed, re-reviewed |
| R3-8 | Unreliable announcements | Fixed, reviewed in round 3; screen readers `NOT_TESTED` |
| R3-9 | A re-sign-in discards requests in flight | Stage 05 and before financial flows |
| R3-12 | Duplicate or false sign-out failure message | Fixed, reviewed in round 3 |
| R5-1, R5-4 | Load-dependent client tests; browser failure from a network change | Fixed (worker limit; one reload) |
| R5-2, R5-3 | No secret scan; stale end-to-end run | Closed |
| R5-5 | A write-concern timeout in one end-to-end run | Diagnostic added; cause unproven; not seen again |
| R5-6 | A credential test accepted two statuses | Fixed, reviewed in round 3 |
| R5-7 | A timing-dependent end-to-end case | Open, Low: a slow machine fails it falsely, and the message now says so. A test clock for the end-to-end server would remove it |
| R5-8 | Two weak negative checks in end-to-end tests | Open, Low: the race is covered by server tests |
| R5-9 | A dialog test needed a wait; cause unproven | Open, Info: an Escape pressed before the question is ready may be ignored |
| R5-10, R5-11 | Widened timeouts; end-to-end scope and CI time limit | Open, Info; CI `NOT_TESTED` |
| R3-10, R3-13 | See the security table | Fixed |

## 3. Round 3

One reviewer, 2026-12-01 evening: the dependency update, R1-6, R2-4, R3-12, R5-6, and the new fixes for R3-13, R3-8, R3-10, and R1-5. **PASS**, no Critical, High, or Medium finding.

| ID | Severity | Finding | State |
|---|---|---|---|
| V-1 | Low | A password shown during a submission stayed shown afterwards | Fixed, tested |
| V-2 | Low | "Go to the application" lost focus | Fixed, tested |
| V-3 | Low | A test diagnostic was skipped in the likeliest case | Fixed |
| V-4 | Info | The duplicate sign-out guard was untested | Test added; it fails without the guard |
| V-5 | Info | The failure message ignored who was signed in | Fixed |
| V-6 | Info | Documents did not record R3-13 | Recorded |
| V-7 | Info | `cross-spawn` 8.0.0 is stricter than 7.1.2 | No action: no untrusted input reaches it |

Re-review of these fixes by the same reviewer: **PASS**. V-1, V-3, V-4, and V-5 resolved (V-4 and V-5 by reading). One remainder, **V-2a** (Low): focus was still lost for an employee without `dashboard.view`. Fixed by linking to the permitted landing page, with a test for it; this last fix was not re-reviewed.

Not checked by this reviewer: anything by execution; browser, focus, and screen-reader behaviour; dependencies other than the advisory; the visual comparison of the new screen.
