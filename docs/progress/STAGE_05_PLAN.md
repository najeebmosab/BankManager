# Stage 05 — Employees, roles, and permissions: implementation plan

Status: **APPROVED** by the owner on 2026-12-03, with the decisions of section 2 and the instruction to execute work packages 0 to 8 ([decision register](STAGE_05_DECISION_REGISTER.md)). Written 2026-12-02. Where this plan and an approved specification differ, the specification wins and the difference goes to the owner. Stage 05 ends at the owner approval gate; it is neither closed nor committed without the owner's manual acceptance.

**Progress (2026-12-03):** work packages 0 to 8 and the owner's final corrections are complete; the final regression passed. **Stage 05 is CLOSED** after the owner's manual acceptance (16 of 16 PASS) ([final closure](../reports/STAGE_05_FINAL_CLOSURE_REPORT.md)).

## 1. Objective, scope, and sources

Administration without escalation ([development plan](../specifications/12_DEVELOPMENT_PLAN.md#stage-05--employees-and-roles)): employee and role management on top of the Stage 04 authentication, RBAC middleware, and authority policy.

| In scope | Out of scope |
|---|---|
| API-28 to API-39; employee creation with activation (mail through the existing development adapter); edit, activate, deactivate, assign role; custom role create, edit, delete; assignable-role list; permission catalog; OpenAPI entries; screens EMP-01, EMP-02, EMP-D0 to D5, ROL-01 to 03, ROL-D1 to D3; navigation entries for these pages | Any email change (OI-27; no endpoint, no field); an administrator resend-activation control (none is designed: reissue is through forgot password, OI-02); employee deletion (BR-EMP-01); HR functions (BR-EMP-07); profile and password pages (Stage 10); audit viewer (Stage 10); employee activity report (RPT-04, Stage 09); production mail; deployment; new collections, permissions, or dependencies |

Sources: [requirements](../specifications/03_REQUIREMENTS_AND_SCOPE.md) FR-EMP-01 to 05, FR-RBAC-01 to 05, OI-02, 03, 04, 20, 26, 27; [business rules](../specifications/09_BUSINESS_RULES.md) BR-EMP-01 to 09, BR-RBAC-01 to 10, BR-CON-05 to 08, BR-ID-01, BR-AUTH-07, 08, BR-AUD; [API contracts](../specifications/10_API_CONTRACTS.md#7-employees) §7, §8, §2 (Employee, Role, Permission DTOs), §1.3, §14; [database design](../specifications/08_DATABASE_DESIGN.md) §4.4, §4.5, §7; [security architecture](../specifications/11_SECURITY_ARCHITECTURE.md#8-dynamic-rbac-and-escalation-prevention) §8, §9; [ADR-008](../decisions/ADR-008-dynamic-rbac.md); [acceptance](../specifications/13_ACCEPTANCE_CRITERIA.md); design pages listed in section 6; Stage 04 notes ([report §5](../reports/STAGE_04_REPORT.md#5-notes-for-later-stages)).

## 2. Owner decisions (decided 2026-12-03)

Decided: OI-26 **a**, Q-03 **a**, Q-04 **a**, Q-05 **b**, and `allowedActions` confirmed as server-computed and display-only. The table keeps the options as presented.

| ID | Question | Options | Recommendation |
|---|---|---|---|
| OI-26 | May employees with equal permissions, including two System Administrators, administer each other? (PROPOSED; BR-EMP-03 and 11 §8 already say "equal authority qualifies") | a) Yes, as written; b) No, strict superset required | **a)** — otherwise two administrators can never fix each other's account, and the last-administrator rule already prevents lock-out |
| Q-03 | May an administrator edit their **own** name and phone through `PATCH /employees/:id` (API-31)? BR-EMP-04 forbids only self role and status changes; the design follows the API | a) Allow (only role and status are self-forbidden); b) Refuse all self-targeting on administrative endpoints | **a)** — consistent with BR-EMP-04 as written, API-31, and the approved design; self-service (API-05) remains the normal path |
| Q-04 | `LAST_ADMINISTRATOR` seems reachable only through races, because self-deactivation and self-reassignment are already refused | a) Keep the server rule and its error, tested with concurrent requests (T-CON-03) and a direct service test; the UI shows the error if it occurs; b) Remove it | **a)** — it is an approved critical rule (BR-RBAC-06) |
| Q-05 | May a custom role have no permissions? | a) Allow (an empty role grants nothing); b) Require at least one | **b)** — an empty role makes a signed-in employee with no page; ask, since neither the API nor the rules say |

