# Stage 06 — Customer management: implementation plan

Status: **APPROVED** by the owner on 2026-12-03, with decisions S6-01 to S6-07 as recorded in the [Stage 06 decision register](STAGE_06_DECISION_REGISTER.md) (S6-05: option **b**, not the recommendation below; S6-02 subject to the OI-07 verification recorded there). Work packages 0 to 7 are authorized together with the engineering requirements of the owner's authorization. Where this plan and an approved specification differ, the specification wins and the difference goes to the owner. Section 2 below is kept as the question record; the register holds the decisions.

## 1. Objective, scope, and sources

**Objective:** the customer lifecycle and the customer profile ([12 Stage 06](../specifications/12_DEVELOPMENT_PLAN.md)): FR-CUS-01..04, and the FR-PRF-01 share that needs no account, transaction, or audit data.

| In scope | Out of scope (later stage) |
|---|---|
| API-09 list, API-10 details, API-11 create, API-12 edit, API-13 status | API-14 customer accounts (07), API-15 customer transactions (08), API-47 customer activity (10), subject to S6-01 |
| CUS-01 list; CUS-02 profile (personal information); CUS-D1 add; CUS-D2 edit; CUS-D3 suspend; CUS-D4 reactivate; CUS-D5 deactivate | CUS-03, CUS-04, CUS-05 profile sections with real data (subject to S6-01); ACC-D1 open account (07) |
| Customer number generation, unique national ID, status lifecycle, open-account block with fixtures, audit, OpenAPI | Account opening, money movement, reports, audit viewer |

Sources: 03 (FR-CUS, FR-PRF, §5 permissions, OI-07, OI-10, OI-16), 08 §3, §4.1, §7, §9 items 3 and 4, 09 (BR-ID-01, BR-CUS-01..05, BR-CON-01, BR-RBAC-08, BR-AUD-01..05), 10 §1 to §4, 11 (sensitive data, RBAC), 13 (AC-FUN-04, AC-FUN-05 partial, T-DOM-01, 02, 11, T-UI-11, 12), the design manifest and page specifications CUS-01 to CUS-05 and CUS-D1 to CUS-D5, ADR-008.

## 2. Owner decisions needed before implementation

| ID | Question | Options | Recommendation |
|---|---|---|---|
| S6-01 | 12 puts "API-14 and API-15 contracts" in Stage 06, while Stage 07 owns API-14 and Stage 08 API-15. CUS-03 to CUS-05 need API-14, API-15, and API-47 (Stage 10) | **a)** Stage 06 builds the profile with the Personal information section only; Accounts, Transactions, and Activity are added with API-14 (07), API-15 (08), and API-47 (10). The tab bar is built so they slot in. **b)** Implement API-14 and API-15 now over the empty collections and show the tabs | **a)** — no endpoint is built before its data exists; "a hidden section sends no request" (CUS-02) already allows absent tabs; T-SEC-22 stays with 07 and 08 as 13 assigns it |
| S6-02 | OI-07 (embedded summaries) is PROPOSED and listed as a Stage 06 dependency, but it governs account, transaction, and audit responses | **a)** Approve OI-07 as written now (applies from Stage 07); **b)** defer OI-07 to Stage 07 | **a)** — it fixes the Customer and CustomerSummary contracts that Stage 06 publishes |
| S6-03 | OI-16 (customer activity = events whose entity is the customer) is PROPOSED | **a)** Approve as written; the Activity section itself arrives in Stage 10; **b)** defer to Stage 10 | **a)** — it decides which audit entries Stage 06 must write with `entityType=Customer` |
| S6-04 | Search strategy is DEFERRED (08 §9 item 4: anchored, escaped prefix proposed). Stage 05 used an escaped, case-insensitive contains match for employees | **a)** Customers: escaped, case-insensitive **prefix** match on customer number, first name, last name, email, and phone; national ID only when the term is exactly 9 digits and then exact (OI-10); `explain` recorded for the indexed paths (08 §9 item 3). **b)** The Stage 05 contains match | **a)** — customers are the largest people collection, prefix matches can use the indexes of 08 §4.1, and partial national-ID matching is forbidden by OI-10 |
| S6-05 | The CUS-02 breadcrumb in the approved design is "Customers / <customer name>". The shell knows only static titles (as with V9 in Stage 05) | **a)** A small, declarative shell extension: the profile page supplies its crumb label after it loads ("Customer" while loading, on error, and when not found, as in the prototype). **b)** A generic "Customers / Customer profile", recorded as a deviation like V9 | **a)** — matches the approved design; it is a narrow addition to `layouts/use-shell-route.ts`, reviewed at G2 |
| S6-06 | The specifications do not say whether a suspended or inactive customer can be **edited** (API-12) | **a)** Allowed in any status (BR-CUS-01 sets no status condition; editing moves no money); **b)** active only | **a)** — as written; any restriction would be a new rule |
| S6-07 | Status actions on CUS-01 rows: the page specification offers Edit and the status actions in a row menu; the client knows the permissions and the status only | Confirm the client lists only the transitions of BR-CUS-04 for the row's status and the actor's permissions (presentation only; the server decides). No `allowedActions` field is added to Customer (10 §2 has none) | Confirm. Adding `allowedActions` would change an approved contract |

