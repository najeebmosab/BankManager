# Stage 05 — decision register

Final owner decisions recorded on **2026-12-03** (Stage 05 approval and implementation authorization). These are explicit final owner decisions, the highest level of [instruction precedence](../../CLAUDE.md#instruction-precedence). Approval records a decision; it does not mean that the behaviour is implemented or tested.

| ID | Subject | Decision | State |
|---|---|---|---|
| Plan | [Stage 05 plan](STAGE_05_PLAN.md) | Approved; work packages 0 to 8 authorized | APPROVED |
| OI-26 | Peers with equal permissions | Option a: employees with equal permissions, including System Administrators, may administer each other, subject to all protected-role, self-operation, authority, and last-administrator restrictions | APPROVED |
| Q-03 | Own name and phone through API-31 | Option a: allowed; self role and status changes stay forbidden (`SELF_OPERATION_FORBIDDEN`) | APPROVED |
| Q-04 | `LAST_ADMINISTRATOR` | Option a: retained and enforced on the server, including under concurrent administrative requests (T-CON-03) | APPROVED |
| Q-05 | A custom role without permissions | Option b: every custom role holds at least one valid permission key; otherwise `VALIDATION_ERROR` | APPROVED |
| allowedActions | Employee and Role `allowedActions` | Computed by the server from the current actor's authority; the client uses it for presentation only; every operation enforces authorization independently | APPROVED |
| Checkpoint | Documentation commit | A local documentation-only commit of the plan, decisions, handoff, and project documents; no push | APPROVED |

### Final corrections authorization (owner, 2026-12-03)

| ID | Subject | Decision | State |
|---|---|---|---|
| P5-01 | List totals on EMP-01 and ROL-01 | Option a: the shared API client keeps the `pagination` metadata and both tables show the server totals, backward compatible with existing consumers and authentication flows. Implemented as an opt-in `envelope` mode of `lib/api-client.ts` with `pageSchema`; every other caller still receives `data` only | APPROVED (implemented) |
| C-01 | `IDENTIFIER_GENERATION_FAILED` copy | "The employee was not created" / "A unique employee number could not be generated, so nothing was saved. Try again." (`features/employees/admin/admin-failure.ts`) | APPROVED |
| C-02 | Unknown permission keys on a role | The role form warns about keys this client does not know (`features/roles/role-model.ts`, `RoleFormDialog.tsx`) | APPROVED |
| C-03 | Editing a role with unknown keys | Blocked (fields read-only, Save disabled, no request), so no permission can be lost by accident | APPROVED |
| C-04 | "Read-only for your role" notice (G3 F8) | Fix it from the server's `allowedActions` only, without duplicating authorization rules in the client. Implemented as a neutral "View only" notice on EMP-D0 and ROL-02: "No changes to this employee/role are available to your account. What you can change depends on your permissions and on the employee's role / the permissions this role holds." The prototype title "Read-only for your role" is replaced because the client cannot know the reason (copy deviation V10, for owner review) | APPROVED (implemented; copy for review) |
| C-05 | Remaining visual differences | Resolve the matrix breadcrumb (V2), permission group headings (V6), and matrix header cells and check marks (V7) | APPROVED (implemented) |

### Closure decisions (owner, 2026-12-03)

| ID | Subject | Decision | State |
|---|---|---|---|
| Acceptance | Stage 05 manual acceptance | 16 of 16 checks PASS (owner-reported); implementation, functionality, UI/UX, and responsive design approved without further cosmetic changes ([owner acceptance](../reports/STAGE_05_OWNER_ACCEPTANCE_REPORT.md)) | APPROVED |
| V9 | ROL-02 crumb "Roles & Permissions / Role details" (not the role name) | Accept as implemented; no change | APPROVED |
| V10 | "View only" notice in place of "Read-only for your role" (C-04) | Accept as implemented; no change | APPROVED |
| V11 | EMP-02 (activation status) crumb shows "Employees" | Accept as implemented; no change | APPROVED |
| Closure | Close Stage 05 after the closure checks; one local commit | Authorized; no push, merge, rebase, or deployment | APPROVED |
| Publication | GitHub publication | Postponed until the whole project is complete and the publication blockers are resolved | APPROVED (postponed) |
| Stage 06 | Customer management | Planning only; implementation waits for explicit owner approval | APPROVED (planning only) |

## Specification texts updated on 2026-12-03

| Decision | Text updated |
|---|---|
| OI-26 | [03 §9](../specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register) OI-26 marked APPROVED; [09](../specifications/09_BUSINESS_RULES.md) BR-EMP-03; [11 §8](../specifications/11_SECURITY_ARCHITECTURE.md#8-dynamic-rbac-and-escalation-prevention); [ADR-008](../decisions/ADR-008-dynamic-rbac.md) status and consequences |
| Q-03 | BR-EMP-04 (earlier text: "Own name and phone change through self-service", which could be read as excluding API-31); [10 §7](../specifications/10_API_CONTRACTS.md#7-employees) API-31; design approval status Q-03 |
| Q-04 | BR-RBAC-06 rejection line; design approval status Q-04 |
| Q-05 | BR-RBAC-09; [10 §8](../specifications/10_API_CONTRACTS.md#8-roles-and-permissions) API-37 and API-38 bodies; design approval status Q-05 |
| allowedActions | [10 §2](../specifications/10_API_CONTRACTS.md#2-data-transfer-objects) note under the DTO table |
| All | [13](../specifications/13_ACCEPTANCE_CRITERIA.md) note under the security criteria (AC-SEC-05, 06) |

No approved behaviour other than these decisions changed. Carried exceptions are unchanged: S4-9 DEFERRED, no production mail transport, legacy credential remediation open, the listed platforms `NOT_TESTED`.

## Implementation decisions taken during Stage 05

Engineering choices consistent with the specifications, recorded as they arise. Anything that changes approved behaviour goes to the owner first.

| ID | Decision | Reason |
|---|---|---|
| I-01 | API-34 is registered with `authenticated` access; its handler requires `roles.view` (default mode) or `employees.assignRole` (assignable mode) before parsing anything. The route walker lists it as `authenticated` | One route, two documented permissions; a fixed declaration cannot express "one of two modes". Deny by default still holds: every request needs one of the keys |
| I-02 | A query with `assignable` and any other value or parameter answers `VALIDATION_ERROR` (after the assignable-mode permission check) | "No other parameters" in 10 §8 |
| I-03 | **Withdrawn** (G1 finding F1): API-31 writes name and phone conditionally on the employee version and role **and increments the version**, as BR-EMP-03 requires. The earlier choice not to increment would have overridden an approved rule | Specification precedence |
| I-04 | Every administrative mutation also confirms that the requesting session is still live (`claimLiveSession`) and re-reads the actor's permissions inside the transaction, refusing with `SESSION_REVOKED` or `FORBIDDEN` | A request that was in flight when the actor was deactivated, reassigned, or signed out cannot complete |
| I-05 | Unchanged edits (API-31, API-38) and assigning the current role again (API-33) write and audit nothing and answer 200 | Mirrors self-service; avoids empty audit entries |
| I-06 | Audit content: `employee.updated` (first and last name, phone redacted), `employee.status_changed` (status), `employee.role_changed` (role ID), `role.created` and `role.updated` (name, description, permission keys as one comma-separated text in catalog order), `role.deleted` (name) | Q-09 shape; allowlisted per action |
| I-07 | The activation mail of API-30 is sent after the commit as background work; a mail failure is logged without request data and leaves the employee pending (reissue through forgot password, OI-02) | Same pattern as API-06; the creation itself is committed |
| I-08 | Role list default sort `name` ascending (case-insensitive collation); employee list default `createdAt` descending; `lastName` sorts by last then first name; every sort ends with `_id` | 10 §1.2 and the EMP-01 page specification |
| I-09 | API-35 returns the application-owned catalog (`permission-catalog.ts`), which the seed synchronizes into the database | The catalog is defined by the application (03 §5.1); no API changes it |
| I-10 | A malformed `:id` answers 400 `VALIDATION_ERROR`; a well-formed unknown ID answers the entity code | 10 §1 (IDs are 24-character hex) and §1.3 |
| I-11 | The shared record card (`components/data-table/DataTableRecords.tsx`, Stage 03B) keeps a title width of at least `min(100%, 10rem)`, so badges wrap before a name breaks inside a word | Defect found in the G2 visual comparison (V5); no layout change when everything fits |
| I-12 | The shell route handle gains declarative search-parameter `views` (`layouts/route-handle.ts`, `use-shell-route.ts`): `/roles?role=` shows "Roles & Permissions / Role details" and `/roles?view=matrix` shows "Roles & Permissions / Permission matrix", the first match winning as on the page. Applied after the permission presentation rule | Resolves V2 (C-05). The role name itself is not shown in the crumb (V9) |
| I-13 | A role update that would leave a custom role without permissions is not re-checked in the service: Q-05 is enforced on input (`.min(1)`), and such a stored role can only arise from direct data or a removed catalog key | Independent security re-review, Low (R-F3); accepted, recorded |

## Pending owner decisions (Stage 05)

| ID | Question | Options | State |
|---|---|---|---|
| P5-01 | List totals ("1–10 of 10", "Page 1 of N") on EMP-01 and ROL-01, as in the approved references. The server returns `pagination` (10 §1.2), but the shared `client/src/lib/api-client.ts` keeps only `data`. A change to that shared file was refused by the permission system during WP6 and was not repeated | **a)** authorize a small change to `lib/api-client.ts` that also returns `pagination`, and show the totals; **b)** accept the lists without totals for Stage 05 | Resolved: option a approved on 2026-12-03 (see above) |