Confirmed: the Employee and Role `allowedActions` fields (10 §2) are computed by the server from the authority policy for the current actor; the client uses them only for display.

## 3. Prerequisites

| # | Prerequisite | State |
|---|---|---|
| P1 | Stage 04 closed and committed | PASS (2026-12-02) |
| P2 | Decisions of section 2 | PASS (2026-12-03) |
| P3 | This plan approved and a start instruction | PASS (2026-12-03) |
| P4 | Newer Node.js 24.x security release and dependency advisories checked on the start day | At start |
| P5 | Baseline regression on the start commit | At start (work package 0) |

## 4. Backend design

### 4.1 Existing building blocks (reuse, do not duplicate)

| Unit | Use in Stage 05 |
|---|---|
| `modules/roles/authority.ts` (`canCreateEmployee`, `canEditEmployee`, `canChangeEmployeeStatus`, `canAssignRole`, `canCreateRole`, `canEditRole`, `canDeleteRole`) | Called by the services inside the transaction after the guard; extend only if a section 2 decision requires it |
| `modules/roles/role.authority-reader.ts`, `role.coordination.ts`, `default-roles.ts`, `permission-catalog.ts` | Reading actor and target authority; guard and role version writes |
| `modules/employees/employee.coordination.ts`, `employee.deactivation.ts` | Conditional employee writes; deactivation revokes all sessions and clears pending tokens. One owning service orchestrates deactivation (R2-6) |
| `modules/auth/credential-token.ts`, `mail.ts`, recovery service | Activation token at creation; send after commit only |
| `modules/audit-logs/audit-writer.ts` | Audit in the same transaction, per-action allowlist, `[REDACTED]` personal fields |
| `middlewares/authenticate.ts`, `authorize.ts`, `shared/route-access.ts` | Every new route declares its access; the route walker test (T-SEC-08) fails on any undeclared route |
| `shared/transaction-runner.ts` (`runInTransaction`) | Every mutation |

### 4.2 Modules and files

`server/src/modules/employees/`: `employee.routes.ts`, `employee.controller.ts`, `employee.schemas.ts` (strict Zod; `email` and unknown fields rejected on edit), `employee.service.ts`, `employee.dto.ts`, `employee.query.ts` (list, search, filters, sort allowlist).
`server/src/modules/roles/`: `role.routes.ts`, `role.controller.ts`, `role.schemas.ts`, `role.service.ts`, `role.dto.ts`, `role.query.ts`. Routes mounted under `/api/v1` and added to OpenAPI from the schemas.

### 4.3 Transactions (08 §7)

Every administrative mutation runs in `runInTransaction` with the session passed everywhere: **first** increment the protected role's `guardVersion` (administration guard), then re-read actor (status, role, permissions), target, and roles, then evaluate the authority policy, then write with business conditions in the update filter, increment versions, and write the audit entry. Transient conflicts rerun the whole body (at most 5 attempts); an unknown commit result never reruns the body.

