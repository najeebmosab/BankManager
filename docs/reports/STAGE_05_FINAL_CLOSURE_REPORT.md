# Stage 05 — final closure report

Date: 2026-12-03. Branch `rebuild/v2`. **Not pushed. Stage 06 is not started.**

## 1. Result

**Stage 05 — Employees, roles, and permissions: CLOSED on 2026-12-03 — PASS with recorded exceptions**, approved by the owner after 16 of 16 manual acceptance checks ([owner acceptance](STAGE_05_OWNER_ACCEPTANCE_REPORT.md)). The exceptions below are not successes. Production readiness is not claimed.

| Exception | Status | Effect |
|---|---|---|
| Compromised-password source (S4-9) | `DEFERRED`; screening `NOT_TESTED` | AC-SEC-02 and AC-FUN-01 stay `PARTIAL`; production start is refused; blocks any deployment approval |
| Production mail transport | Not built | Activation and recovery messages reach the development outbox only; production start is refused |
| Legacy credential remediation | `OWNER_ACTION_REQUIRED` | Blocks any push or publication. The owner postponed GitHub publication until the whole project is complete and the blockers are resolved |
| Screen readers, Firefox, Safari, physical devices, compiled server, Linux, GitHub Actions | `NOT_TESTED` | |
| Manual accessibility audit (T-UI-05) | `PARTIAL` | Automated checks and the owner's keyboard check only |
| Accepted Low and Info findings | Recorded | G3-3, G3-6, R-F1 to R-F4, Q-I1 to Q-I5, I-13 ([code review](STAGE_05_CODE_REVIEW.md)) |
| Unknown permission keys (C-02, C-03) | Recorded limit | The edit dialog warns and blocks the edit; ROL-02 shows no warning (Q-I3). Reachable only with a client older than the server |

## 2. Scope delivered

[Stage 05 report §1](STAGE_05_REPORT.md#1-delivered): API-28 to API-39 with server-side authorization, audit, and transactions; EMP-01, EMP-02, EMP-D0 to EMP-D5, ROL-01 to ROL-03, and ROL-D1 to ROL-D3 on the approved design system. Owner decisions OI-26 a, Q-03 a, Q-04 a, Q-05 b, `allowedActions`, P5-01 a, and C-01 to C-05 are implemented ([decision register](../progress/STAGE_05_DECISION_REGISTER.md)).

## 3. Verification

| Evidence | Result |
|---|---|
| Gates G1, G2, G3 and the re-review of the final corrections | PASS; no Critical, High, or open Medium finding ([security](STAGE_05_SECURITY_REVIEW.md), [code](STAGE_05_CODE_REVIEW.md), [visual](STAGE_05_VISUAL_COMPARISON.md)) |
| Final regression (`<dev-root>\tools\verify-stage05\final3`) | typecheck, lint, format, build PASS; client 692; server 1084, 1 skipped; `test:db` 1000; `test:e2e` 43 of 43; audit 0; signatures 502; T-SEC-18 PASS ([report §3](STAGE_05_REPORT.md#3-final-regression)) |
| Closure checks (`<dev-root>\tools\verify-stage05\closure`) | Freshly run and PASS: typecheck, lint, format, build, `npm audit`, signatures, `npm ls --all`, T-SEC-18 (920 files, the same 12 synthetic matches), ignore rules ([owner acceptance §5](STAGE_05_OWNER_ACCEPTANCE_REPORT.md#5-agent-verification-on-the-closure-day)) |
| Test suites at closure | **Reused**, not run again: client 692, server 1084 (1 skipped), database 1000, end to end 43. No source file changed after they ran |
| Owner manual acceptance | 16 of 16 PASS (owner-reported) |

Test totals, distinguished:

| Suite | Passed | Skipped | Failed | Run |
|---|---|---|---|---|
| Client unit and component | 692 | 0 | 0 | Final regression, reused at closure |
| Server unit | 1084 | 1 (non-Windows `file-mail`) | 0 | Final regression, reused at closure |
| Database (real replica set) | 1000 | 0 | 0 | Final regression (second run; the first run's 3 test-code failures were corrected), reused at closure |
| End to end (Edge) | 43 | 0 | 0 | Final regression, reused at closure |

## 4. Acceptance criteria

Recorded in [13 §10](../specifications/13_ACCEPTANCE_CRITERIA.md#10-recorded-results):

| Criterion | Status |
|---|---|
| AC-FUN-02 (employees) | PASS |
| AC-FUN-03 (roles and permissions; Stage 04 and 05 shares) | PASS |
| AC-SEC-05 No privilege escalation | PASS |
| AC-SEC-06 Administrator always remains | PASS |
| AC-SEC-03, AC-SEC-04 | PASS for the Stage 05 share; repeat through Stage 10 |
| AC-SEC-02, AC-FUN-01 | `PARTIAL` (S4-9) |
| AC-UI-02, AC-UI-03, AC-A11Y-01, 02 | Stage 05 pages pass the automated checks and the owner's checks; the criteria stay `PARTIAL` as at Stage 03B |
| T-SEC-27 (OI-27, immutable email; no secret in responses) | PASS for the employee administration APIs |

## 5. Development data and processes

The development database and the administrator account are preserved, including the owner's synthetic acceptance data. The database was stopped cleanly. The owner's `npm run dev` window could not be stopped by the agent (access denied); the owner stops it with Ctrl+C. Details: [owner acceptance §6](STAGE_05_OWNER_ACCEPTANCE_REPORT.md#6-development-data-and-processes).

## 6. For the owner

| # | Action | When |
|---|---|---|
| 1 | ~~Manual acceptance; decide V9, V10, V11~~ | **Done 2026-12-03**: 16 of 16 PASS; V9 to V11 accepted as implemented |
| 2 | Approve the Stage 06 plan and its decisions (`docs/progress/STAGE_06_PLAN.md`, written after the closure commit) | Before Stage 06 |
| 3 | Confirm the OI-09 reading of the recovery cooldown | Open |
| 4 | Decide the compromised-password source (S4-9) | Before any deployment |
| 5 | Confirm the legacy credential remediation | Before any push or publication |
| 6 | R4-2 audit action; ADR-014 and the Stage 08 items | Before Stages 10 and 08 |

## 7. Closure

| Item | Result |
|---|---|
| Owner manual acceptance | 16 of 16 PASS, owner-reported |
| Visual decisions | V9, V10, V11 ACCEPTED AS IMPLEMENTED; no change made |
| Closure checks | PASS (section 3) |
| Development database and administrator | Preserved; not reset or reseeded |
| Exceptions | All of section 1 carried forward |
| Local commit | Authorized by the owner; the hash is recorded in [project status](../progress/PROJECT_STATUS.md) after the commit, because a commit cannot contain its own hash |
| Push, merge, rebase, deployment | Not done; not authorized. Publication postponed by the owner until the project is complete |

**Stage 05 is CLOSED.** Stage 06 is not started; its plan awaits the owner's approval.
