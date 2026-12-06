# CLAUDE.md — BankManager

Educational, portfolio rebuild of an internal bank management system. Simulated money and synthetic data only.
Communicate with the owner in **Arabic**. Write code, identifiers, and documentation in **professional English**.

## Start of every session

Recover context from the repository, not from memory of earlier conversations.

1. Read [docs/progress/PROJECT_STATUS.md](docs/progress/PROJECT_STATUS.md), [docs/progress/NEXT_TASKS.md](docs/progress/NEXT_TASKS.md), and the latest report in `docs/reports/`.
2. Identify the currently approved stage. If no stage is approved, do not implement anything; ask the owner.
3. Read what that stage depends on (see [12_DEVELOPMENT_PLAN.md](docs/specifications/12_DEVELOPMENT_PLAN.md)): requirements, applicable [ADRs](docs/decisions/README.md), and the [open items](docs/specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register) due.
4. Verify the repository root, branch (`rebuild/v2` unless the owner approved another), remote, current commit, and `git status`, including ignored files. Stop and report unexpected changes.
5. Identify the acceptance criteria and tests that apply to the stage ([13](docs/specifications/13_ACCEPTANCE_CRITERIA.md)).
6. Execute only the authorized work.

## Stage workflow

Plan → assign agents → implement the approved scope only → run applicable tests → independent review of critical changes → fix → re-test → verify acceptance criteria → update documentation, the stage report, `PROJECT_STATUS.md`, and `NEXT_TASKS.md` → **stop at the approval gate**.

## Main agent and sub-agents

- The main agent owns decisions, integration, and the final report.
- Launch sub-agents only when they add value. Give each a clear scope, file ownership, the relevant specifications, the constraints, and the acceptance criteria; never let two agents edit the same files.
- The main agent owns shared root configuration and `package-lock.json`; only one dependency installation runs at a time.
- Prefer read-only reviewers. Verify agent claims against files and command output before relying on them.
- If sub-agents are unavailable, say so and perform sequential role-based reviews.

## Permanent constraints

- Never modify the legacy project, its branches, or its tags.
- Never use legacy credentials. Never connect to legacy or production databases.
- Never print, copy, or commit secrets or real personal data.
- Never bypass financial validation or authorization. Deny by default. No hard-coded role-name checks.
- Never fabricate results. An unexecuted test is `NOT_TESTED`, never `PASS`.
- Never expand scope, add dependencies or infrastructure, or change approved behavior without approval.
- Never install global or system software without approval.
- Never push, publish, merge, rewrite history, or run destructive Git commands without explicit approval.
- Never disable tests, use TypeScript `any` as a shortcut, or hide errors with unsafe assertions.
- Never start another stage automatically.

## Project runtime (Stage 04A)

