# Project Status

Last updated: 2026-12-03

## Current state

- **Latest (2026-12-03, Stage 06 authorization), supersedes every line below: Stage 06 is IN PROGRESS.** The owner approved the [Stage 06 plan](STAGE_06_PLAN.md) and decided S6-01 (a), S6-02 (a, OI-07 verified without conflict), S6-03 (a), S6-04 (a), S6-05 (b), S6-06 (a), S6-07 (confirmed) ([decision register](STAGE_06_DECISION_REGISTER.md)); specifications updated. Work packages 0 to 7 are authorized; progress is in the [Stage 06 checkpoint](STAGE_06_SESSION_CHECKPOINT.md). No push; Stage 06 is not closed or committed without the owner's manual acceptance; Stage 07 not started.
- **Latest (2026-12-03, closure), supersedes every line below: Stage 05 is CLOSED — PASS with recorded exceptions.** The owner reported 16 of 16 manual acceptance checks PASS, approved the implementation, UI/UX, and responsive design, and accepted V9, V10, V11 as implemented ([owner acceptance](../reports/STAGE_05_OWNER_ACCEPTANCE_REPORT.md), [final closure](../reports/STAGE_05_FINAL_CLOSURE_REPORT.md)). Closure checks run fresh (`C:\Dev\tools\verify-stage05\closure`): typecheck, lint, format, build, audit 0, signatures 502, `npm ls`, T-SEC-18 PASS. Suites reused from the final regression on the unchanged source: client 692, server 1084 (1 skip), database 1000, end to end 43. Development data and the administrator preserved. Local commit `35e84c6066523e65162710cb2765f130c3bc8f28` (`feat: complete employee, role, and permission administration with owner acceptance`; parent `4452366`; 95 files, 9,800 insertions, 79 deletions), authorized by the owner; **not pushed**: the owner postponed publication until the project is complete. Exceptions unchanged (S4-9 deferred, no production mail, legacy credential remediation open, `NOT_TESTED` platforms); production readiness not claimed. Stage 06 not started; planning only.
- **Earlier (2026-12-03, final corrections): Stage 05 implementation complete, awaiting the owner's manual acceptance.** Owner decisions P5-01 (a) and C-01 to C-05 implemented; independent re-review: security PASS, QA PASS with minor findings (all addressed). Final regression (`C:\Dev\tools\verify-stage05\final3`, one gate at a time, memory-monitored): typecheck, lint, format, build PASS; client 692; server 1084 (1 skip); `test:db` 1000; `test:e2e` 43 of 43; audit 0; signatures 502; T-SEC-18 PASS. Report and manual acceptance instructions: [Stage 05 report](../reports/STAGE_05_REPORT.md). Not closed, not committed, not pushed; Stage 06 not started. Exceptions unchanged (S4-9 deferred, no production mail, legacy credential remediation open).
- **Earlier (2026-12-03): Stage 05 is IN PROGRESS.** The owner approved the [Stage 05 plan](STAGE_05_PLAN.md) and decided OI-26 (a), Q-03 (a), Q-04 (a), Q-05 (b), and `allowedActions` (server-computed, display-only) ([decision register](STAGE_05_DECISION_REGISTER.md)); specifications updated. Work packages 0 to 8 are authorized; progress is in the [Stage 05 checkpoint](STAGE_05_SESSION_CHECKPOINT.md). No push; Stage 05 is not closed or committed without the owner's manual acceptance.
- **Paused (2026-12-02, session handoff):** the owner stopped all project work. Stage 04 closed and committed (`08bc653`, not pushed); Stage 05 not started. No project process running; development data and the administrator account preserved. Resume only on the owner's explicit instruction, following the [session handoff](SESSION_HANDOFF_2026-12-02.md).
- **Latest (2026-12-02), supersedes every Stage 04 line below: Stage 04 is CLOSED.** The owner reported 15 of 15 manual acceptance checks PASS (Chrome, real client, API, development database, seeded administrator) and approved the stage. Closure regression on the unchanged source: typecheck, lint, format, build, 589 client, 1049 server (1 skip), 941 database, 37 end-to-end, browser `production-smoke` PASS; audit 0, signatures 502, secret scan PASS. All exceptions remain (S4-9 deferred, no production mail, legacy credential remediation open, `NOT_TESTED` platforms); production readiness not claimed. Local commit `08bc653c8a1c8671eaabb7b475eb4bbec71b22d0` (`feat: complete authentication and authorization with owner acceptance`), authorized by the owner; not pushed ([owner acceptance](../reports/STAGE_04_OWNER_ACCEPTANCE_REPORT.md)). Stage 05 not started; its [plan](STAGE_05_PLAN.md) (PROPOSED, written after that commit, uncommitted) waits for approval.
- **Latest (2026-12-01, evening), supersedes every Stage 04 line below:** work packages 0 to 8 complete; **Stage 04 is waiting for the owner's approval** (PASS with recorded exceptions: S4-9 deferred, no production mail, screen readers and other platforms `NOT_TESTED`). Final results: 589 client, 1049 server (1 skip), 941 database, 37 end-to-end tests and 30 browser batches PASS. The development environment is prepared; the owner creates the administrator. All work uncommitted. [Closure report](../reports/STAGE_04_FINAL_CLOSURE_REPORT.md).
- **Latest (2026-12-01, about 16:00), supersedes every Stage 04 line below:** stopped by the owner. WP0–7 PASS, WP8 PARTIAL. Five independent reviews PASS with no Critical or High; fixes applied. Final regression on the current source: type check, lint, format, build, 580 client, 1048 server (1 skip), 941 database, 36 end-to-end, 28 of 30 browser batches PASS; `touch-390`, `touch-820` NOT_TESTED; dependency checks and secret scan to be repeated. Run preparation and closure documents not done. All work uncommitted ([checkpoint §000-A](STAGE_04_SESSION_CHECKPOINT.md), [review reports](STAGE_04_WP8_REVIEW_REPORTS.md)).
- **Earlier (2026-12-01, morning):** WP0–7 PASS (G1, G2), WP8 NOT_STARTED: it waits for the owner's approval to resume. All work uncommitted ([checkpoint §000](STAGE_04_SESSION_CHECKPOINT.md), [visual comparison](../reports/STAGE_04_VISUAL_COMPARISON.md)). M-1 awaits the owner; N-1 awaits re-review.
- **Latest (2026-11-30 about 22:15), supersedes the Stage 04 "current work" and "last verification" lines below:** paused again by the owner. WP0–6 PASS, WP7 PARTIAL, WP8 NOT_STARTED. Final gates on the current source are NOT_TESTED. All work uncommitted ([checkpoint §00](STAGE_04_SESSION_CHECKPOINT.md), [resume plan](STAGE_04_RESUME_PLAN.md)). M-1 awaits the owner; N-1 awaits re-review.

