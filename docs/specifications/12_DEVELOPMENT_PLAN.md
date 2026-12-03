# 12 — Development Plan

Status: roadmap **APPROVED**. **No stage starts automatically.** Each ends with a report and waits for explicit owner approval.

## 1. Common rules for every stage

**Workflow:** read specifications → inspect → identify dependencies and risks → plan (including open items due and new dependencies) → assign agents → implement approved scope → test → independent review → fix → re-test → verify acceptance → update documentation, report, status, next tasks → stop.

**Tests per stage:** the Stage column of the [test catalog](13_ACCEPTANCE_CRITERIA.md#2-test-catalog) is mandatory. Every test naming the stage (a range includes each stage in it, for the surfaces that exist) must pass at its gate, in addition to the lists below, and earlier tests keep passing. "Partial" acceptance means the part buildable at that stage.

**API documentation:** each stage that adds endpoints adds them to OpenAPI in the same stage.

**Definition of Done:** matches specification; build, type check, lint pass; relevant unit, integration, and E2E tests pass; no unresolved critical or high security findings; no known financial violation; no scope creep; existing functionality works; independent review done; documentation and limitations recorded. Before Stage 01 exists, build and test items are `NOT_APPLICABLE`.

**Report fields:** stage ID, objectives, scope, agents, summary, created/modified/removed files, decisions, rules implemented, commands, actual test and build results, security findings, UI verification, limitations, unresolved problems, acceptance status, Git status, recommended next stage.

**Agents:** the Main agent owns decisions and integration. Frontend (`client/`), Backend (`server/src/modules`), Database (models, seeds, transactions), UI/UX (tokens, components, accessibility), Security (independent review), QA (tests, independent verification). Use only those that add value.

**Gate:** owner approval of the stage report; open items due at a stage are confirmed before its implementation.

## 2. Stages

### Stage 00 — Legacy backup and repository preparation
- **Objective:** verify and preserve the legacy project; establish the rebuild repository and documentation. 00A discovery, 00B preparation.
- **Scope:** read-only analysis; local tags; independent repository; specifications, ADRs, progress files.
- **Dependencies:** none. **Agents:** Main; read-only reviewers.
- **Deliverables:** this documentation set, reports. **Tests:** documentation checks.
- **Acceptance:** AC-DOC-*, AC-REPO-*. **Gate:** approval to start Stage 01.

### Stage 01 — Project foundation
- **Objective:** runnable, empty, quality-gated skeleton.
- **Scope:** npm Workspaces, React + Vite, Express + TypeScript, scripts, environment validation, ESLint, Prettier, Vitest, Supertest, Playwright setup, CI workflow, `GET /health`, OpenAPI assembly and Swagger UI (OI-14), version record.
- **Dependencies:** 00; owner decision on Node.js version; OI-14, OI-19.
- **Agents:** Main, Backend, Frontend, QA.
- **Deliverables:** `package.json`, lockfile, `client/`, `server/`, CI configuration (not executed on GitHub until push is approved), version table.
- **Tests:** build, type check, lint, health integration test (T-DOM-13), one smoke test per runner; dependency audit.
- **Acceptance:** AC-FUN-13, AC-REPO-01. **Gate:** approval.
- **Result:** see the [Stage 01 report](../reports/STAGE_01_REPORT.md) and the [closure report](../reports/STAGE_01_CLOSURE_REPORT.md), which approves the body limit (part of OI-24) and OI-28, and extends CI with the dependency audit and browser smoke tests.

### Stage 02 — Database foundation
- **Objective:** data model with transaction support.
- **Scope:** environment decision ([ADR-011](../decisions/ADR-011-mongodb-environment-selection.md)), nine models, validation, indexes, replica set, transaction runner, money and identifier utilities, reference-data seeds ([08 §8](08_DATABASE_DESIGN.md#8-seeds)).
- **Dependencies:** 01; installation approval; OI-01, 04, 10, 12, 21, 22, 24, 27 (approved).
- **Agents:** Main, Database, Backend, QA.
- **Deliverables:** models, seeds, test database harness.
- **Tests:** constraints, indexes, rollback, identifier collision (T-CON-05), money limits (unit), seed repeatability; secret scan (T-SEC-18).
- **Acceptance:** AC-DB-01..06, AC-SEC-12; AC-FIN-07 (partial). **Gate:** approval.
- **Result:** see the [Stage 02 report](../reports/STAGE_02_REPORT.md) and the [final closure](../reports/STAGE_02_FINAL_CLOSURE.md).

### Stage 03 — Design system and application shell
- **Objective:** accessible shell and component base.
- **Scope:** design workflow below, then tokens, typography, sidebar, header, user menu, reusable components, responsive layout, states, motion, 403 and 404 (everything after the design workflow moved to Stage 03B).
- **Design workflow** (record and rules in [`docs/design/`](../design/README.md)):
  1. professional fintech and enterprise visual research, with source attribution for every external reference;
  2. page-level wireframes;
  3. high-fidelity page designs;
  4. reusable component catalog;
  5. desktop, tablet, and mobile layouts;
  6. accessibility and responsive design review;
  7. **owner approval of the visual direction before final UI implementation.**
- The Premium Hybrid and Midnight Indigo identity is unchanged. Default shadcn/ui styling is not the final design. Proprietary branding and entire third-party interfaces are not copied.
- **Dependencies:** 01; OI-17, OI-25.
- **Agents:** Main, Frontend, UI/UX, QA.
- **Deliverables:** approved design record. Components, shell, and their tests moved to Stage 03B.
- **Acceptance:** AC-UI-06. **Gate:** approval of the visual direction.
- **Result:** design only, by the owner's instruction; visual direction approved on 2026-11-28. See the [final closure](../reports/STAGE_03_FINAL_CLOSURE.md). The production part of this stage is carried by Stage 03B.

### Stage 03B — Production design system and application shell
- **Objective:** accessible production shell and component base that matches the approved design.
- **Scope:** tokens, Tailwind CSS, shadcn/ui and Radix, shell, navigation, layouts, reusable components, states, motion, 403 and 404. No business feature, authentication, or API change. Plan: [Stage 03B plan](../progress/STAGE_03B_PLAN.md).
- **Dependencies:** 03; dependency installation approval.
- **Agents:** Main, Frontend, UI/UX, QA.
- **Deliverables:** components, shell, visual comparison record, tests, report.
- **Tests:** T-UI-01..08 for the shell and components.
- **Acceptance:** AC-UI-01..03, AC-A11Y-*. **Gate:** approval.

### Stage 04 — Authentication and authorization
- **Objective:** secure identity, sessions, RBAC, and audit writing.
- **Scope:** API-01..08, session rotation, password recovery, activation consumption, permission middleware, authority policy, protected routes and gates, **audit writer**, development mail adapter, auth pages, development administrator seed.
- **Dependencies:** 02, 03B; OI-02, 03, 08, 09, 13, 18, 20, 23.
- **Agents:** Main, Backend, Frontend, Database, Security, QA.
- **Deliverables:** auth module, middleware, auth UI.
- **Tests:** T-SEC-01..09, 12..21, 24..26; T-CON-04, 06, 07; T-DOM-12; T-UI-11.
- **Acceptance:** AC-SEC-01..04, 07; AC-FUN-01; AC-FUN-03, 10, 12 and AC-UI-05 (partial). **Gate:** approval.

### Stage 05 — Employees and roles
- **Objective:** administration without escalation.
- **Scope:** API-28..39, employee creation with activation, role management, pages.
- **Dependencies:** 04; OI-26. The OI-27 decision (immutable sign-in email) must be implemented and tested (T-SEC-27).
- **Agents:** Main, Backend, Frontend, Security, QA.
- **Deliverables:** employees and roles modules, pages, tests, OpenAPI entries, report.
- **Tests:** T-DOM-05, 06, 07, 11; T-SEC-02, 09, 10, 11, 19, 24; T-CON-02, 03, 07; T-UI-11, 12.
- **Acceptance:** AC-FUN-02, 03; AC-SEC-05, 06. **Gate:** approval.

### Stage 06 — Customer management
- **Objective:** customer lifecycle and profiles.
- **Scope:** API-09..13; table, dialogs, search, pagination; the customer profile with its Personal information section. Owner decision S6-01 (2026-12-03): the Accounts section arrives with API-14 in Stage 07, Transactions with API-15 in Stage 08, and Activity with API-47 in Stage 10; until Stage 07 the blocked deactivation dialog shows no open-account list.
- **Dependencies:** 04, 05; OI-07, 16 (both approved 2026-12-03).
- **Agents:** Main, Backend, Frontend, QA.
- **Deliverables:** customers module, list and profile pages, tests, OpenAPI entries, report.
- **Tests:** T-DOM-01, 02, 11; T-UI-11, 12.
- **Acceptance:** AC-FUN-04; AC-FUN-05 (partial). Deactivation with open accounts is verified with fixtures here and again in Stage 07.
- **Gate:** approval.

### Stage 07 — Bank accounts
- **Objective:** account lifecycle.
- **Scope:** API-14, API-16..22, account pages, history view; the Accounts section of the customer profile and the open-account list of the blocked deactivation dialog (S6-01).
- **Dependencies:** 06; OI-11.
- **Agents:** Main, Backend, Frontend, Database, QA.
- **Deliverables:** accounts module, account pages, tests, OpenAPI entries, report.
- **Tests:** T-DOM-02, 03, 04, 11; T-CON-01; T-SEC-22; T-FIN-20 (a test fixture inserts the non-zero balance, permitted only in tests).
- **Acceptance:** AC-FUN-06; AC-FUN-05 (partial). **Gate:** approval.

### Stage 08 — Financial transactions
- **Objective:** correct, atomic, idempotent money movement.
- **Scope:** API-15, API-23..27, review dialogs, history; the Transactions section of the customer profile (S6-01).
- **Dependencies:** 07; owner decisions on [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md), D-08, D-12, the recovery access rule of D-07, Q-11, and Q-12.
- **Agents:** Main, Backend, Database, Frontend, Security, QA.
- **Deliverables:** transactions module, review dialogs, history, ledger-based synthetic seed, tests, OpenAPI entries, report.
- **Tests:** T-FIN-01..27; T-SEC-22; T-DOM-11; T-UI-09, 10, 11; reconciliation.
- **Acceptance:** AC-FIN-*, AC-FUN-07, AC-UI-04. **Gate:** approval.

### Stage 09 — Dashboard and reports
- **Objective:** accurate, permission-aware insight.
- **Scope:** API-40..46, charts, date filters.
- **Dependencies:** 08; OI-05, 06, 15.
- **Agents:** Main, Backend, Frontend, UI/UX, QA.
- **Deliverables:** dashboard and reports modules, pages, charts, tests, OpenAPI entries, report.
- **Tests:** T-DOM-10, 11; T-SEC-23.
- **Acceptance:** AC-FUN-08, 09. **Gate:** approval.

### Stage 10 — Settings and audit logs
- **Objective:** settings, profile pages, audit viewer.
- **Scope:** API-47..49, settings page, profile and password UI (APIs from Stage 04), audit viewer, customer activity section, audit completeness review.
- **Dependencies:** 04–09.
- **Agents:** Main, Backend, Frontend, Security, QA.
- **Deliverables:** settings and audit viewer pages, profile page, tests, OpenAPI entries, report.
- **Tests:** T-DOM-08, 09, 11, 12; T-SEC-26.
- **Acceptance:** AC-FUN-05, 10..12. **Gate:** approval.

Until Stage 10, the profile page is not reachable in the UI; Stage 04 pages cover sign-in and recovery.

### Stage 11 — Integration and final development review
- **Objective:** verified, coherent product.
- **Scope:** integration, API contract and OpenAPI verification, regression, UI consistency, performance and security review, build and lint, final report.
- **Dependencies:** 00–10.
- **Agents:** all as needed.
- **Deliverables:** integrated build, verified OpenAPI document, performance and security review results, final report.
- **Tests:** full suite and E2E journeys.
- **Acceptance:** every criterion in [13](13_ACCEPTANCE_CRITERIA.md). **Gate:** owner decision on later independent testing and deployment phases.