Items already approved and simply applied: OI-10 (field rules, masking, exact national-ID search), OI-12 (identifiers), OI-21, OI-24 (search ≤ 100, `error.details`), Q-09 (audit change shape), BR-AUD-03 (personal fields `[REDACTED]`).

## 3. Prerequisites

| # | Item |
|---|---|
| P1 | Owner approval of this plan and decisions S6-01 to S6-07 |
| P2 | A documentation commit of the approved plan and decisions (as for Stage 05), only if the owner authorizes it |
| P3 | Baseline regression on the Stage 05 closure commit `35e84c6`, one gate at a time with the memory monitor (`test:e2e` needs about 1.5 GB free) |
| P4 | Node.js 24.x security release check; no runtime change without approval |

## 4. Backend design

### 4.1 Existing building blocks (reuse, do not duplicate)

| Unit | Use in Stage 06 |
|---|---|
| `modules/customers/customer.model.ts` | Schema, validators, indexes (Stage 02), `isValidDateOfBirth` with the business date |
| `modules/customers/national-id.ts` | `NATIONAL_ID_PATTERN`, `maskNationalId` (last four), `exactNationalIdSearch` |
| `modules/customers/customer.coordination.ts` | `replaceCustomerStatus` (conditional on the expected status, `activityVersion`+1) |
| `modules/accounts/account.model.ts` | Read-only "any non-closed account" check during deactivation |
| `shared/identifiers.ts` | `CUS-` numbers, bounded retry, `IDENTIFIER_GENERATION_FAILED` |
| `shared/transaction-runner.ts` | `runInTransaction`; never rerun a body after an unknown commit; `TRANSACTION_OUTCOME_UNKNOWN` |
| `shared/list-query.ts` | List parameters, `escapeRegExp`, `paginationOf`, `sendPage` (Stage 05) |
| `shared/business-date.ts` | `from` and `to` business dates (Asia/Jerusalem) |
| `middlewares/authorize.ts`, `modules/audit-logs/audit-writer.ts` | Permission keys per route; audit entry in the same transaction with allowlisted fields |
| Stage 05 administration pattern (`claimLiveSession`, permission re-read inside the transaction, I-04) | Applied to every customer mutation |

### 4.2 Modules and files

