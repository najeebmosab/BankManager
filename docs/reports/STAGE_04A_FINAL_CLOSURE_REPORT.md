# Stage 04A — final closure report

Date: 2026-11-30. Branch `rebuild/v2`, HEAD `ad48e762ad39cc55c7199d0e9878514768d9ec11`. **Not committed, not pushed. No authentication feature exists. Stage 04 is not started.**

## 1. Result

**Stage 04A: PASS, closed with recorded exceptions.** The exceptions below are not successes.

| Exception | Status | Effect |
|---|---|---|
| Compromised-password source (S4-9) | DEFERRED; screening NOT_TESTED | Blocks any production deployment approval; not local development |
| Legacy credential exposure | OWNER_ACTION_REQUIRED | Blocks any push or publication |
| Linux and GitHub Actions | NOT_TESTED | Never run |
| Stage 04A changes | Uncommitted | A commit needs the owner's approval |

## 2. Authorization

On 2026-11-30 the owner instructed the agent to complete the remaining actions, including rotating the local development and test database credentials, as a limited exception to owner-executed rotation. Conditions: no secret file is read out or displayed; approved tools process secrets internally; no legacy or external database.

Scope used:

- The guarded blocks of the [readiness report §3](STAGE_04A_READINESS_REPORT.md#3-database-credential-rotation-owner-executes) for preflight, backup, rotation, verification, and backup removal. The verification block was extended by one line that saves the `db:verify` output.
- One additional evidence script, using the tooling's own libraries. It **read the old secrets (from the backup) and the new ones into process memory** to test them, and printed names, counts, digests, and PASS or FAIL only. It also authenticated as the internal member user with each key file and sent a ping.
- No secret value was displayed, written to evidence, or added to the repository.

The exception covered this operation only. The standing rules about secrets are unchanged.

## 3. Database remediation

| # | Step | Status | Evidence |
|---|---|---|---|
| 1 | Preflight | PASS | `Preflight passed.`; both instances stopped; no `mongod`, listener, or overriding variable |
| 2 | Protected backup | PASS | 379 files, each matching its source by SHA-256; access limited to the owner's account |
| 3 | Rotate development | PASS | Application, maintenance, and administrator passwords and key file replaced; left stopped |
| 4 | Rotate test | PASS | As above |
| 5 | Server checks, both instances | PASS | 10 of 10 each: version 8.0.38, `rs0`, writable primary, loopback only, port, database, authorization enabled, unauthenticated read refused, nine collections, no schema problem |
| 5 | Data and access unchanged by rotation | PASS | Documents, validators, indexes, users, roles, and privileges identical before and after |
| 6 | Old credentials refused | PASS | Each instance: three old passwords and the old key file refused with authentication failed; the new ones accepted |
| 7 | `npm run test:db` | PASS | 704 tests, 12 files |
| 8 | `npm run test:e2e` (Edge) | PASS | 7 tests |
| 9 | Fixes and re-tests | NOT_APPLICABLE | No database or end-to-end failure |
| 10 | Instances stopped | PASS | Both `stopped`; no `mongod` process |
| 11 | Sensitive backup removed | PASS | After steps 5 to 8 and the saved evidence. Deletion is not secure erasure |

Limits of this proof:

- Before and after digests cover the two project databases. The test database was empty; development held 32 reference documents. The user list showed exactly the three expected users per instance; custom roles in other databases were not enumerated.
- The comparison was captured before the test runs.
- No positive control shows that the old values worked immediately before rotation.
- The console output of steps 1 to 4, 10, and 11 (preflight, backup check, rotation, stops, backup removal) was observed in the session and **not saved** to a file. Saved: server checks, integrity digests, the old-credential run, and test logs.
- Actual order: the old-credential check was first run right after step 5, then repeated with saved output, adding the old key file, after the database, end-to-end, and browser tests. The backup existed until then.

## 4. Quality gates

All run on 2026-11-30 on Node.js 24.22.3 and npm 11.19.1, one at a time. No earlier result is reused. No test was disabled or relaxed. Run order: database and end-to-end tests first, then `npm ci` and the remaining gates, so the first two used the earlier installation of the same lockfile.

| Gate | Status | Result |
|---|---|---|
| `npm ci` | PASS | `package-lock.json` unchanged, SHA-256 `242287cdb88ffde9b44123678c1bed78a70dc5a3fefed98cdee25c3829f5b246` |
| `npm ls --all` (dependency integrity) | PASS | Exit 0; only unmet **optional** dependencies listed |
| `npm audit` | PASS | 0 known vulnerabilities |
| `npm audit signatures` | PASS | 502 signatures, 215 attestations |
| `npm run typecheck` | PASS | |
| `npm run lint` | PASS | No warning allowed |
| `npm run format:check` | PASS | Repeated after the last edit (`gate-format-check-final.log`). Markdown is excluded by `.prettierignore` |
| Client tests | PASS | 391 (27 files) |
| Server tests without a database | PASS | 383 (21 files); repeated with the same result after the last edit to `.env.example` |
| Documentation links and secret patterns | PASS | 253 relative links and anchors, none broken; no secret-like value in the 43 changed or new files (pattern search, not a complete secret scan) |
| Database integration tests | PASS | 704 (12 files) |
| End-to-end tests | PASS | 7 |
| Browser tests (`test:ui`, 12 batches) | PASS | 483 runs, 472 unique tests; 0 failed, 0 flaky, 0 skipped |
| `npm run build` | PASS | Client and server |

`npm ci` reports three packages with install scripts (`@scarf/scarf`, `bcrypt`, `esbuild`); this was recorded earlier. Scarf analytics stay disabled by `scarfSettings`.

The browser total includes 97 capture tests, which only prove that each state can be reached (no visual assertion), one warm-up step, and 5 smoke tests that repeat end-to-end tests; the totals of different suites are not distinct tests. The browser suite runs locally only: the CI workflow has no `test:ui` job.

NOT_TESTED: Linux, GitHub Actions and its seed-repeat step, Playwright Chromium (the CI browser), other browsers, physical devices, screen readers, visual comparison of the captures, starting the compiled server, `npm run dev` with the API and its database. Outdated-runtime scenarios on a real Node.js 24.8.0 were not repeated (last run 2026-11-29).

## 5. Decisions

Changes made by the whole stage, earlier sessions included: the isolated Node.js 24.22.3 runtime and its enforcement; five authentication packages installed and not yet used, with the `ajv` override that fixes `npm ls` ([dependency record](STAGE_04A_DEPENDENCY_PROPOSAL.md)); two test files; documentation.


| Decision | State |
|---|---|
| OI-02, 03, 08, 09, 13, 18, 20, 23; Q-09, Q-10 | APPROVED |
| S4-1 to S4-8, S4-10 to S4-14 | APPROVED. S4-6: a non-empty non-JSON body is refused with 400 `MALFORMED_REQUEST` |
| S4-9 | DEFERRED, with the interim policy: rules-only mode explicitly in development and test; synthetic index in tests; production fails closed; no coverage claim |

Recorded in the [decision register](../progress/STAGE_04_DECISION_REGISTER.md). Specifications updated: 03, 06, 09, 10, 11, ADR-008 to 010, design approval status, and `.env.example`. Approval is not implementation.

No list of common passwords is in use either: none has been approved. The common-password part of BR-AUTH-06 is therefore **not met**. A vetted common-password list can be proposed separately.

## 6. Independent review

Read-only agents that did not do the work. The main agent applied the fixes and verified the claims it relied on.

| Reviewer | Critical | High | Result |
|---|---|---|---|
| Database security | 0 | 0 | No leak or rotation failure found. Evidence gaps fixed before the backup was removed: saved old-credential output and old key file refusal |
| Authentication security | 0 | 0 | Approvals recorded faithfully. Spec and register clarified (empty approved-source list; interim wording open); the rest became plan constraints C1 to C9 |
| Testing and QA | 0 | 0 | Every test number matched the logs. Two report defects and the limits in §4 fixed |
| Architecture and documentation | 0 | 1 | A plan constraint added during this closure contradicted the approved middleware order of 06 §3. Fixed: the approved order stands; changing it is [owner decision D1](../progress/STAGE_04_PLAN.md#open-owner-decisions). Stale statements, banners, and plan inconsistencies fixed |

**No unresolved Critical or High finding.** The fixes to the High finding and to later documentation were checked by the main agent, not re-reviewed by an agent. An earlier [review of 2026-11-30](STAGE_04A_INDEPENDENT_REVIEW.md) covered the runtime and dependency changes.

Accepted or recorded, not changed: another local account could alter tooling files through the folder permissions (§7); `db:verify` reports an unreadable user list as "not listed"; the rotation test counts any error as a refusal; the runtime test does not compare the npm version in `devEngines` with `engines`; non-browser gate logs record no exit code (the exit codes were observed in the session).

## 7. Remaining risks and open items

| Item | State |
|---|---|
| Owner decisions [D1 to D4](../progress/STAGE_04_PLAN.md#open-owner-decisions): rate-limit order, forgot-password errors, seed rule, interim password wording | OWNER_ACTION_REQUIRED during Stage 04 |
| `<dev-root>`, including the repository, the MongoDB binaries, and the database home, grants `Authenticated Users: Modify`. The `secrets`, `logs`, and instance folders are restricted to the owner | Residual risk if other accounts or untrusted services exist. Changing system permissions needs approval |
| No production blocklist source | Production start impossible by design |
| In-memory rate limits; one instance (planned) | Accepted limit |
| Runtime enforcement does not cover every entry point, including the server itself; outdated global Node.js remains installed | Accepted limit ([runtime report §3](STAGE_04A_RUNTIME_VERIFICATION.md#3-runtime-enforcement)) |
| `bcrypt` without provenance attestation; `jose` one maintainer; `ip-address` held by the lockfile | Re-check on the Stage 04 start day |
| `ajv` override | Remove when [npm/cli#10086](https://github.com/npm/cli/issues/10086) is fixed |
| Legacy credential exposure | OWNER_ACTION_REQUIRED |
| Financial safety change on `TXN-03` and dialogs; ADR-014; D-07, D-08, D-12; Q-11, Q-12 | Open; before Stage 08 |

## 8. Repository

All changes are in the working tree; nothing staged, committed, stashed, pushed, merged, or rebased. No dependency or global software changed during the closure session. No project data was deleted; the only deletion was the rotation backup created in this closure. Application source under `client/src` and `server/src` changed only by the two Stage 04A test files.

## 9. Evidence

Local, untracked: `<dev-root>\tools\verify-stage04a-closure\` (gate logs, browser results, rotation checks, `old-credentials.log`, integrity digests, evidence scripts). It contains no secret value. Earlier evidence: `<dev-root>\tools\verify-stage04a-final\`.

## 10. Next

Stage 04 [implementation plan](../progress/STAGE_04_PLAN.md) is final and awaits the owner's approval and start instruction.
