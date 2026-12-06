# Stage 10 decision register

All decisions are routine technical decisions delegated by the owner on 2026-12-06 and consistent with the approved specifications. Status `APPROVED` means within that delegation; none changes a business rule.

| ID | Decision | Reason |
|---|---|---|
| D10-01 | **R4-2 accepted, no new audit action.** A session replaced at sign-in is not audited separately; the sign-in entry `auth.login.succeeded` is written in the same transaction as the replacement. | BR-AUD-02 is an approved closed catalog; adding an action changes approved behaviour. |
| D10-02 | `updatedBy` of API-48 is a minimal `EmployeeRef` (`id`, `employeeNumber`, `firstName`, `lastName`) or `null`, only with `settings.manage`. | 10 §2 names `updatedBy` without a shape; the minimal reference is the one other DTOs use. |
| D10-03 | The audit viewer returns `entityId` and `entityType` only; it never resolves entity names. | No disclosure of customer or account data to an auditor beyond `auditLogs.view` (BR-RBAC-08). |
| D10-04 | API-47 sort is `createdAt` only (`order` default `desc`); the tie-breaker is `_id` in the same direction. | 10 §11, 10 §1.2. |
| D10-05 | An employee filter without `employees.view` is possible only from an entry's employee reference, and its chip is removable (AUD-01). | The page specification. |
| D10-06 | Settings name validation: trimmed, 2 to 100 code points, one line, and recordable by the audit writer. | 08 §4.9, BR-AUD-03. |
| D10-07 | PRF-02 success ends the session through the session controller (`endAfterPasswordChange`) and signs out other tabs by the existing announcement. | API-08 revokes all sessions. |
| D10-08 | The e2e `reset` command also inserts the settings record, as the seed does. | Every journey reads the settings (shell). |
| D10-09 | PRF-01 shows no profile in the development preview (no session). | The preview has no signed-in employee. |
| D10-10 | **Historical limitation:** entries written before Stage 10 are never rewritten; the viewer shows them as stored. Entries for deleted or unknown employees show `employee: null` (shown as "Not signed in"). Employees are never deleted, so this does not occur in practice. | Audit records are immutable. |