`modules/customers/{customer.schemas,customer.dto,customer.service,customer.controller,customer.routes}.ts`, registration in `api-v1.router.ts`, `docs/openapi-customers.ts`, error codes (`CUSTOMER_NOT_FOUND`, `DUPLICATE_NATIONAL_ID`, `CUSTOMER_HAS_OPEN_ACCOUNTS`) in `shared/errors.ts`, audit rules for `customer.created`, `customer.updated`, `customer.status_changed`. The Stage 05 module layout is followed; no new layer or library.

### 4.3 Endpoints and transactions (08 §7)

| API | Behaviour | Errors |
|---|---|---|
| API-09 list | `customers.view`. List form only: masked national ID, no address, no date of birth (OI-10). Filters `status`, `from`/`to` (created, business dates), sorts `createdAt`, `lastName` (last, first, `_id`), `customerNumber`; every sort ends with `_id`. Search per S6-04 | `VALIDATION_ERROR` |
| API-10 details | `customers.view`. Full detail including national ID, date of birth, address; embeds no accounts, transactions, or audit data (BR-AUD-05) | `CUSTOMER_NOT_FOUND`, 400 for a malformed ID (I-10 of Stage 05) |
| API-11 create | `customers.create`. Strict body (no `customerNumber`, `status`, `createdBy`); generated number, `active`; insert and audit in one transaction; duplicate national ID from the unique index, including concurrent requests | `DUPLICATE_NATIONAL_ID`, `IDENTIFIER_GENERATION_FAILED`, `TRANSACTION_OUTCOME_UNKNOWN` |
| API-12 edit | `customers.update`. At least one field; national ID editable (OI-10); unchanged edits write and audit nothing (as Stage 05 I-05); audit records changed personal fields as `[REDACTED]` only | `DUPLICATE_NATIONAL_ID`, `CUSTOMER_NOT_FOUND`, `CONCURRENT_MODIFICATION` |
| API-13 status | `customers.manageStatus`. Only the four BR-CUS-04 transitions; conditional on the expected status with `activityVersion`+1; for deactivation, verify inside the same transaction that no account is `active` or `frozen`; accounts unchanged; audit | `INVALID_STATUS_TRANSITION` (including no-op and `suspended → inactive`), `CUSTOMER_HAS_OPEN_ACCOUNTS`, `CONCURRENT_MODIFICATION` |

The deactivation check and the Stage 07 account opening both write the customer coordination field (08 §7), so they conflict instead of racing. The full race (T-CON-01) is tested in Stage 07, when account opening exists; Stage 06 tests the block with account fixtures, as 12 states.

### 4.4 Authorization and sensitive data

- Permission keys only, never role names; deny by default; permissions re-read per request and inside each mutation transaction.
- Responses use explicit allowlists (DTOs): no `activityVersion`, `createdBy` internals, or Mongo fields. The list never contains a full national ID, an address, or a date of birth.
- `error.details` never echoes a submitted national ID, email, phone, address, or date of birth (OI-24). Logs carry no personal data.
- National ID search accepts only an exact 9-digit term, so no partial-ID enumeration is possible through search.
- Audit (BR-AUD-03): names may be recorded; national ID, email, phone, date of birth, and address only as `[REDACTED]`; status values recorded.

### 4.5 Database

No schema, validator, or index change is expected. If a query needs an index that 08 §4.1 lacks, it is proposed to the owner with `explain` evidence and changed only in the model's collection definition with tests and the `docs/database/` documents. Destructive steps only on `bankmanager_test`.

## 5. Frontend design