| Endpoint | Writes after the guard | Rejections |
|---|---|---|
| API-30 create | target role `version`+1 (must exist); insert employee (`active`, not activated, no password, random employee number BR-ID-01 with bounded retry); activation token (hash only); audit. Mail sent after commit, only to the new email | `PRIVILEGE_ESCALATION_DENIED`, `ROLE_NOT_FOUND`, `DUPLICATE_EMAIL`, `IDENTIFIER_GENERATION_FAILED` |
| API-31 edit | employee conditional on `version`; name and phone only; audit | `PRIVILEGE_ESCALATION_DENIED`, `VALIDATION_ERROR` (email or unknown field) |
| API-32 status | employee conditional on the expected current status and `version`; deactivation revokes all sessions and clears tokens in the same transaction; last-administrator count under the guard | `SELF_OPERATION_FORBIDDEN`, `PRIVILEGE_ESCALATION_DENIED`, `LAST_ADMINISTRATOR`, `INVALID_STATUS_TRANSITION` |
| API-33 role | new role `version`+1 (must exist); employee conditional on `version`; last-administrator count when leaving the protected role | `SELF_OPERATION_FORBIDDEN`, `PRIVILEGE_ESCALATION_DENIED`, `ROLE_NOT_FOUND`, `LAST_ADMINISTRATOR` |
| API-37 create role | insert role (unique name); audit | `PRIVILEGE_ESCALATION_DENIED`, `DUPLICATE_ROLE_NAME` |
| API-38 edit role | role conditional on `version`, not protected; audit | `PROTECTED_ROLE`, `PRIVILEGE_ESCALATION_DENIED`, `DUPLICATE_ROLE_NAME` |
| API-39 delete role | verify no assigned employee inside the transaction; delete; audit | `PROTECTED_ROLE`, `ROLE_IN_USE`, `PRIVILEGE_ESCALATION_DENIED` |

### 4.4 Authorization rules (11 §8, BR-RBAC)

- Permission keys only, never role names; deny by default; permissions loaded per request (BR-RBAC-01, 02).
- `A` = actor permissions. Create employee: role ⊆ A. Edit, activate, deactivate: target ⊆ A, protected target only by a holder, not self for status. Assign role: current ⊆ A, new ⊆ A, not self. Create role: new ⊆ A. Edit role: current and new ⊆ A, not protected. Delete role: current ⊆ A, unassigned, not protected. Peers per OI-26.
- API-30 needs both `employees.create` and `employees.assignRole`. API-34 assignable mode needs `employees.assignRole` and returns only `id, name, description` of roles the actor may assign (BR-RBAC-07). No broad permission is granted to fill a dropdown (BR-RBAC-10).
- The protected role (`systemKey = SYSTEM_ADMINISTRATOR`) cannot be edited, deleted, or re-identified; at least one active, activated holder always remains (BR-RBAC-05, 06).
- OI-27: no schema accepts `email` except API-30; responses never contain `passwordHash`, token hashes, `credentialToken`, or internal version fields (T-SEC-27).
- Lists: pagination, `search`, filters, sort allowlists, deterministic order with `_id` tie-break (T-DOM-11); search input bounded and escaped; `sanitizeFilter` stays on.

### 4.5 Database

No new collection, field, index, or validator is planned: `employees` (§4.4), `roles` (§4.5, `guardVersion`), `permissions`, `sessions`, `auditLogs` suffice. If the list queries need an index, it is changed only in the collection definition, with tests and `docs/database/`, and with owner approval. Seeds are unchanged; the development database is never dropped or reseeded by tests.

## 5. Frontend design

