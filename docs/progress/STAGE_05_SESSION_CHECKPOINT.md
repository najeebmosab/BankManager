# Stage 05 — session checkpoint

Resume point for a new session or after an interruption. Newest entry first. Recover context from the repository: read [CLAUDE.md](../../CLAUDE.md), [project status](PROJECT_STATUS.md), [next tasks](NEXT_TASKS.md), the [plan](STAGE_05_PLAN.md), the [decision register](STAGE_05_DECISION_REGISTER.md), and this file.

## Authorization (2026-12-03)

- The owner approved the plan and decisions (OI-26 a, Q-03 a, Q-04 a, Q-05 b, `allowedActions` server-computed and display-only) and authorized work packages 0 to 8.
- Authorized: one local documentation-only commit (`docs: approve Stage 05 implementation plan and decisions`). **Not authorized:** push, fetch, merge, history rewrite, deployment, paid services, opening or rotating secrets, destructive operations on the development database, Stage 06, closing Stage 05, or committing its implementation before the owner's manual acceptance.
- Preserve the owner's administrator account and development data under `<dev-root>\data\bankmanager`.

## Work package state

| # | Package | State |
|---|---|---|
| 0 | Baseline regression and advisories | PASS |
| 1 | Role read APIs | PASS |
| 2 | Role mutations | PASS |
| 3 | Employee reads and creation | PASS |
| 4 | Employee edit, status, role | PASS |
| 5 | Gate G1 | PASS (no Critical or High; F1, F2 fixed) |
| 6 | Client | PASS (deviations recorded; one owner decision) |
| 7 | Gate G2 | PASS ([visual comparison](../reports/STAGE_05_VISUAL_COMPARISON.md)) |
| 8 | Gate G3 | PASS (final corrections done; final regression PASS) |
| — | Owner acceptance and closure | **CLOSED 2026-12-03** (16 of 16 PASS; V9 to V11 accepted; local commit) |

## Log

### 2026-12-03 — owner acceptance and closure

- Owner: 16 of 16 manual checks PASS (owner-reported, with observations on sign-in rate limiting, recovery, and the "teller" / "bank teller" duplicate test); V9, V10, V11 accepted as implemented; closure and one local commit authorized; publication postponed until the project is complete; Stage 06 planning only.
- Source unchanged since the final regression (file times checked; SHA-256 manifest taken before the closure gates). Fresh closure checks (`<dev-root>\tools\verify-stage05\closure`): typecheck, lint (three batches; one rest-batch retry after the agent passed a file `eslint .` does not lint), format, build, audit 0, signatures 502, `npm ls`, T-SEC-18 (920 files, 12 synthetic matches), ignore rules PASS. Suites reused from `final3`: client 692, server 1084 (1 skip), database 1000, end to end 43.
- Development database stopped cleanly (`db:stop`); the owner's `npm run dev` window could not be stopped (access denied) and is left to the owner. Development data and administrator preserved.
- Reports: [owner acceptance](../reports/STAGE_05_OWNER_ACCEPTANCE_REPORT.md), [final closure](../reports/STAGE_05_FINAL_CLOSURE_REPORT.md). **Stage 05 is CLOSED.** Next: Stage 06 plan for the owner's approval; no implementation.

### 2026-12-03 — final corrections, re-review, and regression (owner authorization of the same day)