| Item | Plan |
|---|---|
| Routes | `/customers` (CUS-01, `customers.view`) and `/customers/:id` (CUS-02, `customers.view`); dialogs without routes (D-09) |
| Components | Reuse `DataTable` with server totals (P5-01 `envelope` mode), `FilterBar`, `SearchInput`, `DateRange`, `Pagination`, `ui/status-badge`, `ui/dropdown-menu`, `ui/tabs`, `CopyableValue`, `Form` with `useZodForm` and `useFormSubmission`, `UnsavedChangesGuard`, dialog and feedback components. No new library |
| Failure handling | Reuse the Stage 05 failure mapping (`admin-failure.ts` pattern): duplicate national ID on its field; `CONCURRENT_MODIFICATION` and `TRANSACTION_OUTCOME_UNKNOWN` refetch before any resend; after an unknown create the client searches by the exact national ID before offering to send again (CUS-D1) |
| URL state | Status, dates, sort, order, page, page size in the URL; **search text never in the URL or history** (CUS-01) |
| Permissions | Presentation only: actions and transitions shown from the permission set and the status (S6-07); without `customers.view` after create, only the toast (CUS-D1) |
| Profile | Personal information section; tab bar ready for later sections (S6-01); banners for suspended and inactive; not-found state; generic crumb "Customers / Customer profile" (S6-05 b) |
| Deactivate | `blocked-open-accounts` lists open accounts only with `accounts.view`; without it, no account request and no account data (CUS-D5). Before Stage 07 the list request has no endpoint to call, so the dialog shows the blocked message without a list; the account list is completed in Stage 07 |

The last row is a limitation to confirm with S6-01: the blocked view's account list depends on the Stage 07 account list API.

## 6. Approved UI references

CUS-01, CUS-02, CUS-D1 to CUS-D5 in `docs/design/DESIGN_MANIFEST.json`, their page specifications, high-fidelity captures (all states), and responsive captures from 320 px to 3840 px; open each in `docs/design/prototype/app.html`. Every deviation is listed in a Stage 06 visual comparison.

## 7. Work packages

| # | Package | Evidence |
|---|---|---|
| 0 | Baseline regression on `35e84c6`; advisory check | All suites as at the Stage 05 closure |
| 1 | Read APIs (API-09, API-10), DTOs, query allowlists, search per S6-04, OpenAPI | T-DOM-11; route walker (T-SEC-08); masking tests |
| 2 | Create and edit (API-11, API-12) with number generation, duplicate national ID (also concurrent), audit redaction | T-DOM-01; T-CON-05 reuse; T-SEC-26 share |
| 3 | Status (API-13) with the open-account block on fixtures | T-DOM-02 (Stage 06 share); concurrent status changes |
| 4 | **Gate G1:** independent security review of the server (authorization, mass assignment, sensitive data in responses, errors, logs and audit, enumeration through search, transactions) | No unresolved Critical or High |
| 5 | Client: CUS-01, CUS-02, CUS-D1 to CUS-D5, route wiring, navigation | Component tests; T-UI-11, T-UI-12 |
| 6 | **Gate G2:** end to end on the real API and database (create → profile → edit → suspend → reactivate → deactivate; duplicate national ID; blocked deactivation with a fixture account; permission-less roles); visual comparison; responsive and axe checks | `test:e2e`; visual report |
| 7 | **Gate G3:** independent code, security, and QA reviews; fixes; full regression; reports; manual acceptance instructions; **stop for owner approval** | Final report |

## 8. Agents and file ownership

Main agent: decisions, integration, shared files (`api-v1.router.ts`, `shared/errors.ts`, `lib/api-client.ts`, `layouts/`, root configuration, `package-lock.json`), reports. Backend agent: `server/src/modules/customers/**`, `server/src/docs/openapi-customers.ts`, customer database tests. Frontend agent: `client/src/features/customers/**` and the route entry. QA: tests and e2e specs it is assigned. Security and QA reviewers are read-only. No two agents edit the same file; every claim is verified against files and command output.

## 9. Testing strategy

