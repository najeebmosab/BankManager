# 03 — Requirements and Scope

Status: requirements are **APPROVED** unless marked **PROPOSED**. Only the Stage 01 foundation (including `GET /health`) and the Stage 02 [database foundation](../database/README.md) are implemented; no business requirement is. Behavior details are in [09](09_BUSINESS_RULES.md); endpoints in [10](10_API_CONTRACTS.md); traceability in [13](13_ACCEPTANCE_CRITERIA.md).

## 1. Sources and precedence

1. Stage 00B owner approval (resolutions G1–G16 and additional rules) — supersedes earlier text where they differ.
2. Master Engineering Specification.
3. Stage 00A verified findings.

## 2. Functional requirements

### Authentication and self-service

| ID | Requirement |
|---|---|
| FR-AUTH-01 | Employees sign in with email and password, optionally with Remember Me. |
| FR-AUTH-02 | Employees sign out; the session is revoked. |
| FR-AUTH-03 | The session is restored after page refresh and access tokens renew automatically. |
| FR-AUTH-04 | Employees request a password reset and set a new password through a single-use link. |
| FR-AUTH-05 | A new employee sets the initial password through an activation link (G3). |
| FR-AUTH-06 | Employees change their own password; all their sessions are revoked (G11). |
| FR-AUTH-07 | Employees retrieve their identity and current permissions. |
| FR-ME-01 | Every active employee views their profile and edits first name, last name, and phone from the user menu (G9, G11). |

### Dashboard

| ID | Requirement |
|---|---|
| FR-DSH-01 | Show total customer balances, customer count, active accounts, transaction activity, charts, and recent transactions, calculated from stored data. |
| FR-DSH-02 | Each metric, chart, list, and quick action is restricted by permission on the backend (G14). |

### Customers and customer profiles

| ID | Requirement |
|---|---|
| FR-CUS-01 | List customers with server-side search, filtering, sorting, and pagination. |
| FR-CUS-02 | Create customers with generated unique numbers, unique national IDs, and `active` status. |
| FR-CUS-03 | Edit customer information. |
| FR-CUS-04 | Change customer status along allowed transitions; no permanent deletion. |
| FR-PRF-01 | View a customer profile with personal information, linked accounts, and transaction history, each permission-checked. |
| FR-PRF-02 | Show customer activity history only to holders of `auditLogs.view` (G12). |

### Accounts

| ID | Requirement |
|---|---|
| FR-ACC-01 | List and view accounts with their transaction history. |
| FR-ACC-02 | Open `current` or `savings` accounts for active customers with zero balance. |
| FR-ACC-03 | Freeze and unfreeze accounts. |
| FR-ACC-04 | Close active, zero-balance accounts permanently. |

### Financial transactions

| ID | Requirement |
|---|---|
| FR-TXN-01 | Deposit into an account. |
| FR-TXN-02 | Withdraw from an account with sufficient funds. |
| FR-TXN-03 | Transfer between two different internal accounts atomically. |
| FR-TXN-04 | List and view immutable transaction records. |
| FR-TXN-05 | Execute every financial operation idempotently. |
| FR-TXN-06 | Require a review step before confirming a financial operation. |
| FR-TXN-07 | Correct mistakes only through a new compensating transaction with a description. |

### Employees, roles, permissions

| ID | Requirement |
|---|---|
| FR-EMP-01 | List, search, and view employees. |
| FR-EMP-02 | Create an employee with a role; requires `employees.create` and `employees.assignRole` (G1). |
| FR-EMP-03 | Edit employee information, within privilege rules (G2). |
| FR-EMP-04 | Activate and deactivate employees; deactivation revokes sessions. |
| FR-EMP-05 | Assign one role per employee. |
| FR-RBAC-01 | Provide five default roles and custom role creation and editing. |
| FR-RBAC-02 | Delete only unassigned, unprotected roles. |
| FR-RBAC-03 | Enforce permission keys on the backend, deny by default, apply changes to subsequent requests. |
| FR-RBAC-04 | Prevent privilege escalation and protect the System Administrator role and last active administrator (G2, G16). |
| FR-RBAC-05 | Offer a minimal list of assignable roles to authorized assigners (G13). |

### Reports, audit, settings

