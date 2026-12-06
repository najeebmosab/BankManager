# Stage 10 report — Settings and audit logs

Date: 2026-12-06. Result: **engineering complete; closed with owner acceptance exceptions** ([closure](STAGE_10_FINAL_CLOSURE_REPORT.md)). Plan: [plan](../progress/STAGE_10_PLAN.md); decisions: [register](../progress/STAGE_10_DECISION_REGISTER.md).

## 1. Delivered

| Item | Where | Notes |
|---|---|---|
| API-47 `GET /audit-logs` | `server/src/modules/audit-logs/` | `auditLogs.view`; read only; filters `entityType`, `entityId`, `action`, `employeeId`, `from`, `to`; sort `createdAt` then `_id`; minimal employee reference; no entity names |
| API-48 `GET /settings` | `server/src/modules/settings/` | any signed-in employee; `updatedBy` and `updatedAt` only with `settings.manage` |
| API-49 `PATCH /settings` | same | `settings.manage`, live check inside the transaction, one transaction with the `settings.updated` audit entry; an unchanged name writes and audits nothing |
| `settings.updated` audit rule | `audit-writer.ts` | `entityType: settings`, null `entityId`, allowlist `bankName` |
| SET-01 | `client/src/features/settings/` | bank name form with unsaved-changes guard; read-only currency and time zone; last update |
| AUD-01, AUD-02 | `client/src/features/audit-logs/` | filters in the address, entry dialog, reusable `ChangeDiff`; Employee filter only with `employees.view` |
| CUS-05 | customer profile Activity tab | only with `auditLogs.view` |
| PRF-01, PRF-02 | `client/src/features/profile/` | uses API-04, 05, 08; a password change ends the session and shows the AUTH-01 `password-changed` notice |
| Bank name in the shell | `AppShell` | from API-48, with the product name as fallback |
| OpenAPI | `openapi-system.ts` | 55 operations |

No new dependency, collection, index, permission, or business rule.

## 2. Audit completeness review (R4-2)

Every action of BR-AUD-02 has a writer: `auth.login.failed` (`recordSignInFailure`), `transaction.*` (financial template), `settings.updated` (new), and the others in their modules, all through `writeAudit` inside the business transaction. **R4-2 is accepted without a new action** (D10-01): a session replaced at sign-in is recorded by the `auth.login.succeeded` entry written in the same transaction.

## 3. Verification (fresh, final source)

See the [test plan](STAGE_10_TEST_PLAN.md) §4.

## 4. Deviations and limits

- The development preview (`/?permissions=`) has no session, so PRF-01 shows a placeholder there (D10-09).
- Visual comparison with the approved captures is by automated captures at 390, 768, 1440, 1920, 2560; the owner has not inspected them (waived).
- Human accessibility audit, screen readers, other browsers and devices remain deferred to Stage 11 (see its report).