- Use the isolated Node.js 24.22.3 (npm 11.19.1), never the global installation. Activate it in **every** shell call that runs `node` or `npm`: PowerShell `. <dev-root>\tools\use-bankmanager-node.ps1`; Git Bash and details: [runtime report §2](docs/reports/STAGE_04A_RUNTIME_VERIFICATION.md#2-activation-and-verification).
- Older releases are refused (`devEngines`, `runtime-guard.mjs`). Never weaken or bypass this; a new tool entry point imports the guard. `engines.node`, `.nvmrc`, and the CI matrix change together.
- Keep the `@hookform/resolvers` override and its ESLint restriction together ([reason](docs/reports/STAGE_04A_DEPENDENCY_PROPOSAL.md#5-npm-ls-root-cause-and-resolution)).
- Never change the global Node.js, npm, `PATH`, or registry.
- Memory is limited (8 GB): one test, browser, build, or database process at a time.

## Commands

Run from the repository root: `npm run typecheck`, `lint`, `format:check`, `test`, `test:db`, `build`, `test:ui`, `test:e2e`, `dev`, `db:*`. Setup is in the [README](README.md). Dependency versions are exact; adding or upgrading one needs approval and a recorded reason. Ask before downloading browser binaries.

## Database and test safety (Stage 02)

- Setup and commands: [docs/database/09_LOCAL_DATABASE_SETUP.md](docs/database/09_LOCAL_DATABASE_SETUP.md). Stop database processes when finished; never stop a MongoDB process that is not this project's.
- Never open, print, copy, or commit anything under the database `secrets` folder, or database data and logs. Never print a credential-bearing connection string.
- Connect only to `127.0.0.1` project instances. Destructive operations are allowed only on `bankmanager_test` through the test safety guard; never drop or clean the development database.
- Never rely on a database name or `NODE_ENV` alone to authorize a seed or a destructive step.
- Every financial or administrative multi-document change uses `runInTransaction`, passes the session everywhere, writes the coordination documents of 08 §7, and puts business conditions in the update filter. Never rerun a body after an unknown commit result.
- Change a validator or index only in the model's collection definition, with tests and the documents in `docs/database/`. Initialization never drops anything.
- Money is stored as int64 through `shared/money.ts` only.
- Database guarantees are proven against the real replica set (`npm run test:db`), not mocks.

## Frontend work and the design reference (mandatory)

The owner approved the visual design on 2026-11-28. It is binding for every frontend task. Exception: the later financial safety change on `TXN-03` and `TXN-D1` to `TXN-D3` has not been approved yet; confirm it with the owner before implementing those screens.

Before implementing any page or component:

1. Read its business specification.
2. Read [the design master reference](docs/design/DESIGN_MASTER_REFERENCE.md) and [approval status](docs/design/DESIGN_APPROVAL_STATUS.md).
3. Locate the page in `docs/design/DESIGN_MANIFEST.json`.
4. Inspect its visual and responsive references and its page specification, and open the screen in `docs/design/prototype/index.html`.
5. Reuse the approved tokens and components.
6. Implement the approved layout and interaction.
7. Compare the render with the reference, and verify responsive behaviour and accessibility.
8. Report every deviation.

No independent redesign. Material changes need owner approval. Visual approval does not approve the undecided financial, security, or architectural items listed in the approval status. Prototype code is not production code and proves no financial guarantee. Details: [implementation guide](docs/design/handoff/IMPLEMENTATION_GUIDE.md).

## Frontend building blocks (Stage 03B)

- Reuse `client/src/components/` (`ui`, `forms`, `dialogs`, `data-table`, `data-display`, `feedback`) and `layouts/`; see them at `/showcase` (`npm run dev:client`). The showcase stays out of production builds.
- Use token utilities only (no raw colors or default Tailwind palette). Do not add a second component, icon, form, or table library.
- Forms use `useZodForm` and `useFormSubmission`; dialogs that submit need a React Router data router.
- Permission-aware display is presentation only; the server decides. The session comes from `features/auth/`; the fixture remains for the development preview only.
- Browser checks: `npm run test:ui -- <spec names>`, one batch at a time on this computer. Never disable an axe rule to pass.
- Popups: menus and tooltips use `components/ui/popup-container.ts` (landmark or dialog placement); selects are native. Unexpected errors go only through `lib/error-reporting.ts`; never log raw errors.
- Stage 03B is **closed**: visually approved by the owner on 2026-11-29 ([final closure](docs/reports/STAGE_03B_FINAL_CLOSURE.md)). Keep Motion and the approved dependencies.

## Stage 04 gate

- Stage 04A is **closed** (2026-11-30, [final closure](docs/reports/STAGE_04A_FINAL_CLOSURE_REPORT.md)). The owner approved the Stage 04 [plan](docs/progress/STAGE_04_PLAN.md), decisions D1 to D4, and its start on 2026-11-30; see [project status](docs/progress/PROJECT_STATUS.md) for progress. It ends at the owner approval gate: do not start Stage 05.
- Decision states are in the [decision register](docs/progress/STAGE_04_DECISION_REGISTER.md). **S4-9 is DEFERRED:** never claim compromised-password protection; rules-only mode only when set explicitly in development or test; production fails closed; no production deployment may be approved while it is open. Download no password list without approval.
- The agent-run credential rotation of 2026-11-30 was a one-time owner exception. Rotating or opening secrets again needs new, explicit approval.

- **Latest (2026-12-06, final): Stages 10 and 11 are CLOSED WITH OWNER ACCEPTANCE EXCEPTIONS; development is complete** ([delivery report](docs/reports/FINAL_DELIVERY_REPORT.md)). No push, no deployment; both need the owner's explicit approval after the blockers in the delivery report §7. Do not start new work without authorization.
- **Earlier (2026-12-05, closure): Stage 09 is CLOSED WITH OWNER ACCEPTANCE EXCEPTIONS** ([closure](docs/reports/STAGE_09_FINAL_CLOSURE_REPORT.md); 14 manual checks waived; D9-01 approved). **Stages 10 and 11 are NOT STARTED**: resume from [the 2026-12-06 handoff](docs/progress/SESSION_HANDOFF_2026-12-06_STAGES_10_11.md) and start them only on the owner's authorization. No push. Run `test:ui` and `test:e2e` only in sequential foreground batches.
- **Earlier (2026-12-05, evening): Stage 09 was ENGINEERING COMPLETE — READY FOR OWNER MANUAL ACCEPTANCE (not closed).** [Report](docs/reports/STAGE_09_REPORT.md), [checklist](docs/reports/STAGE_09_MANUAL_ACCEPTANCE_CHECKLIST.md), [handoff](docs/progress/SESSION_HANDOFF_2026-12-05.md). D9-01 (OI-05, 06, 15 as specified) awaits the owner. Close Stage 09 and make the closure commit only after the owner's acceptance; no push; do not start Stage 10. Run `test:ui` and `test:e2e` only in sequential foreground batches (`<dev-root>\tools\verify-stage09\run-ui-parts.ps1`, `run-e2e-parts.ps1`): the harness stops idle background shells under memory pressure.
- **Earlier (2026-12-05): Stage 08 is CLOSED WITH OWNER ACCEPTANCE EXCEPTIONS** ([closure](docs/reports/STAGE_08_FINAL_CLOSURE_REPORT.md); T15 to T25 waived, including the visual check). The owner authorized Stage 09 (Dashboard and reports) on 2026-12-05 with routine technical decisions delegated; it ends at the owner gate; do not start Stage 10; no push.
- **Earlier (2026-12-04, night): Stage 08 was ENGINEERING COMPLETE — READY FOR OWNER MANUAL ACCEPTANCE (not closed).** [Report](docs/reports/STAGE_08_REPORT.md), [checklist](docs/reports/STAGE_08_MANUAL_ACCEPTANCE_CHECKLIST.md), [handoff](docs/progress/SESSION_HANDOFF_2026-12-04.md). Every automated gate passes (see the test plan's §4 manifest). The development database is provisioned by the owner (additive), after the owner's own backup; the agent never copies database files. Close Stage 08 and make the closure commit only after the owner's acceptance; no push; do not start Stage 09. `test:ui` and `test:e2e` run here only in sequential batches (`<dev-root>\tools\verify-stage08\run-ui-parts.ps1`, `run-e2e-parts.ps1`).
- **Earlier (2026-12-04, later): Stage 08 was AUTHORIZED and IN PROGRESS.** The owner approved the plan and FD-01 to FD-07 ([register](docs/progress/STAGE_08_DECISION_REGISTER.md); ADR-014 B+ APPROVED; tenth collection `financialOperations`; API-51 to 55). Routine technical decisions are delegated; escalate only material changes to scope, financial rules, administrative authority, production security policy, or existing user data. Never run the demo-data command on the development database without separate approval; the development database needs `npm run db:provision` and `npm run db:init` (additive) before the Stage 08 server runs on it. The owner did not inspect or approve the earlier 0.2.0 prototype: never claim so. Local checkpoint commits only; no closure commit before owner acceptance; no push; do not start Stage 09. Progress: [project status](docs/progress/PROJECT_STATUS.md).
- **Earlier (2026-12-04): Stage 08 was PLANNING ONLY.** Proposed [plan](docs/progress/STAGE_08_PLAN.md) and [decisions FD-01 to FD-07](docs/progress/STAGE_08_DECISION_REGISTER.md) wait for the owner; do not implement Stage 08, change the schema, or create the proposed `financialOperations` collection before approval.
- **Earlier (2026-12-03, closure): Stages 06 and 07 are CLOSED** with the owner's combined manual acceptance ([Stage 06 closure](docs/reports/STAGE_06_FINAL_CLOSURE_REPORT.md), [Stage 07 closure](docs/reports/STAGE_07_FINAL_CLOSURE_REPORT.md)); D7-01 (OI-11), D7-04, D7-12 approved by the owner. Committed locally, not pushed. **Stage 08 is not started:** first propose its plan and obtain the owner's decisions on ADR-014, D-07 (access rule), D-08, D-12, Q-11, Q-12, and the 0.2.0 financial design change ([handoff](docs/progress/SESSION_HANDOFF_2026-12-03.md)). A single full `test:e2e` run exceeds free memory here: run it in sequential parts.
- **Earlier (2026-12-03, accelerated workflow): Stages 06 and 07 are implementation complete and wait for ONE combined owner manual acceptance** ([combined checklist](docs/reports/STAGE_06_07_MANUAL_ACCEPTANCE.md), [Stage 07 report](docs/reports/STAGE_07_REPORT.md)). Stage 06 is checkpointed in `559ba90` (not a closure); Stage 07 (accounts, API-14 and 16 to 22) is uncommitted. D7-01, D7-04, and D7-12 await the owner's confirmation ([register](docs/progress/STAGE_07_DECISION_REGISTER.md)). A single full `test:e2e` run exceeds free memory here: run visual specs in parts with fresh processes. Do not close or commit without acceptance; no push; do not start Stage 08.
- **Earlier (2026-12-03, resumed for final verification): Stage 06 implementation complete with P6-01 to P6-04 applied and V-01 to V-07 accepted; awaiting a clean full `test:e2e` run (blocked by free memory: owner action) and the owner's manual acceptance (17 checks)** ([report](docs/reports/STAGE_06_REPORT.md)). The API-12 edit version is `updatedAt` (never `activityVersion`); mutation answers without `customers.view` are acknowledgements only. Do not close or commit without acceptance; no push; do not start Stage 07.
- **Earlier — paused by the owner (2026-12-03, end of day):** resume only on explicit instruction, from [docs/progress/SESSION_HANDOFF_2026-12-03.md](docs/progress/SESSION_HANDOFF_2026-12-03.md); the Stage 06 implementation is intentionally uncommitted.
- **Latest state (2026-12-03, implementation complete): Stage 06 implementation complete, awaiting the owner's manual acceptance** ([report](docs/reports/STAGE_06_REPORT.md); open owner decisions P6-01 to P6-04). Do not close or commit it without acceptance; no push; do not start Stage 07.
- **Earlier (2026-12-03, Stage 06 authorization): Stage 06 is IN PROGRESS.** The owner approved its [plan](docs/progress/STAGE_06_PLAN.md) and decisions S6-01 to S6-07 ([register](docs/progress/STAGE_06_DECISION_REGISTER.md)) and authorized work packages 0 to 7. Resume from [the Stage 06 checkpoint](docs/progress/STAGE_06_SESSION_CHECKPOINT.md). No index or schema change without owner approval and `explain` evidence. Stage 06 ends at the owner approval gate: do not close or commit its implementation without manual acceptance; no push; do not start Stage 07.
- **Earlier (2026-12-03, closure): Stage 05 is CLOSED** — PASS with recorded exceptions, 16 of 16 owner checks ([final closure](docs/reports/STAGE_05_FINAL_CLOSURE_REPORT.md)); committed locally, not pushed. The owner postponed GitHub publication until the whole project is complete. **Stage 06 is planning only:** do not implement it before the owner approves its plan (`docs/progress/STAGE_06_PLAN.md`). The end-to-end suite needs about 1.5 GB free memory: run gates one at a time and ask the owner to close heavy programs when a run approaches the limit.
- **Earlier (2026-12-03, final corrections):** Stage 05 implementation complete and awaiting the owner's manual acceptance ([report](docs/reports/STAGE_05_REPORT.md)).
- **Earlier state (2026-12-03): Stage 05 is IN PROGRESS.** The owner approved its [plan](docs/progress/STAGE_05_PLAN.md) and decisions ([register](docs/progress/STAGE_05_DECISION_REGISTER.md): OI-26 a, Q-03 a, Q-04 a, Q-05 b, `allowedActions` server-computed and display-only) and authorized work packages 0 to 8. Resume from [the Stage 05 checkpoint](docs/progress/STAGE_05_SESSION_CHECKPOINT.md). Stage 05 ends at the owner approval gate: do not close or commit its implementation without manual acceptance; no push; do not start Stage 06.
- **Earlier state (2026-12-02):** Stage 04 is **CLOSED** with the owner's approval after 15 of 15 manual checks ([owner acceptance](docs/reports/STAGE_04_OWNER_ACCEPTANCE_REPORT.md)) and committed locally (not pushed). Stage 05 is **not started**: its plan (`docs/progress/STAGE_05_PLAN.md`) and OI-26, Q-03, Q-04, Q-05 wait for the owner. No paid usage credits, no automatic resume tasks. **Paused by the owner (2026-12-02):** resume only on explicit instruction, following [docs/progress/SESSION_HANDOFF_2026-12-02.md](docs/progress/SESSION_HANDOFF_2026-12-02.md); the Stage 05 planning documents are intentionally uncommitted.

## Instruction precedence

Owner decision of 2026-11-30. A higher entry wins:

1. Explicit final owner decisions.
2. Approved specifications and ADRs.
3. Explicitly approved implementation decisions that are consistent with the specifications.
4. Proposed decisions and implementation plans.

- A proposed or provisionally approved ("approved in principle") decision never silently overrides an approved specification or business rule.
- If an actual conflict exists, stop and ask the owner for clarification.
- When a final owner decision changes a specification, record it in the decision register with the affected text, and update that text when a stage authorizes it.

## Statuses

`PASS` `FAIL` `PARTIAL` `BLOCKED` `NOT_TESTED` `NOT_APPLICABLE` `DEFERRED` `OWNER_ACTION_REQUIRED`.
Decision states: `APPROVED` `PROPOSED` `DEFERRED`. Treat every `PROPOSED` item (register in [03](docs/specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register)) as unconfirmed; confirm it with the owner before implementing it.

## Where the rules live

| Topic | File |
|---|---|
| Requirements, roles, permissions, open items | `docs/specifications/03_REQUIREMENTS_AND_SCOPE.md` |
| UI and design | `docs/specifications/04_DESIGN_SYSTEM.md`, `05_UI_UX_SPECIFICATION.md`; design record and approval process in `docs/design/README.md` (Stage 03) |
| Architecture and structure | `docs/specifications/06_SYSTEM_ARCHITECTURE.md`, `07_PROJECT_STRUCTURE.md` |
| Data, business rules, API | `docs/specifications/08_DATABASE_DESIGN.md`, `09_BUSINESS_RULES.md`, `10_API_CONTRACTS.md` |
| As-built database | `docs/database/` |
| Security | `docs/specifications/11_SECURITY_ARCHITECTURE.md` |
| Plan and acceptance | `docs/specifications/12_DEVELOPMENT_PLAN.md`, `13_ACCEPTANCE_CRITERIA.md` |
| Decisions | `docs/decisions/` |

UI work in Stage 03 and later follows the owner-approved visual direction; default component-library styling is not the final design.

When code and specification disagree, stop and report it. Do not silently change either.