| ID | Requirement |
|---|---|
| FR-RPT-01 | Financial summary with date filtering. |
| FR-RPT-02 | Customer and account statistics. |
| FR-RPT-03 | Employee activity. |
| FR-AUD-01 | Record sensitive actions, including failed sign-ins, without secrets or unnecessary personal data. |
| FR-AUD-02 | View audit logs read-only with entity, action, employee, and date filters. |
| FR-SET-01 | Every active employee can read the minimum bank settings for display. |
| FR-SET-02 | Holders of `settings.manage` can change the bank name only. Currency and timezone are read-only (G10). |

## 3. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-ARC-01 | Modular monolith, versioned REST under `/api/v1`, thin controllers, rules in services, `app` separate from `server`. |
| NFR-ARC-02 | npm Workspaces, feature-based folders, strict TypeScript, no `any` shortcuts. |
| NFR-DATA-01 | Money as integer agorot; UTC timestamps; Asia/Jerusalem for business dates. |
| NFR-DATA-02 | MongoDB with replica-set transactions; never fall back to non-atomic financial updates. |
| NFR-DATA-03 | Synthetic, repeatable seed data; no known administrator credentials in a public deployment. |
| NFR-SEC-01 | Controls in [11](11_SECURITY_ARCHITECTURE.md). |
| NFR-API-01 | Consistent envelopes, stable error codes, pagination default 20 and maximum 100, allowlisted sorting, deterministic order. |
| NFR-API-02 | OpenAPI and Swagger UI synchronized with implementation. |
| NFR-UX-01 | Midnight Indigo premium design, Modal First, responsive desktop/tablet/mobile. |
| NFR-A11Y-01 | WCAG 2.2 AA, keyboard operation, focus management, reduced motion. |
| NFR-PERF-01 | Indexed server-side queries; targets in [13 §7](13_ACCEPTANCE_CRITERIA.md#7-performance-considerations). |
| NFR-QA-01 | Vitest, React Testing Library, Supertest, Playwright, ESLint, Prettier, GitHub Actions. |
| NFR-DOC-01 | Specifications, ADRs, stage reports, and progress files stay current. |
| NFR-REPO-01 | No secrets, dependencies, or generated output tracked; legacy preserved; no push without approval. |

## 4. Explicit exclusions

Customer-facing banking portal; multiple branches; credit cards; loans and mortgages; overdraft and credit limits; interest; advanced accounting; external bank transfers; currency exchange; real payment integrations; KYC document processing; HR attendance and leave; payroll; shifts; approval workflows; dedicated reversal workflows; permanent customer deletion; direct balance editing; transaction deletion or modification; General Preferences (removed by G10); microservices; Kubernetes; Redis; GraphQL; event sourcing; CQRS; WebSockets; unnecessary enterprise abstractions; Redux or Zustand without approval; real email sending; legacy data migration.

## 5. User roles and permissions

### 5.1 Permission catalog (26 keys, application-defined)

| Module | Keys | Count |
|---|---|---|
| Customers | `customers.view` `customers.create` `customers.update` `customers.manageStatus` | 4 |
| Accounts | `accounts.view` `accounts.create` `accounts.freeze` `accounts.unfreeze` `accounts.close` | 5 |
| Transactions | `transactions.view` `transactions.deposit` `transactions.withdraw` `transactions.transfer` | 4 |
| Employees | `employees.view` `employees.create` `employees.update` `employees.manageStatus` `employees.assignRole` | 5 |
| Roles | `roles.view` `roles.create` `roles.update` `roles.delete` | 4 |
| System | `dashboard.view` `reports.view` `auditLogs.view` `settings.manage` | 4 |

### 5.2 Default role matrix

A = System Administrator, M = Bank Manager, T = Bank Teller, C = Customer Service Officer, U = Auditor.

| Permission | A | M | T | C | U |
|---|:-:|:-:|:-:|:-:|:-:|
| customers.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| customers.create | ✓ | ✓ | | ✓ | |
| customers.update | ✓ | ✓ | | ✓ | |
| customers.manageStatus | ✓ | ✓ | | ✓ | |
| accounts.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| accounts.create | ✓ | ✓ | | ✓ | |
| accounts.freeze | ✓ | ✓ | | ✓ | |
| accounts.unfreeze | ✓ | ✓ | | ✓ | |
| accounts.close | ✓ | ✓ | | ✓ | |
| transactions.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| transactions.deposit | ✓ | ✓ | ✓ | | |
| transactions.withdraw | ✓ | ✓ | ✓ | | |
| transactions.transfer | ✓ | ✓ | ✓ | | |
| employees.view | ✓ | ✓ | | | |
| employees.create | ✓ | ✓ | | | |
| employees.update | ✓ | ✓ | | | |
| employees.manageStatus | ✓ | ✓ | | | |
| employees.assignRole | ✓ | | | | |
| roles.view | ✓ | | | | |
| roles.create | ✓ | | | | |
| roles.update | ✓ | | | | |
| roles.delete | ✓ | | | | |
| dashboard.view | ✓ | ✓ | ✓ | ✓ | ✓ |
| reports.view | ✓ | ✓ | | | ✓ |
| auditLogs.view | ✓ | ✓ | | | ✓ |
| settings.manage | ✓ | | | | |
| **Total** | **26** | **20** | **7** | **11** | **6** |

Bank Manager holds no `roles.*` key (OI-01, **APPROVED**). Without `roles.view`, the interface hides the role filter.

**Consequence of G1 (APPROVED, intentional):** the default Bank Manager holds `employees.create` but not `employees.assignRole`, so cannot complete employee creation. The UI does not offer the create action to such a user. Authorization must not be weakened to change this.

## 6. Approved resolutions G1–G16

| ID | Decision (summary) | Specified in |
|---|---|---|
| G1 | Employee creation needs `employees.create` and `employees.assignRole` | BR-EMP-02; API-30 |
| G2 | Privilege checks on target and result for all administrative employee and role operations; self-service excludes privileged fields | BR-RBAC-03/04, BR-EMP-03/04 |
| G3 | Activation link sets the initial password | BR-AUTH-07 |
| G4 | Token metadata embedded in `employees`; atomic single use; nine collections retained | [08](08_DATABASE_DESIGN.md); BR-AUTH-08 |
| G5 | Explicit write conflicts through shared documents, bounded retries, revalidation | BR-CON-01..07 |
| G6 | Random prefixed identifiers, unique indexes, bounded collision retry, no counters | BR-ID-01 |
| G7 | Atomic refresh rotation, safe concurrent handling, client coordination is not a security boundary | BR-AUTH-04/05 |
| G8 | bcrypt; minimum 15 characters; 72-byte UTF-8 limit; no truncation; common-password blocking | BR-AUTH-06 |
| G9 | `PATCH /api/v1/auth/me` and `GET /health`; 49 + 1 = 50 | API-05, API-50 |
| G10 | ILS and Asia/Jerusalem fixed and read-only; bank name editable; no General Preferences | BR-SET-01 |
| G11 | Profile and password change for every active employee | BR-EMP-08 |
| G12 | Customer activity from the audit-log API with `auditLogs.view` | BR-AUD-05; API-47 |
| G13 | `GET /roles?assignable=true` minimal mode | BR-RBAC-07; API-34 |
| G14 | Permission-aware dashboard enforced on the server | BR-RPT-05 |
| G15 | Max transaction 100,000,000; balance 0..1,000,000,000 agorot | BR-LIM-01..03 |
| G16 | Protected System Administrator identified by immutable system identifier | BR-RBAC-05/06 |

Additional approved rules: customer lifecycle (BR-CUS-04), account lifecycle (BR-ACC-03..05), idempotency (BR-IDM), nested resource permissions (BR-RBAC-08), audit rules (BR-AUD), development email (BR-AUTH-10), synthetic data with nine-digit national IDs (BR-CUS-02).

## 7. Accepted limitations

- Unicode passwords are bounded by 72 UTF-8 bytes; long non-Latin passphrases may be rejected (G8).
- A refresh response lost in transit ends the session and requires signing in again ([11 §4](11_SECURITY_ARCHITECTURE.md#4-session-lifecycle-and-refresh-rotation)).
- In-memory rate limiting assumes a single server instance.
- Closing the browser tab discards an unresolved financial operation; the employee must check transaction history before repeating it.

## 8. Deferred

| Item | Until |
|---|---|
| bcrypt work factor benchmark | Stage 04 |
| Deployment target and independent final testing | After Stage 11 |

## 9. Open items register

Entries are **PROPOSED** unless marked **APPROVED**: the specification does not settle them. A proposal is written into the specifications for coherence. The owner must confirm each no later than the listed stage. Approval records a decision; it does not mean that the behaviour is implemented or tested.

| ID | Proposal | Confirm by |
|---|---|---|
| OI-01 | **APPROVED** (Stage 02). Bank Manager excludes all `roles.*` keys, including `roles.view`: 20 keys, no `employees.assignRole`. Creating an employee needs `employees.create` and `employees.assignRole`; the role filter is hidden without permission. | 02 |
| OI-02 | **APPROVED** (Stage 04A, 2026-11-30). Activation link lifetime 24 hours; an expired one is reissued by the employee through forgot-password. No new endpoint. | 04 |
| OI-03 | **APPROVED** (Stage 04A, 2026-11-30). Administrative employee endpoints reject self-targeted role and status changes. Deactivation clears tokens. (The email-change part is superseded by OI-27: no application API changes a sign-in email.) | 04 |
| OI-04 | **APPROVED** (Stage 02). The protected role is identified by its immutable `systemKey`; through the API it cannot be renamed, deleted, or have permissions removed, and only its holders may assign it. A custom role with the same permissions does not count as it. The last administrator is protected. Internal seed maintenance and coordination writes are allowed. A unique partial index covers `systemKey`. | 02 |
| OI-05 | **APPROVED** (Stage 09 closure, 2026-12-05, owner decision D9-01). Dashboard permission map in BR-RPT-05; implemented as written (unauthorized fields absent and their queries not run; activity and recent transactions need `transactions.view`). | 09 |
| OI-06 | **APPROVED** (Stage 09 closure, 2026-12-05, owner decision D9-01). `reports.view` alone grants all four aggregate reports, including minimal employee identity in employee activity. | 09 |
| OI-07 | **APPROVED** (Stage 06, 2026-12-03, owner decision S6-02). Embedded summaries: account responses include the customer summary (`CustomerSummary`: ID, customer number, first and last name only) only with `customers.view`; transaction and audit responses include minimal performer identity (`EmployeeRef`); transaction responses include account numbers; balance snapshots need `accounts.view`. An embedded summary never carries a field that the embedding permission does not already allow, and never a national ID, contact data, date of birth, or address. Customer responses (API-09 to API-13) embed nothing. Applies to the account, transaction, and audit contracts as their stages implement them. | 06 |
| OI-08 | **APPROVED** (Stage 04A, 2026-11-30). Refresh grace window 10 seconds issuing no credentials; MAC-protected token format. | 04 |
| OI-09 | **APPROVED** (Stage 04A, 2026-11-30). Rate limit values and keys in [11 §11](11_SECURITY_ARCHITECTURE.md#11-rate-limiting), including a 5-minute reissue cooldown for recovery and activation links. | 04 |
| OI-10 | **APPROVED** (Stage 02). [08 §4.1](08_DATABASE_DESIGN.md#41-customers): names 1–50; email at most 254, not unique; phone optional `+` and 7–15 digits; national ID exactly 9 digits, unique, editable with `customers.update` and audited without raw values, masked in lists (last four visible), full only in authorized detail, searched only by the exact 9 digits; single-line address at most 200; date of birth a real past date within 120 years; no minimum age; address and date of birth required; synthetic data only; no KYC. | 02 |
| OI-11 | **APPROVED** (Stage 07 closure, 2026-12-03, owner decision D7-01). Freeze, unfreeze, and close are allowed regardless of customer status (they move no money), subject to the account's own status and zero-balance rules. | 07 |
| OI-12 | **APPROVED** (Stage 02). Crockford Base32, 8 characters, existing prefixes, cryptographically secure source, unique indexes. Totals including the first: 5 identifier attempts, 5 transaction-body attempts with 5–100 ms jittered backoff, 3 commit calls when the commit result is unknown. A collision counts against the identifier budget. An unknown commit result never causes the body to run again. | 02 |
| OI-13 | **APPROVED** (Stage 04A, 2026-11-30). Compromised-password blocking uses a local list only; no external breach service. This narrows the master text "common and compromised". The source of a compromised-password list is **DEFERRED** (S4-9, [interim policy](11_SECURITY_ARCHITECTURE.md#6-password-security-and-employee-activation)); production deployment is not approved until it is decided. | 04 |
| OI-14 | **APPROVED** (Stage 01). `/api/docs` and `/api/openapi.json` are documentation routes outside the 50-endpoint count; enabled locally, disabled when `NODE_ENV=production` unless later approved. | 01 |
| OI-15 | **APPROVED** (Stage 09 closure, 2026-12-05, owner decision D9-01). Report range at most 366 days, both ends included; dashboard activity ranges of 7, 30, or 90 days. | 09 |
| OI-16 | **APPROVED** (Stage 06, 2026-12-03, owner decision S6-03). Customer activity history shows audit events whose entity is the customer (`entityType` `Customer`); account and transaction events are found through their own entity filters. Stage 06 writes `customer.created`, `customer.updated`, and `customer.status_changed` with the customer as entity; the Activity section is built in Stage 10. | 06 |
| OI-17 | **APPROVED** (2026-11-28, with the visual design). Accessible color variants in [04 §2](04_DESIGN_SYSTEM.md#2-color-tokens) and the [design colors](../design/foundations/colors.md). | 03 |
| OI-18 | **APPROVED** (Stage 04A, 2026-11-30). The first administrator is created by a development seed using an environment-provided password; the seed runs only in explicit development or test mode. A public-deployment bootstrap is deferred. | 04 |
| OI-19 | **APPROVED** (Stage 01). `/health` is a liveness check only and reports no dependency detail; database readiness is deferred (not added in Stage 02, which checks the database at startup only). | 01 |
| OI-20 | **APPROVED** (Stage 04A, 2026-11-30). Role permission changes apply on the next request without revoking sessions. | 04 |
| OI-21 | **APPROVED** (Stage 02). Additions in [08 §6](08_DATABASE_DESIGN.md#6-additions-to-the-master-field-lists); explicit version fields with the Mongoose version key disabled; `guardVersion` only on the protected role; coordination-only writes do not change `updatedAt`; employees index `{createdAt, _id}`. Refresh protocol decisions remain with Stage 04. | 02 |
| OI-22 | **APPROVED** (Stage 02). The five default roles are seeded only on first bootstrap; deleted ordinary roles are never recreated and edits are never overwritten. Every run ensures the permission catalog, the protected role, and settings (never reset), fails safely on a conflicting protected identity or inconsistent state, and is atomic and repeatable. Bank name `BankManager`. No employee, credential, or audit record is seeded. | 02 |
| OI-23 | **APPROVED** (Stage 04A, 2026-11-30). Authentication parameters: HS256; browser-session cookie without Remember Me; `__Secure-` cookie prefix; CSRF header `X-BankManager-CSRF`; bcrypt cost floor 12 with a target of about 250 ms; identical sign-in failure for every cause. | 04 |
| OI-24 | **APPROVED** (body limit in Stage 01 Closure; the rest in Stage 02). 100 KB (102,400 bytes) body limit; compressed request bodies refused; `error.details` with field and message only, never submitted sensitive values; `Idempotent-Replayed: true` header, exposed through CORS where needed; transaction description required (1–200); search at most 100 characters; recent transactions 1–20 (default 10); role name 2–60, description at most 250; bank name 2–100; settings update metadata only with `settings.manage`; employee report covers employees with at least one transaction, sorted by last name or employee number. The two-minute wait is only a user-interface escalation threshold: it never authorizes a new idempotency key or a replacement operation while the outcome is unknown, and no timeout, reload, failure, or expired wait may permit duplicate execution. Recovery is implemented and tested in Stage 08. | 02 |
| OI-25 | Presentation and operations. **APPROVED** with the visual design on 2026-11-28: breakpoints and line heights. **APPROVED** (Stage 04A, 2026-11-30): development proxy (S4-1). Still proposed: English left-to-right interface; indefinite audit retention; performance targets. | 03 |
| OI-26 | **APPROVED** (Stage 05, 2026-12-03). Employees with equal permissions, including two System Administrators, may administer each other, subject to every protected-role, self-operation, authority, and last-administrator restriction. | 05 |
| OI-27 | **APPROVED** (Stage 02, design). The employee sign-in and recovery email cannot be changed through any ordinary application API, including `PATCH /employees/:id` and the own profile, and administrators cannot bypass this. Existing escalation rules remain; password hashes, credential tokens, and session hashes are never exposed. A verified email-change process needs separate approval; no endpoint or permission is added now. Runtime verification (T-SEC-27): **PASS** for the employee administration APIs at the Stage 05 closure (2026-12-03, [closure](../reports/STAGE_05_FINAL_CLOSURE_REPORT.md)); repeat for later APIs. | 02 |
| OI-28 | **APPROVED** (Stage 01 Closure). An unmatched method or path answers 404 with the code `ROUTE_NOT_FOUND` in the standard error envelope. It is distinct from the entity codes of `:id` routes. | 02 |
