# Stage 07 — session checkpoint

Resume point for a new session or after an interruption. Newest entry first. Recover context from [CLAUDE.md](../../CLAUDE.md), [project status](PROJECT_STATUS.md), [next tasks](NEXT_TASKS.md), the [plan](STAGE_07_PLAN.md), the [decision register](STAGE_07_DECISION_REGISTER.md), and this file.

## Closure (2026-12-03, night)

Stage 07 is **CLOSED**: the owner completed the combined manual acceptance and approved D7-01, D7-04, D7-12 and the closure ([owner acceptance](../reports/STAGE_07_OWNER_ACCEPTANCE_REPORT.md), [final closure](../reports/STAGE_07_FINAL_CLOSURE_REPORT.md)). Committed locally; not pushed. This checkpoint is historical; Stage 08 is not started.

## Authorization (2026-12-03)

- Accelerated workflow (Stage 06 register P6-05 to P6-08): Stage 06 is IMPLEMENTATION COMPLETE — ACCEPTANCE DEFERRED and checkpointed in local commit `559ba90` (not a closure). Stage 07 is authorized before Stage 06 acceptance. Both end at one combined owner acceptance gate.
- Routine engineering decisions are delegated (recorded as D7-xx); business rules, security guarantees, schemas, dependencies, financial integrity, and scope still need the owner.
- Not authorized: push, deployment, paid services, destructive database operations, Stage 08, closing Stage 06 or 07, cosmetic redesign, weakening security or tests.

## Work package state

| # | Package | State |
|---|---|---|
| 0 | Stage 06 checkpoint, context, plan | Done (`559ba90`) |
| 1 | Server API-14, 16 to 22 | Done |
| 2 | Client | Done (frontend sub-agent; verified by the main agent) |
| 3 | End-to-end specs | Done: `accounts.spec.ts`, `accounts-visual.spec.ts`; Stage 06 specs updated for the open-account list |
| 4 | Independent reviews | Done: backend, frontend, re-review; no Critical or High; all fixes applied ([code review](../reports/STAGE_07_CODE_REVIEW.md)) |
| 5 | Combined regression | Done: every gate PASS; `test:e2e` 63 of 63 in seven parts ([report §5](../reports/STAGE_07_REPORT.md#5-verification)) |

**State: ready for the owner's combined manual acceptance** ([checklist](../reports/STAGE_06_07_MANUAL_ACCEPTANCE.md)). Stage 07 is uncommitted. Nothing runs: no project process is left.

## Log

### 2026-12-03 — WP2 to WP5 (combined verification complete)

- Client delivered by the frontend sub-agent: `client/src/features/accounts/**` (ACC-01 to ACC-04, ACC-D1 to D4, CUS-03 Accounts, CUS-D5 list), plus routes and the customer profile and status dialog.
- Reviews: R7-B (backend), R7-F (frontend), R7-RR (re-review). The fixes are applied; R7-RR1 was fixed by the main agent.
- End-to-end: `data-tool.ts` gains `account-state`; new `accounts.spec.ts` and `accounts-visual.spec.ts`; `customers.spec.ts` and `customers-visual.spec.ts` were updated for the CUS-D5 list, plus a variant without `accounts.view`.
- Regression evidence: `<dev-root>\tools\verify-stage07\final`.
  - A single full `test:e2e` run is stopped by the memory guard.
  - The suite passed in seven parts, each with fresh processes.
- Documents:
  - [Stage 07 report](../reports/STAGE_07_REPORT.md);
  - [code review](../reports/STAGE_07_CODE_REVIEW.md);
  - [combined checklist](../reports/STAGE_06_07_MANUAL_ACCEPTANCE.md);
  - updates to the Stage 06 report, PROJECT_STATUS, and NEXT_TASKS.

### 2026-12-03 — WP1 server (main agent)

- New: `server/src/modules/accounts/account.{schemas,dto,service,controller,routes}.ts` and `account.schemas.test.ts`; `server/src/modules/transactions/transaction.dto.ts`; `server/src/docs/openapi-accounts.ts`; `server/src/tests/database/accounts.db.test.ts`, `accounts-explain.db.test.ts`.
- Changed: `api-v1.router.ts`, `shared/errors.ts` (3 codes), `shared/list-query.ts` (`pagedQueryShape`), `audit-writer.ts` (4 account actions) and its test, `docs/openapi.ts`, `openapi-administration.ts` (tag), `docs.test.ts`, `route-access.test.ts`, `errors.test.ts` (unimplemented-route example now `/api/v1/transactions`), `tests/e2e/data-tool.ts` (test-only balance on account fixtures, T-FIN-20).
- No schema, validator, index, or dependency change. `explain` on 20,000 accounts and 5,000 movements: every list sort and filter uses an existing index; evidence `<dev-root>\tools\verify-stage07\wp1\account-explain.json`.
- Race tests (T-CON-01, closure versus a balance change) accept either the business refusal or `CONCURRENT_MODIFICATION`: which one ends a write conflict depends on whether the bounded retries (BR-CON-06) outlast the competing transaction; both are correct, and the invariant is asserted.
