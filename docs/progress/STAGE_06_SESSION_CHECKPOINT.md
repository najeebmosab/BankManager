# Stage 06 — session checkpoint

Resume point for a new session or after an interruption. Newest entry first. Recover context from the repository: read [CLAUDE.md](../../CLAUDE.md), [project status](PROJECT_STATUS.md), [next tasks](NEXT_TASKS.md), the [plan](STAGE_06_PLAN.md), the [decision register](STAGE_06_DECISION_REGISTER.md), and this file.

## Authorization (2026-12-03)

- The owner approved the plan and decisions S6-01 (a), S6-02 (a, subject to the OI-07 verification), S6-03 (a), S6-04 (a), S6-05 (b), S6-06 (a), S6-07 (confirmed) and authorized work packages 0 to 7 with independent reviews, corrections, and regression testing.
- Engineering requirements of the authorization: real `explain` evidence for search, filter, sort, and pagination (no index change without approval); escaped, bounded search input; no sensitive customer value in unauthorized responses, error details, logs, telemetry, audit, URL history, or client query-key diagnostics; concurrent duplicate national IDs; lost updates, stale writes, and authorization races reviewed; deactivation blocking tested with `active` and `frozen` fixtures; no automatic resend after an unknown outcome, reconciliation through the exact national ID only where authorized and never claimed from a match alone; all five APIs tested with permitted and forbidden actors; audit atomic and redacted.
- Authorized: one local documentation-only commit of the approved plan and decisions. **Not authorized:** push, fetch, merge, history rewrite, deployment, paid services, new dependencies or architectural layers, opening or rotating secrets, resetting or reseeding the development database, Stage 07, closing Stage 06, or committing its implementation before the owner's manual acceptance.
- Preserve the owner's administrator, employees, roles, and development data under `<dev-root>\data\bankmanager`.

## Work package state

| # | Package | State |
|---|---|---|
| 0 | Baseline regression and advisories | PASS |
| 1 | Customer read APIs (API-09, API-10) | Implemented; tests PASS |
| 2 | Create and edit (API-11, API-12) | Implemented; tests PASS |
| 3 | Status (API-13) | Implemented; tests PASS |
| 4 | Gate G1: independent backend security review | PASS (no Critical or High; F1, F3 to F6, F8 fixed; F2 to the owner as P6-04) |
| 5 | Client (CUS-01, CUS-02, CUS-D1 to CUS-D5) | Implemented; client tests PASS |
| 6 | Gate G2: end to end, visual, responsive, accessibility | PASS |
| 7 | Gate G3: independent reviews, fixes, final regression, reports | Done; waiting at the owner approval gate |

## Log

### 2026-12-03 — resumption: owner decisions P6-01 to P6-04 and final verification

