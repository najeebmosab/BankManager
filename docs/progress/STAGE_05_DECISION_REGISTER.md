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
