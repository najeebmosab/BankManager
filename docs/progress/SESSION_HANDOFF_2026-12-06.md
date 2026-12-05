# Session handoff — for 2026-12-06

Written 2026-12-05 at the end of the session. Supersedes [SESSION_HANDOFF_2026-12-05.md](SESSION_HANDOFF_2026-12-05.md).

## 1. Current state

| Stage | State |
|---|---|
| 00–07 | CLOSED (04A 2026-11-30, 04 2026-12-02, 05 2026-12-03, 06 and 07 2026-12-03) |
| 08 Financial operations | CLOSED WITH OWNER ACCEPTANCE EXCEPTIONS, 2026-12-05 (T15–T25 waived) |
| 09 Dashboard and reports | CLOSED WITH OWNER ACCEPTANCE EXCEPTIONS, 2026-12-05 (14 manual checks waived; D9-01 approved) |
| 10 Settings and audit logs | **NOT STARTED** |
| 11 Integration and final development review | **NOT STARTED** |

Production readiness is not claimed. Nothing has ever been pushed.

## 2. Git

- Repository `C:\Dev\BankManager`, branch `rebuild/v2`; the default branch `main` and the legacy project are never touched.
- Latest commits: the Stage 09 closure commit ("docs: close Stage 09 with owner acceptance exceptions"), `a8e5d47` (Stage 09 G3 checkpoint), `35df5bf`, `59dfbdb` (Stage 09 checkpoints), `68234e9` (Stage 08 closure).
- Expected at resume: a clean working tree. Check with `git status --short` and `git status --short --ignored` (ignored: `node_modules`, `dist`, `test-results`, `.local`, and similar).

## 3. Implementation and architecture (as built)

- **Stack** (ADR-001 to 003): MERN modular monolith, feature-based monorepo. `server/` Express 5 + Mongoose (`useBigInt64`), `client/` React 19 + React Router data router + TanStack Query + Tailwind 4 tokens, `shared/` (money, business dates, errors, permissions), `tests/` (Playwright `ui` with a stubbed API, `e2e` with the real server).
- **Data:** MongoDB 8 replica set on 127.0.0.1; ten collections (the tenth, `financialOperations`, from Stage 08). Money is int64 minor units through `shared/money.ts`. Financial and administrative multi-document changes use `runInTransaction` (ADR-006); idempotency and server-side recovery per ADR-007 and ADR-014 B+.
- **Security:** sessions and rotation (ADR-009), dynamic RBAC with every-permission route access and deny by default (ADR-008), password policy with S4-9 DEFERRED (ADR-010). Route inventory test: 51 guarded routes.
- **API:** 55 operations approved (54 versioned + health); implemented through API-46 and API-51 to 55. **Remaining: API-47 (`GET /audit-logs`), API-48 (`GET /settings`), API-49 (`PATCH /settings`)**; API-04, 05, 08 (profile, password) exist since Stage 04 but have no UI.
- **Frontend:** shell, sign-in and recovery, employees and roles, customers, accounts, transactions, dashboard, reports. Building blocks in `client/src/components/` (showcase `/showcase`, development only).
- **Verification baseline (G3 of Stage 09):** server 1272 (1 skip), client 988, `test:db` 1342, `test:ui` 764 runs (7 batches), `test:e2e` 84 (12 parts).

## 4. Stage 10 — Settings and audit logs

From [12 §Stage 10](../specifications/12_DEVELOPMENT_PLAN.md):