- Resumed on the owner's explicit instruction. Repository verified: `<repo>`, branch `rebuild/v2`, HEAD `9af1191`, working tree exactly as in the handoff §2.
- Owner decisions: P6-01 a, P6-02 b, P6-03 optimistic concurrency, P6-04 minimal answer, V-01 to V-07 accepted ([register](STAGE_06_DECISION_REGISTER.md#owner-decisions-on-the-pending-items-2026-12-03-stage-06-resumption)).
- Implemented by the main agent: I-10 (sort), I-11 (`updatedAt` as the edit version; `activityVersion` unsuitable, reported in the register), I-12 (client conflict review), I-13 (acknowledgement). Specifications 08 §7 and §9, 10 §1.2, §2, §4, and 13 (T-CON-08, T-SEC-28) updated; OpenAPI updated. No schema, validator, index, or dependency change.
- Independent read-only reviews (backend and frontend sub-agents) and a re-review of the fixes: no Critical or High; R-F1 and R-F2 (Medium) fixed ([code review §4](../reports/STAGE_06_CODE_REVIEW.md#4-review-of-the-owner-approved-corrections-p6-02-to-p6-04-2026-12-03-after-resumption)).
- Final regression in `<dev-root>\tools\verify-stage06\final2`: see [report §3](../reports/STAGE_06_REPORT.md#3-final-regression). T-SEC-18: all 45 matches classified without printing values; no real secret.
- **Next:** the owner's manual acceptance (17 checks). No commit, no push, no Stage 07.

### 2026-12-03 — end of day: paused by the owner

- Handoff: [SESSION_HANDOFF_2026-12-03.md](SESSION_HANDOFF_2026-12-03.md). HEAD `9af1191`; the Stage 06 implementation is uncommitted (see the handoff §2); no project process running; development database untouched.
- Open: P6-01 to P6-04, V-01 to V-07, one clean full `test:e2e` run (PARTIAL: insufficient free memory), the owner's 13 manual checks.

### 2026-12-03 — WP7 gate G3 and final regression

- Two independent read-only reviewers ([code review](../reports/STAGE_06_CODE_REVIEW.md)): no Critical or High. G3-CS-1 (Medium, a 2xx unreadable answer treated as a refusal) fixed; CS-2, CS-3, CS-4, CS-7, CS-8 fixed; QA-1 to QA-3 (Medium) fixed in part or recorded (I-08, I-09, V-06, V-07); QA-4, 5, 7, 8, 9, 14 fixed with tests; QA-6 recorded.
- Client follow-up tests by the frontend sub-agent (96 customer tests), verified by the full client run.
- Final regression (`<dev-root>\tools\verify-stage06\final`): see [report §3](../reports/STAGE_06_REPORT.md#3-final-regression). `test:e2e` PARTIAL: second full run stopped by the system for low memory; no project process left.
- **Next:** wait for the owner's manual acceptance and P6-01 to P6-04. No commit, no push, no Stage 07.

### 2026-12-03 — WP5 client and WP6 gate G2

- WP5 by a frontend sub-agent owning `client/src/features/customers/**`; the main agent wired the routes (`app/routes.tsx`) and the S6-05 title (`layouts/app-pages.ts`). Claims verified by rerunning (`<dev-root>\tools\verify-stage06\wp5`): customer client tests 84 PASS; full client suite 776 PASS (43 files); typecheck, client lint, format PASS.
- WP6 (`...\wp6`): `tests/e2e/customers.spec.ts` 4 PASS (third run; run 1: account fixture duplicate number, fixed in the data tool; run 2: the blocked dialog is renamed "Deactivation is blocked", test locator corrected); `tests/e2e/customers-visual.spec.ts` 5 PASS: 35 captures at 1440, 820, 390 and 320 px, axe 0 blocking (advisory only `color-contrast-enhanced`, AAA), no page overflow. Free memory fell to 432 MB briefly during the visual run (not 15 s; the gate continued).
- Visual comparison against the approved references: one unrecorded difference fixed (CUS-D5 blocked view now leads with the customer summary, as in the reference); captures to be retaken in the final regression.

### 2026-12-03 — WP4 gate G1

- Independent read-only review: [security review §1](../reports/STAGE_06_SECURITY_REVIEW.md). No Critical or High; G1-F1 (Medium, in-transaction re-check untested) fixed with service-level database tests per mutation; F3, F4, F5 (a, c, d), F6, F8 fixed; F2 to the owner (P6-04); Info items recorded.
- Also corrected: `tests/errors.test.ts` used `/api/v1/customers` as an example of an unimplemented route; it now uses `/api/v1/accounts` (Stage 07).
- Runs (`<dev-root>\tools\verify-stage06\wp4`): unit 196 PASS (customers and shared); `test:db -- customers` 57 PASS (first run: one test case wrong, a lone newline is trimmed to no search; corrected). Server unit suite before the fixes: 1146 PASS, 1 skipped, after the errors test correction.

### 2026-12-03 — WP1 to WP3 server (main agent)

- Files: `server/src/modules/customers/{customer.schemas,customer.dto,customer.service,customer.controller,customer.routes}.ts`, `server/src/docs/openapi-customers.ts`; shared changes: `api-v1.router.ts`, `shared/errors.ts` (three codes), `shared/business-date.ts` (business-day bounds), `modules/audit-logs/audit-writer.ts` (three customer actions), `modules/roles/administration.ts` (`confirmLiveActor` extracted), `docs/openapi.ts`, `docs/openapi-administration.ts` (tag type). Implementation decisions I-01 to I-06 and pending P6-01 to P6-03 in the [register](STAGE_06_DECISION_REGISTER.md).
- Tests: `customer.schemas.test.ts` (unit), audit writer, OpenAPI, and route walker updated; `tests/database/customers.db.test.ts` (43) and `customers-explain.db.test.ts` (5, 20,000 synthetic customers, plans written to `<dev-root>\tools\verify-stage06\wp3\customer-explain-2.json`). Runs: unit 76 PASS; `test:db -- customers` 48 PASS (one test corrected first: it expected 3 pages with the default page size of 20).

### 2026-12-03 — WP0 baseline (commit `9af1191`, documentation only on top of `35e84c6`)

- No project process was running (no `node` or `mongod`); free memory about 1.2 to 2 GB. Gate runner `<dev-root>\tools\verify-stage06\run-gate.ps1` (stops a gate below 450 MB free for 15 s); evidence `<dev-root>\tools\verify-stage06\baseline`.
- typecheck, lint (client, server, rest), format:check, build PASS; client 692 PASS; server 1084 PASS, 1 skipped; `test:db` 1000 PASS; `npm audit` 0; signatures 502 verified.
- `test:e2e`: the first run failed all but one test because no browser was selected (the downloaded Playwright build is absent, as recorded since Stage 04); rerun with `PLAYWRIGHT_CHANNEL=msedge` as the README documents: **43 of 43 PASS** (10.3 min, minimum 551 MB free). Matches the Stage 05 closure.
- P4: the newest Node.js 24.x security release is still 24.22.3 (the isolated runtime). Node.js pre-announced security releases for 24.x (highest severity HIGH) on or after 2026-12-09: **owner action after that date** to approve a runtime update; no change now.

### 2026-12-03 — authorization and decisions recorded

- Repository verified: `<repo>`, branch `rebuild/v2`, HEAD `35e84c6066523e65162710cb2765f130c3bc8f28`; working tree held only the expected documentation changes (`PROJECT_STATUS.md` hash line, untracked `STAGE_06_PLAN.md`); ignored paths are the usual build, dependency, environment, and local folders.
- S6-02: OI-07 verified against 10 §2; no material conflict ([register](STAGE_06_DECISION_REGISTER.md#s6-02-verification-of-oi-07-2026-12-03)).
- Decisions recorded in 03 §9 (OI-07, OI-16), 08 §9 (items 3, 4), 10 §4 (API-09 search), 12 (Stages 06 to 08 scope), the design approval status (S6-01, S6-05), and the register.
