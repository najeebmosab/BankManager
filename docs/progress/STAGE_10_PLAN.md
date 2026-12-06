# Stage 10 plan — Settings and audit logs

Written 2026-12-06 under the owner's combined authorization of Stages 10 and 11 (routine technical decisions delegated). Status: **implemented**; see the [report](../reports/STAGE_10_REPORT.md).

## Scope (12 §Stage 10)

| Item | Delivered |
|---|---|
| API-47 `GET /audit-logs` | `server/src/modules/audit-logs/` (schemas, DTO, service, route), permission `auditLogs.view`, read only |
| API-48 `GET /settings`, API-49 `PATCH /settings` | `server/src/modules/settings/`, one transaction with `settings.updated` audit |
| SET-01 | `client/src/features/settings/` |
| AUD-01, AUD-02 | `client/src/features/audit-logs/`; reusable `components/data-display/ChangeDiff.tsx` |
| CUS-05 | Activity tab of the customer profile, only with `auditLogs.view` |
| PRF-01, PRF-02 | `client/src/features/profile/` over API-05 and API-08 (Stage 04 APIs) |
| AUTH-01 `password-changed` | New sign-out reason and notice |
| Bank name in the shell | `AppShell` reads API-48 |
| Audit completeness review | Every action of BR-AUD-02 has a writer (see the report §4) |

## Design

- Settings update: `confirmLiveActor(['settings.manage'])` → read → conditional write on the stored name → `writeAudit('settings.updated', entityId: null)`. A no-op writes and audits nothing. Concurrent updates: last write wins (08 §3); the conditional filter turns a lost race into `CONCURRENT_MODIFICATION`.
- `settings.updated` entries have `entityType: settings` and a null `entityId` (08 §4.8); the writer enforces both directions.
- Audit viewer: filters `entityType`, `entityId` (needs `entityType`), `action`, `employeeId`, `from`, `to` (Asia/Jerusalem business dates, both included); sort `createdAt` then `_id`; page size at most 100; every filter combination has a prefix index (08 §4.8). Entities are returned as IDs only; the employee is the minimal `EmployeeRef`.
- No new dependency, collection, permission, or index.

Decisions are in the [decision register](STAGE_10_DECISION_REGISTER.md).