- Owner decisions: P5-01 a, C-01 to C-05 ([register](STAGE_05_DECISION_REGISTER.md)). Implemented: `lib/api-client.ts` opt-in `envelope` + `pageSchema`; EMP-01 and ROL-01 use the approved `Pagination` with server totals (`admin/ListPager.tsx` removed); "View only" notice from `allowedActions` only (EMP-D0, ROL-02); breadcrumb views (I-12); matrix cells, marks, last row and container; permission group legends and alignment. New tests: API client (2), shell route views (4), employee list (5), role list and details (4); e2e assertions for totals and breadcrumbs.
- Independent read-only re-review: security PASS (R-F1 to R-F4, Low/Info, accepted); QA PASS with minor findings (Q-M1, Q-L1 to Q-L5 fixed; Q-I1 to Q-I5 recorded) — [code review §5](../reports/STAGE_05_CODE_REVIEW.md).
- Regression (evidence `<dev-root>\tools\verify-stage05\final3`, one gate at a time, a memory monitor stopping a gate below 450 MB free for 15 s): typecheck PASS; lint PASS (run as three batches `client`, `server`, the rest, same configuration and files, because one run fell to 267 MB free and was stopped); format:check PASS; client 692 PASS; server 1084 PASS, 1 skipped (non-Windows `file-mail`); build PASS; `test:db` 1000 PASS (first run: 3 failures in the G3 F9 tests written earlier — they expected 200 where API-06 answers 202 (D2), and one actor lacked `customers.view` that the target's role holds, so the server rightly refused; test code corrected, not weakened; the file alone 8 PASS, then the full suite 1000 PASS); `npm audit` 0; signatures 502 verified; lockfile unchanged; T-SEC-18 pattern scan PASS (919 text files, the same 12 synthetic matches).
- `test:e2e`: **NOT_TESTED**. Stopped by the monitor twice (full suite after 3 passing tests, minimum 393 MB free; `administration-visual` alone, minimum 347 MB free). No project process remained. Not repeated with a lower threshold without the owner.
- The owner chose to free memory and rerun (same 450 MB threshold). `administration-visual` alone 5 of 5 PASS; then the full `test:e2e` **43 of 43 PASS** (minimum 1.7 GB free). 43 axe scans, 0 blocking, 0 overflow ([visual comparison §6](../reports/STAGE_05_VISUAL_COMPARISON.md)). No project process remained.
- Reports: [Stage 05 report](../reports/STAGE_05_REPORT.md) with the manual acceptance instructions. Next: the owner's manual acceptance and decisions on V9 to V11. Not closed, not committed, not pushed.

### 2026-12-03 — gate G3 fixes and the interrupted final regression

- G3 reviews: [code review](../reports/STAGE_05_CODE_REVIEW.md). Code and security: no Critical, High, or Medium. QA: four Medium, five Low; fixed as recorded there. Server: G3-1, G3-2, G3-5, F4 unit tests (`shared/list-query.test.ts`, `modules/employees/administration-schemas.test.ts`), F5, F7 (secret scan in the shared `call` helper), F9 (deterministic orders). Client: F1 (`features/auth/session-controller.ts`, permission reload on the Stage 05 403 codes), and the client sub-agent's F3 (31 component tests), F8, F10, F12, G3-4 (its runs: 17, 24, 19, 26 tests PASS; typecheck, lint, Prettier PASS). E2E: F2 (EMP-02 capture, ROL-03 at 320) written, **not yet run**.
- New owner review items: copy for IDENTIFIER_GENERATION_FAILED and for a role holding unknown permission keys; F12 blocks the whole edit; F10 uses `update` as the sign of authority.
- Final regression (`<dev-root>\tools\verify-stage05\final`): `typecheck` PASS; then the run was **stopped by Claude Code because the computer was critically low on memory**, during `lint`. Every later gate (lint, format:check, test, build, test:db, test:e2e, audit, signatures) is **NOT_TESTED** after the G3 fixes. No project process remained. Not restarted automatically.
- Next: when the owner allows, rerun the final regression one gate at a time; then the final report.

### 2026-12-03 — WP6 client and WP7 gate G2

- WP6 (frontend sub-agent, verified by the main agent): `client/src/features/employees/**`, `client/src/features/roles/**`, `/employees` and `/roles` wired in `app/routes.tsx`. Client typecheck, lint, Prettier clean; 644 client tests PASS; build PASS.
- The sub-agent's edit to the shared `lib/api-client.ts` (to keep the response `pagination`) was refused by the permission system; the main agent did not repeat it. Consequence: no "X–Y of Z" range and no "of N" pages (V1). **Owner decision required.**
- Frontend deviations reported by the sub-agent: no list totals (V1); pages lazy with their route; local dialog wrappers (`features/employees/admin/`); steps list on EMP-02; EMP-D0 and EMP-02 opened through history state; permissions are not reloaded after `PRIVILEGE_ESCALATION_DENIED` (NOT_DONE); delete reason derived on the client; search text in query keys; first 100 roles only in the role filter.
- G2: `tests/e2e/administration.spec.ts` (create role → create employee → activation mail → own password → sign-in with the assigned role → permission removed applies on the next request → deactivation revokes the sessions) PASS. `tests/e2e/administration-visual.spec.ts`: 13 states × 3 widths, axe 0 blocking violations, 0 overflow; keyboard check PASS. The e2e data tool gained an optional `protectedRole` for a synthetic protected-role holder.
- Fixes from the comparison: record-card title width in `components/data-table/DataTableRecords.tsx` (a name next to two badges broke inside a word); roles search placeholder. Evidence: `<dev-root>\tools\verify-stage05\g2`.
- Next: G3 reviews (code and security; QA and frontend specification), fixes, full regression, reports, final report to the owner.

### 2026-12-03 — documentation commit and WP0

- Decisions recorded in the specifications and the [decision register](STAGE_05_DECISION_REGISTER.md); documentation commit `4452366` (not pushed); sensitive-data scan of the staged diff: no match.
- P4: newest Node.js 24.x is 24.23.0 (2026-11-30, **not** a security release); 24.22.3 remains the newest security release. No change.
- WP0 baseline on the clean commit `4452366` (evidence `<dev-root>\tools\verify-stage05\baseline`): typecheck, lint, format:check, build PASS; test 589 client and 1049 server (1 skip) PASS; `test:db` 941 PASS; `test:e2e` 37 PASS; `npm audit` 0 vulnerabilities; `npm audit signatures` PASS. Matches the Stage 04 closure.
- Process note: a first baseline run was stopped because implementation edits began while it ran; the work in progress was stashed (backup in the session scratchpad) and the baseline repeated on the clean tree, then the work restored.

### 2026-12-03 — WP1 to WP5 (server, gate G1)

- Implemented API-28 to 39: `modules/roles/{administration,role.grants,role.schemas,role.dto,role.service,role.controller,role.routes}.ts`, `modules/employees/{employee.schemas,employee.dto,employee.service,employee.controller,employee.routes}.ts`, `shared/list-query.ts`, `docs/openapi-administration.ts`; audit rules for the Stage 05 actions; error codes. Implementation decisions I-01 to I-10 in the register (I-03 withdrawn after G1).
- Tests: `tests/database/{roles-administration,employees-administration,administration-concurrency}.db.test.ts` (57), route walker, OpenAPI, audit writer unit tests.
- Regression `<dev-root>\tools\verify-stage05\wp4`: typecheck, lint, format, build PASS; 589 client; 1068 server (1 skip); `test:db` 997; `test:e2e` 36 of 37 — T-SEC-19 activation spec timed out in `page.goto` (30 s budget) under load, passed alone (21.1 s); recorded as a load-sensitive timeout, to be repeated in the final regression.
- Gate G1: [security review](../reports/STAGE_05_SECURITY_REVIEW.md), no Critical or High. F1 (API-31 version increment per BR-EMP-03) and F2 (OI-04 API test) fixed; `test:db -- administration` 57 PASS after the fixes.
- Next: WP6 client (sub-agent owns `client/src/features/employees`, `client/src/features/roles`, route wiring); then G2.
