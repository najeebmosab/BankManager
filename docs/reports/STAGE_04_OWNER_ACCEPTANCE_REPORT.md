# Stage 04 — owner acceptance report

Date: 2026-12-02. Branch `rebuild/v2`. Stage: 04 — Authentication and authorization.

## 1. Nature of this evidence

The results in section 2 are **owner-reported manual acceptance evidence**. The owner ran them on 2026-12-02 in Google Chrome against the real local client, API server, and MongoDB development database, signed in as the seeded development administrator. The agent did not run or observe these checks and claims no independent result for them. The agent's own runs are in section 4.

## 2. Owner manual acceptance results

All 15 agreed checks passed, as reported by the owner.

| # | Check | Owner result |
|---|---|---|
| 1 | Login page rendering | PASS |
| 2 | Invalid credentials rejection | PASS |
| 3 | Successful authentication | PASS |
| 4 | Administrator identity, role, and navigation rendering | PASS |
| 5 | Session persistence after a hard browser refresh | PASS |
| 6 | Session restoration in a new browser tab | PASS |
| 7 | Automatic logout synchronization across browser tabs | PASS |
| 8 | Protected route redirection to login | PASS |
| 9 | Return URL restoration after authentication | PASS |
| 10 | Remember Me persistence after closing and reopening Chrome | PASS |
| 11 | Forgot Password request and generic confirmation | PASS |
| 12 | Local Mail Outbox message generation | PASS |
| 13 | Successful password reset and authentication with the new password | PASS |
| 14 | Rejection of a previously consumed password reset token | PASS |
| 15 | Rejection of the old password after a successful password reset | PASS |

**Owner decision:** the owner approves the tested authentication flows and their visual presentation, and approves Stage 04 for closure with a local commit.

## 3. What this acceptance does not cover

| Not verified by this acceptance | Where it stands |
|---|---|
| The full 7-day Remember Me lifetime (check 10 covers a browser restart only) | Expiry is covered by automated tests with injected time (T-SEC-05) |
| All RBAC combinations | Only the administrator was used by hand. Automated tests cover the Stage 04 share; role and employee administration is Stage 05 |
| Employee activation by hand | Not possible before Stage 05 (no employee creation); automated tests only |
| The "Someone is signed in on this browser" screen (R3-13) | Not among the 15 checks; built under the owner's delegation, covered by automated tests, **not inspected by the owner** |
| Compromised-password screening | S4-9 `DEFERRED`; `NOT_TESTED` |
| Production readiness | **Not claimed.** Production start is refused (S4-9, no production mail transport) |
| Other browsers, screen readers, physical devices | `NOT_TESTED` |

## 4. Agent verification on the closure day

Source state: identical to the final Stage 04 source manifest `<dev-root>\tools\verify-stage04\checkpoint5\source-manifest.sha256` (476 files; `sha256sum -c` PASS; no new or missing source file except the recorded deletion of `client/src/app/session-fixture.ts`). No source file changed during closure. Evidence: `<dev-root>\tools\verify-stage04\closure`.

| Check | Result |
|---|---|
| typecheck, lint, format:check, build | PASS |
| Unit and component tests | PASS: client 589 (34 files); server 1049, 1 skipped (41 files) |
| `test:db` (real replica set) | PASS: 941 (19 files) |
| `test:e2e` (real API and database, Edge) | PASS: 37 of 37 |
| Browser batch `production-smoke` (spot check) | PASS: 18 of 18, 0 flaky |
| Other 29 browser batches | Reused: PASS on 2026-12-01 ([test matrix §2](STAGE_04_TEST_MATRIX.md#2-browser-batches)); valid because the source is byte-identical to `checkpoint5` |
| `npm audit` | PASS: 0 vulnerabilities |
| `npm audit signatures` | PASS: 502 verified registry signatures, 215 attestations |
| `npm ls --all` | PASS |
| T-SEC-18 pattern scan | PASS: 855 files, the same 12 synthetic matches as on 2026-12-01 |
| Ignore rules | `.env`, `client/.env`, `.local/` (mail outbox) ignored; no trackable `.env`, key, log, or outbox file |

The server, database, and end-to-end runs above also close the gap recorded in the test matrix: they had not been repeated after the last edit (V-2a) on 2026-12-01.

The development server and database left running after the owner's checks were stopped by the agent with the owner's permission (`npm run db:stop`, a clean shutdown). The development database and the administrator account were not changed, reset, or reseeded.

No new independent review was run: no source file changed since the final review rounds of 2026-12-01 ([security](STAGE_04_SECURITY_REVIEW.md), [code](STAGE_04_CODE_REVIEW.md)).

## 5. Exceptions carried forward unchanged

| Item | Status |
|---|---|
| S4-9 compromised-password source | `DEFERRED`; AC-SEC-02 and AC-FUN-01 `PARTIAL`; production start refused; blocks any deployment approval |
| Production mail transport | Not built; production start refused |
| Legacy credential remediation | `OWNER_ACTION_REQUIRED`; blocks any push or publication |
| Manual accessibility review (T-UI-05) | `PARTIAL` |
| Screen readers, Firefox, Safari, physical devices, compiled server, Linux, GitHub Actions | `NOT_TESTED` |
| Open Info and Low findings | As in [final closure §4](STAGE_04_FINAL_CLOSURE_REPORT.md#4-open-findings-and-limits) |
| OI-09 reading (new recovery link within 5 minutes once the earlier one was used or removed) | Implemented as OI-09 is written; not confirmed separately by the owner |
| R4-2 audit action for a session replaced at sign-in | Owner decision before Stage 10 |
| OI-26, Q-03 (and Q-04, Q-05) | Owner decisions before Stage 05 implementation |

## 6. Result

Stage 04: **CLOSED on 2026-12-02** — PASS with the recorded exceptions above, approved by the owner. Production readiness is not claimed.