| Level | Content |
|---|---|
| Unit | Schemas (field limits, date of birth with injected business date, strict bodies), DTO allowlists, masking, search term classification, transition table |
| Database (`test:db`, real replica set) | Create, duplicate (sequential and concurrent), identifier retry, edit with and without changes, every allowed and rejected transition, open-account block with `active` and `frozen` fixtures, closed accounts allowed, concurrent status changes, audit entry in the same transaction and its redaction, permission matrix per endpoint, list filters, sorts, deterministic order, pagination totals |
| Client | List states (default, loading, empty, no-results, error, updating), search never in the URL, permission-aware actions and transitions, every dialog state of CUS-D1 to CUS-D5, unsaved-change protection, profile states |
| End to end | Section 7 G2 flows, axe on every state, 320 / 768 / 1440 widths, keyboard path |
| Security | Route walker; no full national ID, address, or date of birth in list responses; no personal values in errors, logs, or audit; T-SEC-18 scan |

Not weakened: no disabled test or axe rule; unexecuted tests reported as `NOT_TESTED`.

## 10. Acceptance criteria

| Criterion | Stage 06 target |
|---|---|
| AC-FUN-04 (FR-CUS-01..04, API-09..13) | PASS |
| AC-FUN-05 (FR-PRF-01, 02) | PARTIAL: personal information only; accounts (07), transactions (08), activity (10) |
| T-DOM-01, T-DOM-11 | PASS |
| T-DOM-02 | PASS for the Stage 06 share (fixtures); repeated in Stage 07 |
| T-UI-11, T-UI-12 | PASS for the customer pages |
| AC-SEC-03, 04, AC-FUN-14 | Stage 06 share |
| AC-SEC-02, AC-FUN-01 | Stay PARTIAL while S4-9 is deferred |

Manual acceptance (owner), proposed: list, search by name, number, and exact national ID (and refusal of a partial national ID), filters and sorting; add a customer and its duplicate national ID; profile; edit with an unchanged save; suspend and reactivate; deactivate a customer without accounts; refused `suspended → inactive`; a role with `customers.view` only sees no actions; the Bank Teller has no add or edit; phone width and keyboard checks.

## 11. Independent review gates

| Gate | When | Focus | Pass condition |
|---|---|---|---|
| G0 | Before package 0 | Section 2 decisions, P3, P4 | Recorded |
| G1 | Package 4 | Authorization, sensitive data, mass assignment, enumeration, transactions, audit redaction | No unresolved Critical or High |
| G2 | Package 6 | Real flows, design comparison, accessibility | Evidence recorded; deviations listed |
| G3 | Package 7 | Code, security, QA | No unresolved Critical or High; owner approval |

## 12. Risks

| Risk | Mitigation |
|---|---|
| Exposure of national IDs, addresses, or dates of birth in lists, errors, logs, or audit | DTO allowlists; tests on response bodies, error details, and audit content; G1 focus |
| National-ID enumeration through search | Exact 9-digit match only; no partial match |
| Duplicate national ID under concurrency | Unique index is the authority; concurrent test |
| Deactivation racing an account opening | Both write the customer coordination field; fixtures now, T-CON-01 in Stage 07 |
| Creation repeated after an unknown outcome | Client searches by exact national ID first; the server never reruns a body after an unknown commit |
| Slow or unindexed search | Prefix search per S6-04 with `explain` evidence |
| Status shown on stale data | Refetch on `CONCURRENT_MODIFICATION` and unknown outcomes; conditional updates on the server |
| Scope creep into Stages 07 to 10 | S6-01; tabs added only with their APIs |
| 8 GB memory | One heavy process at a time; memory monitor; owner asked to free memory near the limit |

## 13. Carried exceptions (unchanged by Stage 06)

S4-9 deferred (production start refused); no production mail transport; legacy credential remediation open (blocks push and publication, postponed by the owner until the project is complete); screen readers, other browsers, physical devices, Linux, compiled server, GitHub Actions `NOT_TESTED`; manual accessibility review PARTIAL; the open Stage 05 Low and Info findings.

## 14. Owner actions

1. Approve or amend this plan.
2. Decide S6-01 to S6-07.
3. Optionally authorize a documentation commit of the approved plan.
4. Give the explicit start instruction. Stage 06 does not start automatically.