- **2026-11-30, Stage 04 started** (owner's start instruction; D1 to D4 approved; local commit `db33776` closes Stage 04A, not pushed). [Implementation design](STAGE_04_IMPLEMENTATION_DESIGN.md) written. Work package 0 is PASS: type check, lint, format check, build, 391 client and 383 server tests, 704 database tests, 7 end-to-end tests, and 483 browser runs in 12 batches, no failed, flaky, or skipped run (capture batches make no visual assertion). The first background run was stopped by the harness for low system memory during batch 8d; batches 8d and 8e were completed afterwards in the foreground (lowest free memory 487 MB). Newest Node.js 24.x is still 24.22.3; audit and signatures clean; bcrypt cost 12 measured at about 268 ms. No authentication code yet. Evidence: `C:\Dev\tools\verify-stage04\baseline`.
- **2026-11-30, Stage 04A closed** ([final closure](../reports/STAGE_04A_FINAL_CLOSURE_REPORT.md)): local database credentials rotated and verified; 391 client, 383 server, 704 database, 7 end-to-end, and 472 unique browser tests, type check, lint, format check, build, dependency integrity, and audits PASS. S4-9 DEFERRED (blocks production deployment). Committed locally as `db33776`; not pushed.

- **Last closed stage:** 05 — employees, roles, and permissions, closed on 2026-12-03 (see the first line).
- **Earlier:** 04 — authentication and authorization, closed on 2026-12-02. Local commit `08bc653`; not pushed.
- **Earlier:** 04A — security and implementation readiness, closed on 2026-11-30 ([final closure](../reports/STAGE_04A_FINAL_CLOSURE_REPORT.md)). Local commit `db33776`; not pushed.
- **Earlier:** Stage 03B — production design system and application shell, closed on 2026-11-29 with the owner's visual approval ([final closure](../reports/STAGE_03B_FINAL_CLOSURE.md)). Accessibility criteria stay PARTIAL. Local commit; not pushed.
- **Earlier:** Stage 02 — Database foundation, closed on 2026-11-28 ([final closure](../reports/STAGE_02_FINAL_CLOSURE.md), [stage report](../reports/STAGE_02_REPORT.md)).
- **Design:** the owner approved the visual design on 2026-11-28 as inspected in package 0.1.0; the 0.2.0 financial safety change is not yet approved ([final closure](../reports/STAGE_03_FINAL_CLOSURE.md), [approval status](../design/DESIGN_APPROVAL_STATUS.md)). Stage 03 against its original plan is PARTIAL. A later financial safety change awaits the owner's inspection. Local commit; not pushed.
- **Current work:** Stage 04 **paused** by the owner on 2026-11-30 in work package 6 ([checkpoint](STAGE_04_SESSION_CHECKPOINT.md), [resume plan](STAGE_04_RESUME_PLAN.md)). Packages 0 to 4 PASS; package 5 (gate G1) PASS after fixing one High finding ([interim security review](../reports/STAGE_04_SECURITY_REVIEW.md)); package 6 PARTIAL (session and routing implemented, not yet verified by the main agent; sign-in and password pages are placeholders); packages 7 and 8 not started. All work uncommitted. The stop was repeated and the checkpoint re-verified at about 18:08 (source unchanged, no project process running; no test run).
- **Application code:** the Stage 03B client and database foundation, plus (uncommitted) the authentication and authorization server (API-01 to 08), audit writer, development mail adapter and administrator seed, and the client session layer. No production sign-in pages yet; no business service.
- **Last verification (2026-11-30):** server, by the main agent: type check, lint, format check, 1018 server tests (1 non-Windows skip), 940 database tests PASS. Client, reported by its agent only: 530 tests, build, 8 end-to-end tests, browser specs PASS (shell and keyboard stale). Screen readers, other browsers, physical devices, the compiled server, Linux, and GitHub Actions are NOT_TESTED.

## Stage 02 decisions

OI-01, 04, 10, 12, 21, 22, 24, 27, the MongoDB environment ([ADR-011](../decisions/ADR-011-mongodb-environment-selection.md)), and retaining the refusal of compressed request bodies are APPROVED ([report §3](../reports/STAGE_02_REPORT.md#3-approved-decisions)).

## Owner decisions of 2026-11-27

| Decision | State |
|---|---|
| Create the local Stage 01 checkpoint | APPROVED |
| Push to GitHub | Not authorized |
| Keep using Node.js 24.8.0 temporarily | Superseded on 2026-11-29 (Stage 04A): that release is now refused. Then APPROVED. **The security risks are not resolved** ([closure report §5](../reports/STAGE_01_CLOSURE_REPORT.md#5-nodejs-security-assessment)) |
| Isolated Node.js 24.22.3 runtime | DEFERRED on that date; **approved and installed on 2026-11-29** (Stage 04A) |
| Change global Node.js, npm, PATH, or other projects | Not authorized |
| Refusal of compressed request bodies | APPROVED to retain (Stage 02 instruction) |

The refusal of compressed request bodies mitigates one advisory path (Brotli decompression of API request bodies) only.

## Stages

| Stage | Name | Status |
|---|---|---|
| 00A | Read-only discovery | PASS (static only) |
| 00B | Repository preparation and documentation | PASS (documentation and repository only) |
| 01 | Project foundation and closure | PASS (local verification); GitHub Actions NOT_TESTED |
| 02 | Database foundation | PASS (local verification), closed 2026-11-28; GitHub Actions NOT_TESTED |
| 03 | Design (production shell of the plan deferred) | PARTIAL: design visually approved and closed 2026-11-28; production part moved to 03B |
| 03B | Production design system and application shell | PASS (local verification) with PARTIAL accessibility and performance criteria; closed 2026-11-29; GitHub Actions NOT_TESTED |
| 04A | Security and implementation readiness | PASS with recorded exceptions, closed 2026-11-30; S4-9 DEFERRED; GitHub Actions NOT_TESTED ([closure](../reports/STAGE_04A_FINAL_CLOSURE_REPORT.md)) |
| 04 | Authentication and authorization | PASS with recorded exceptions, closed 2026-12-02 with the owner's approval; S4-9 DEFERRED; GitHub Actions NOT_TESTED ([closure](../reports/STAGE_04_FINAL_CLOSURE_REPORT.md), [owner acceptance](../reports/STAGE_04_OWNER_ACCEPTANCE_REPORT.md)) |
| 05 | Employees, roles, and permissions | PASS with recorded exceptions, closed 2026-12-03 with the owner's approval (16 of 16 manual checks); S4-9 DEFERRED; GitHub Actions NOT_TESTED ([closure](../reports/STAGE_05_FINAL_CLOSURE_REPORT.md), [owner acceptance](../reports/STAGE_05_OWNER_ACCEPTANCE_REPORT.md)) |
| 06 | Customer management | IN PROGRESS: [plan](STAGE_06_PLAN.md) and decisions approved 2026-12-03 ([register](STAGE_06_DECISION_REGISTER.md), [checkpoint](STAGE_06_SESSION_CHECKPOINT.md)) |
| 07–11 | See [development plan](../specifications/12_DEVELOPMENT_PLAN.md) | Not started |

## Repository

- Workspace: `C:\Dev\BankManager`; branch `rebuild/v2` with independent history; previous commit `8c26b86` (Stage 00B), followed by the Stage 01 checkpoint, the Stage 02 commit, the design commits, and the Stage 03B commit ([Git checkpoint](../reports/GIT_CHECKPOINT_REPORT.md)); `origin` configured, **never fetched or pushed**. Do not fetch legacy branches ([ADR-004](../decisions/ADR-004-independent-rebuild-history.md)).
- Legacy: preserved in the original local clone, branches unchanged, local tags `legacy/v1-master` → `20d5077ec67935e20f069e5c2c68eccd9da47411`, `legacy/v1-refactor` → `212c47fc2362b38e8125d3f1acec5b93ea123eb1`. Do not modify it.

## Environment

- Project runtime (enforced): Node.js 24.22.3, npm 11.19.1 at `C:\Dev\tools\node-v24.22.3-win-x64`, activated per terminal with `. C:\Dev\tools\use-bankmanager-node.ps1`. The global Node.js 24.8.0 and npm 11.2.0 are unchanged and not to be used for this project. Windows 11. End-to-end tests run locally with `PLAYWRIGHT_CHANNEL=msedge`; Playwright Chromium 1.65.1 is not installed locally. `npm run test:ui` uses installed Edge; on this 8 GB computer, run it in spec batches.

- MongoDB 8.0.38 and mongosh 2.14.3 under `C:\Dev\tools`; data and secrets under `C:\Dev\data\bankmanager` ([local setup](../database/09_LOCAL_DATABASE_SETUP.md)). Instances are stopped when not in use.

## Blockers and obligations

| Item | State |
|---|---|
| Legacy credential exposure ([audit §7](../specifications/02_LEGACY_PROJECT_AUDIT.md#7-security-findings-sanitized)) | OWNER_ACTION_REQUIRED |
| Publication of this repository | BLOCKED until remediation is confirmed and publication approved |
| Node.js 24.8.0 advisories | Mitigated for this project: older releases are refused by npm and the project tools ([limits](../reports/STAGE_04A_RUNTIME_VERIFICATION.md#3-runtime-enforcement)) |
| Compromised-password source (S4-9) | DEFERRED; screening NOT_TESTED; blocks production deployment |
| Open items | Approved items and the remaining PROPOSED ones are in the [register](../specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register) |
| Inspect the safety change on `TXN-03` and the financial dialogs | OWNER_ACTION_REQUIRED |
| Stage 05 plan and decisions OI-26, Q-03, Q-04, Q-05 | APPROVED (2026-12-03); implemented; Stage 05 closed |
| GitHub publication | Postponed by the owner (2026-12-03) until the whole project is complete and the blockers above are resolved |
| OI-09 reading of the 5-minute recovery cooldown; R4-2 audit action | OWNER_ACTION_REQUIRED (R4-2 before Stage 10) |
| Decide [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md), D-07 access rule, D-08, D-12, Q-11, Q-12 | OWNER_ACTION_REQUIRED before Stage 08 |
| OI-27 employee email immutability | Decided; enforced in the Stage 04 and 05 APIs; T-SEC-27 PASS at the Stage 05 closure |