Follow [CLAUDE.md](../../CLAUDE.md#frontend-work-and-the-design-reference-mandatory) for every screen: business spec, design master reference, manifest entry, page specification, prototype; reuse `components/` and `layouts/`; token utilities only; no new library.

| Area | Content |
|---|---|
| Routes | `/employees` (EMP-01) and `/roles` (ROL-01, with `?role=:id` ROL-02 and `?view=matrix` ROL-03); permission-gated (`employees.view`, `roles.view`); dialogs without routes (D-09) |
| Data | TanStack Query through the existing API client; query keys without personal data; caches cleared on session end (existing behaviour) |
| Forms | `useZodForm` and `useFormSubmission`; server errors mapped to fields or the failure alert; no email field on edit; unsaved-change protection (T-UI-12) |
| Lists | `DataTable` with debounced search and URL state for search, filters, sort, and page (T-UI-12) |
| Actions | Shown from `allowedActions` and the session permissions; presentation only; the server decides (T-UI-11) |
| Activation | EMP-02 status after creation; no resend control (OI-02) |
| Re-sign-in | Requests in flight are discarded by a re-sign-in (R3-9): forms must show a safe failure, never a false success |
| Visual check | Each screen against its reference at 390×844 and 1440×900; every deviation reported in a Stage 05 visual comparison |

## 6. Approved UI references

[Manifest](../design/DESIGN_MANIFEST.json) entries and [page specifications](../design/page-specifications/):

| Screen | Kind | Permission | API |
|---|---|---|---|
| EMP-01 Employee list | page `/employees` | `employees.view` | API-28, 34 |
| EMP-02 Activation status | state after creation | `employees.create` | API-29, 30 |
| EMP-D0 Employee details | dialog | `employees.view` | API-29 |
| EMP-D1 Add employee | dialog | `employees.create` + `employees.assignRole` | API-30, 34 |
| EMP-D2 Edit employee | dialog | `employees.update` | API-29, 31 |
| EMP-D3 Assign role | dialog | `employees.assignRole` | API-33, 34 |
| EMP-D4, D5 Deactivate, activate | dialogs | `employees.manageStatus` | API-32 |
| ROL-01 Role list | page `/roles` | `roles.view` | API-34 |
| ROL-02 Role details | page `/roles?role=:id` | `roles.view` | API-35, 36 |
| ROL-03 Permission matrix | page `/roles?view=matrix` | `roles.view` | API-34, 35 |
| ROL-D1, D2, D3 Create, edit, delete role | dialogs | `roles.create`, `roles.update`, `roles.delete` | API-35 to 39 |

Design questions Q-03, Q-04, Q-05 decided on 2026-12-03 (section 2). The financial safety change (`TXN-03`, `TXN-D1` to `D3`) is not touched.

## 7. Work packages

Sequential on this computer (8 GB: one test, browser, build, or database process at a time). Each package ends with type check, lint, format check, and its tests.

| # | Package | Exit |
|---|---|---|
| 0 | Baseline regression on the start commit; advisories check | All suites pass as at Stage 04 closure |
| 1 | Role read APIs (API-34 both modes, 35, 36), DTOs, query allowlists, OpenAPI | T-DOM-07 (read part), T-DOM-11, T-SEC-08 route walker |
| 2 | Role mutations (API-37 to 39) with guard, authority, audit | T-SEC-10 (role part), T-SEC-11 (protected role), T-CON-02 |
| 3 | Employee read APIs (API-28, 29) and creation (API-30) with activation token and mail after commit | T-DOM-05, 06; T-SEC-19 (administrator issue, then activation through the outbox); T-SEC-27 |
| 4 | Employee edit, status, role (API-31 to 33); deactivation through one owning service | T-SEC-02, 09, 10, 11, 24, 27; T-CON-03, 07 |
| 5 | **Gate G1:** independent security review of the server (escalation, self-targeting, last administrator, races, mass assignment, enumeration, audit content); fixes; re-test | No unresolved Critical or High |
| 6 | Client: employees and roles pages and dialogs, navigation, gates | Component tests; T-UI-11, 12; existing client and browser tests pass |
| 7 | **Gate G2:** end to end on the real API and database (create employee → outbox → activate → sign in with the assigned role; permission change applies on the next request; deactivation ends a live session); visual comparison; accessibility batches | `test:e2e`; browser batches; deviations listed |
| 8 | **Gate G3:** independent code, security, and QA reviews; fixes; test matrix; reports; **stop for owner approval** | All section 8 evidence recorded |

## 8. Testing strategy

Anything not run is `NOT_TESTED`. Database guarantees are proven on the real replica set (`npm run test:db`), never with mocks.

| Level | Coverage |
|---|---|
| Unit | Schemas (strict, email refused on edit), DTO mapping (no credential fields), authority functions incl. peers and protected role, query allowlists |
| Integration (real replica set) | T-DOM-05, 06, 07, 11; T-SEC-02, 08, 09, 10, 11, 19, 24, 27; T-CON-02 (deletion vs assignment), T-CON-03 (simultaneous administrator removals), T-CON-07 (token issuance vs deactivation) with real parallel requests |
| HTTP | Every route: 401 without a session, 403 without the key, deny-by-default walker; error codes per 10 §7, §8 |
| Component | Pages, dialogs, gates, debounced search, URL state, unsaved-change protection (T-UI-11, 12) |
| End to end and browser | Section 7 package 7 flows; responsive, keyboard, axe batches for the new screens (Edge) |
| Scan and audit | T-SEC-18 pattern scan, `npm audit`, signatures |

Escalation matrix (T-SEC-10) at minimum: create with a role above the actor; assign a role above the actor; edit or deactivate a target above the actor; edit a role to add a key the actor lacks; delete a role holding a key the actor lacks; non-holder targeting a protected-role holder; email in every body; self role and status change; recovery to a changed email (impossible by design, asserted).

## 9. Acceptance criteria

| Criterion | Stage 05 target |
|---|---|
| AC-FUN-02 (FR-EMP-01..05, API-28..33) | PASS |
| AC-FUN-03 (FR-RBAC-01..05, API-34..39) | PASS (completes the Stage 04 share) |
| AC-SEC-05 No privilege escalation | PASS |
| AC-SEC-06 Administrator always remains | PASS |
| AC-SEC-03, 04 | Stage 05 share; repeat through Stage 10 |
| AC-SEC-02, AC-FUN-01 | Stay PARTIAL while S4-9 is deferred |

Definition of Done of 12 §1 applies: no unresolved Critical or High finding, existing functionality works, documentation and limitations recorded.

## 10. Independent review gates

Reviewers are read-only; the main agent verifies every claim against files and command output.

| Gate | When | Focus | Pass condition |
|---|---|---|---|
| G0 | Before package 0 | Section 2 decisions, P3, P4 | Recorded |
| G1 | Package 5 | Escalation, self-targeting, last administrator, transaction and guard use, mass assignment, OI-27, audit | No unresolved Critical or High |
| G2 | Package 7 | Real flows, design comparison, accessibility | Evidence recorded; deviations listed |
| G3 | Package 8 | Code, security, QA | No unresolved Critical or High; owner approval |

## 11. Risks

| Risk | Mitigation |
|---|---|
| Escalation through a missed path | Authority functions only inside the guarded transaction; route walker; escalation matrix tests |
| Lock-out of all administrators | Guard plus last-administrator count; concurrent tests |
| Role deleted while being assigned | Guard and role `version` writes (BR-CON-05); concurrent test |
| A token issued for a deactivated employee | Conditional token write on `version` (BR-CON-08); T-CON-07 |
| The default Bank Manager cannot create employees (needs `employees.assignRole`) | Intentional (ADR-008); shown as an absent action, not an error |
| Activation cannot be tried without mail | Development file outbox only; production mail remains a deployment blocker |
| 8 GB memory | One heavy process at a time; browser batches one by one |

## 12. Carried exceptions (unchanged by Stage 05)

S4-9 deferred (production start refused); no production mail transport; legacy credential remediation open (blocks push and publication); screen readers, other browsers, physical devices, Linux, compiled server, GitHub Actions `NOT_TESTED`; manual accessibility review PARTIAL.

## 13. Owner actions

Done on 2026-12-03: plan approved, decisions taken, start given. At the end: review the report and try the screens; commit only on instruction. Stage 06 does not start automatically.
