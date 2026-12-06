# Stage 05 — owner acceptance report

Date: 2026-12-03. Branch `rebuild/v2`. Stage: 05 — Employees, roles, and permissions.

## 1. Nature of this evidence

The results in section 2 are **owner-reported manual acceptance evidence**. The owner ran them on 2026-12-03 against the real local client, API server, and MongoDB development database, following the [Stage 05 report §5](STAGE_05_REPORT.md#5-manual-acceptance-instructions-owner). The agent did not run or observe these checks and claims no independent result for them. The agent's own runs are in section 5.

## 2. Owner manual acceptance results

All 16 agreed checks passed, as reported by the owner.

| # | Check | Owner result |
|---|---|---|
| 1 | Employees list | PASS |
| 2 | Create role and validation | PASS |
| 3 | Add employee | PASS |
| 4 | Employee activation and sign-in | PASS |
| 5 | Dynamic permission updates | PASS |
| 6 | Edit employee | PASS |
| 7 | Change employee role | PASS |
| 8 | Deactivate and reactivate employee | PASS |
| 9 | Self-account protection | PASS |
| 10 | Protected system role | PASS |
| 11 | Role deletion protection | PASS |
| 12 | Case-insensitive duplicate role validation | PASS |
| 13 | Permission matrix | PASS |
| 14 | Read-only permissions | PASS |
| 15 | Responsive design | PASS (10 of 10 checklist items) |
| 16 | Keyboard accessibility | PASS (8 of 8 checklist items) |

**Manual acceptance: 16 of 16 PASS.**

**Owner decision:** the owner approves the Stage 05 implementation, functionality, UI/UX, and responsive design without further cosmetic changes, and approves Stage 05 for closure with a local commit.

## 3. Owner-reported observations

These are observations the owner reported during the checks. They are **not** independently executed agent tests.

| Observation | Reading |
|---|---|
| Sign-in rate limiting was triggered by repeated sign-in attempts | The Stage 04 sign-in limiter (BR-AUTH) acting as designed; no Stage 05 change |
| Password recovery succeeded | Stage 04 recovery flow (API-06 to API-08) through the development outbox |
| Sign-in succeeded after waiting | The limiter window elapsed, as designed |
| The first duplicate-role attempt used "teller" while the existing role is "Bank Teller", so it was not a duplicate. Repeating with "bank teller" was refused as a duplicate | Check 12 passed on the corrected input. Uniqueness is case-insensitive on the whole name, not on a part of it |

## 4. Visual decisions

The owner accepted the three open copy and crumb deviations as implemented ([visual comparison](STAGE_05_VISUAL_COMPARISON.md), [decision register](../progress/STAGE_05_DECISION_REGISTER.md#closure-decisions-owner-2026-12-03)). No UI, component, style, breadcrumb, or business logic was changed for them.

| ID | Deviation | Decision |
|---|---|---|
| V9 | ROL-02 crumb shows "Roles & Permissions / Role details", not the role name | ACCEPTED AS IMPLEMENTED |
| V10 | "View only" with a neutral explanation replaces "Read-only for your role" | ACCEPTED AS IMPLEMENTED |
| V11 | The EMP-02 (activation status) crumb shows "Employees" | ACCEPTED AS IMPLEMENTED |

## 5. Agent verification on the closure day

Source state: no file outside the documentation changed after the final regression of 2026-12-03 started (`<dev-root>\tools\verify-stage05\final3`, first gate 10:28). The last code file changes were at 10:28:07 (client test) and 10:37:10 (database test); each suite that covers them ran after that time. A SHA-256 manifest of every trackable file was taken before the closure gates and compared again before the commit. Closure evidence: `<dev-root>\tools\verify-stage05\closure`.

| Check | Result | Run |
|---|---|---|
| typecheck | PASS | **Fresh** (closure) |
| lint | PASS. Three batches (`client`, `server`, the rest) with the same configuration and the files of `eslint .`, as in the final regression | **Fresh** |
| format:check | PASS | **Fresh** |
| build | PASS | **Fresh** |
| `npm audit` | PASS: 0 vulnerabilities | **Fresh** |
| `npm audit signatures` | PASS: 502 verified registry signatures, 215 attestations | **Fresh** |
| `npm ls --all` | PASS | **Fresh** |
| `package.json` files and lockfile | Unchanged against `4452366` | **Fresh** |
| T-SEC-18 pattern scan | PASS: 920 text files (one more than in the final regression: the Stage 05 report written after it), the same 12 synthetic matches | **Fresh** |
| Ignore rules | `.env`, `.local/` (mail outbox), `dist/`, `test-results/`, `.claude/settings.local.json` ignored; none tracked | **Fresh** |
| Changed-code scan | No focused or skipped test, debug output, `any`, or new lint or type suppression in the 78 changed code files | **Fresh** |
| Client unit and component tests | PASS: 692 (39 files) | **Reused** from `final3` (10:30); no client file changed afterwards |
| Server unit tests | PASS: 1084, 1 skipped (non-Windows `file-mail`) | **Reused** from `final3` (10:32); no server source changed afterwards |
| `test:db` (real replica set, including concurrency) | PASS: 1000 (22 files) | **Reused** from `final3` (10:37:42, after the last database test edit) |
| `test:e2e` (real client, API, database; Edge) | PASS: 43 of 43, 43 axe scans with 0 blocking violations | **Reused** from `final3` (10:54 to 11:02) |

The reused suites were **not** run again on the closure day. Their reuse rests on the source being unchanged since they ran.

Two process notes:

- The `lint` rest batch first failed with one warning because the agent passed `runtime-guard.d.mts`, a file that `eslint .` does not lint. This was a mistake in the batch command, not a product finding. The rerun without that file passed.
- The `client` batch reached 332 MB free for one sample. The 450 MB monitor threshold was not crossed for three samples in a row, so the run was not stopped.

No new independent review was run. No source file changed since the re-review of the final corrections ([code review §5](STAGE_05_CODE_REVIEW.md#5-final-corrections-and-independent-re-review-2026-12-03)).

## 6. Development data and processes

- The development database and the administrator account were not reset, reseeded, or changed by the agent. The synthetic employees and roles the owner created remain.
- The development database was stopped cleanly with `npm run db:stop` ("development (127.0.0.1:27117): stopped").
- The `npm run dev` processes (ports 5173 and 3000) were started from the owner's own window. Windows refused to let the agent stop them ("Access is denied"). They stay running until the owner presses Ctrl+C in that window. No other process was touched.
- No password, activation link, reset token, or outbox content is recorded in this report or in Git.

## 7. What this acceptance does not cover

| Not verified | Where it stands |
|---|---|
| Every RBAC combination by hand | Automated: `test:db` (1000) and the route walker cover the permission matrix of API-28 to API-39 |
| `LAST_ADMINISTRATOR` by hand | Reachable only through concurrent requests; covered by T-CON-03 in `test:db` |
| Screen readers, Firefox, Safari, physical devices | `NOT_TESTED` |
| Manual accessibility audit | `PARTIAL` (automated axe checks and the owner's keyboard check only) |
| Compromised-password screening | S4-9 `DEFERRED`; `NOT_TESTED` |
| Production readiness | **Not claimed** |

## 8. Result

Stage 05: **CLOSED on 2026-12-03 — PASS with recorded exceptions**, approved by the owner. Details: [final closure report](STAGE_05_FINAL_CLOSURE_REPORT.md).