- **Scope:** API-47 to 49; settings page SET-01; profile PRF-01 and password PRF-02 (APIs of Stage 04); audit viewer AUD-01 and AUD-02; the customer activity section (CUS screens, needs `auditLogs.view`); an audit completeness review.
- **Dependencies:** Stages 04 to 09 (all closed).
- **Tests:** T-DOM-08 (settings read, read-only currency and time zone), T-DOM-09 (audit filtering, read-only, atomic writes, customer activity absent without `auditLogs.view`), T-DOM-11, T-DOM-12 (own profile), T-SEC-26 (redacted and complete audit entries).
- **Acceptance:** AC-FUN-05, AC-FUN-10, AC-FUN-11, AC-FUN-12 (13).
- **Read first:** FR-SET, FR-AUD, FR-ME, FR-PRF in 03; BR-SET, BR-AUD, BR-EMP-08 in 09; API-04, 05, 08, 47 to 49 in 10; 11 (audit and redaction); the design pages SET-01, AUD-01, AUD-02, PRF-01, PRF-02 in `docs/design/DESIGN_MANIFEST.json` and the prototype.
- **Carried into Stage 10:** the bank name; AUTH-01 `password-changed` state; R4-2 (audit action for a session replaced at sign-in: implement or accept, owner); [Stage 04 notes](../reports/STAGE_04_REPORT.md#5-notes-for-later-stages); [Stage 03B limitations](../reports/STAGE_03B_FINAL_CLOSURE.md#5-remaining-limitations-and-where-they-belong) assigned to Stage 10.

## 5. Stage 11 — Integration and final development review

- **Scope:** integration, API contract and OpenAPI verification against all 55 operations, full regression, UI consistency, performance review (AC-PERF, including route-level code splitting AC-PERF-04), security review, build and lint, final report.
- **Dependencies:** Stages 00 to 10.
- **Tests:** the full suite and the end-to-end journeys. **Acceptance:** every criterion of 13. **Gate:** the owner's decision on later independent testing and deployment.
- **Carried into Stage 11:** human accessibility audit, screen readers, zoom, Firefox and Safari, physical devices (deferred to Stage 11 at the latest); OI-17 accessible color variants (PROPOSED, ADR-012); the waived manual checks of Stages 08 and 09 (the owner may choose to perform them here).

## 6. Outstanding decisions and risks

| Item | Owner of the decision | Note |
|---|---|---|
| Authorization of Stage 10 and of Stage 11 | Owner | Each stage ends at its own owner gate per CLAUDE.md; a combined execution must be stated explicitly |
| R4-2 | Owner | Before or in Stage 10 |
| OI-17 accessible color variants | Owner | PROPOSED |
| Waived visual acceptance (Stage 08 T25, Stage 09 check 14) | Owner | The implemented 0.2.0 financial screens and DSH-01/RPT were never inspected by the owner |
| Risk: memory | — | 8 GB; see §8 |
| Risk: `test:e2e` duration grows with each stage (about 45 minutes in 12 parts) | — | Stage 11 needs a full run; plan it in parts |
| Risk: Node.js security release | Owner | Pre-announced for 2026-12-09; updating the isolated runtime needs approval (engines, `.nvmrc`, CI change together) |

No open item of 03 §9 is still PROPOSED except those named here; OI-05, OI-06, OI-15 were approved at the Stage 09 closure.

## 7. Publication and deployment blockers (unchanged)

1. Legacy credential remediation: `OWNER_ACTION_REQUIRED`; blocks any push or publication.
2. S4-9 compromised-password source: `DEFERRED`; production fails closed; blocks deployment.
3. No production mail delivery.
4. The GitHub Actions jobs have never run (no push yet).
5. The owner postponed GitHub publication until the whole project is complete.

## 8. Memory management (8 GB)

- One heavy process at a time (test suite, browser, build, database server).
- Gates through `C:\Dev\tools\verify-stage09\run-gate.ps1` (stops a gate when free memory stays below 450 MB for 15 s). Copy the folder to `verify-stage10` for the new stage and add parts for the new specs.
- `test:ui` in 7 batches (`run-ui-parts.ps1 -Only ui-0x`) and `test:e2e` in 12 parts (`run-e2e-parts.ps1 -Only e2e-pxx`), **in the foreground**, each tool call under 10 minutes. Claude Code stops background shells under memory pressure. A name filter passed through `npm run test:ui --` is not applied.
- Lint in three parts (server, client, tests and configs); a single full lint can exceed the guard.
- Before heavy work, check free memory; ask the owner to close heavy programs rather than terminating them.
- Never stop a process that is not this project's.

## 9. Resuming on 2026-12-06

1. Follow CLAUDE.md "Start of every session": read `PROJECT_STATUS.md`, `NEXT_TASKS.md`, this handoff, and the [Stage 09 closure](../reports/STAGE_09_FINAL_CLOSURE_REPORT.md).
2. Verify: `git rev-parse --show-toplevel`, `git branch --show-current` (`rebuild/v2`), `git log --oneline -5`, `git status --short --ignored`.
3. Activate the runtime in every shell that runs node or npm: `. C:\Dev\tools\use-bankmanager-node.ps1`.
4. Start the database: `npm run db:start` (then `npm run db:status`). Development data needs no provisioning (Stage 09 changed no schema); Stage 10 must check whether it does.
5. Baseline gates before changing code: `npm run typecheck`, the three lint parts, `npm run format:check`.
6. With the owner's authorization: write `docs/progress/STAGE_10_PLAN.md` and a decision register, then implement with Backend, Frontend, Security, and QA agents (disjoint file ownership; the main agent owns root configuration and the lockfile), independent reviews, fixes, G3, reports, checklist, and stop at the Stage 10 gate. Then Stage 11 only if authorized.
7. At the end of the day: `npm run db:stop` and stop `npm run dev` with Ctrl+C.

The owner's application: `npm run dev`, then http://localhost:5173.
