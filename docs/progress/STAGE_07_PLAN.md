# Stage 07 — Bank accounts: implementation plan

Status: **AUTHORIZED** by the owner on 2026-12-03 (accelerated workflow, Stage 06 decisions P6-05 to P6-08). Stage 07 starts before Stage 06 manual acceptance; both stages end at one combined owner acceptance gate. Stage 08 is not started.

## 1. Scope

| Item | Contract | Pages |
|---|---|---|
| Customer accounts | API-14 `GET /customers/:id/accounts` (`customers.view` + `accounts.view`) | CUS-03 (profile Accounts section); the open-account list of CUS-D5 (S6-01) |
| Account list | API-16 `GET /accounts` | ACC-01 |
| Account details | API-17 `GET /accounts/:id` | ACC-02, ACC-04 |
| Open account | API-18 `POST /accounts` | ACC-D1 |
| Freeze, unfreeze | API-19, API-20 | ACC-D2, ACC-D3 |
| Close | API-21 | ACC-D4 |
| Account history | API-22 `GET /accounts/:id/transactions` (`accounts.view` + `transactions.view`), read only | ACC-03 |

Rules: BR-ACC-01 to 07, BR-ID-01, BR-CON-02, 03, BR-RBAC-08, BR-AUD-01 to 03, BR-CUS-04 (open-account block), OI-07, OI-11. Tests: T-DOM-02, 03, 04, 11; T-CON-01; T-SEC-22; T-FIN-20. Acceptance: AC-FUN-06; AC-FUN-05 (partial).

**Not in scope:** deposits, withdrawals, transfers, transaction details (TXN-02), API-15, API-23 to API-27, money actions on account pages (Stage 08), the Transactions and Activity profile sections (Stages 08 and 10).

## 2. Existing foundation (Stage 02)

`accounts` collection, validator, and indexes (08 §4.2); `transactions` collection (08 §4.3); `touchActiveCustomer` (08 §7); identifier generation with bounded retry (`runTransactionWithIdentifier`); audit actions `account.opened`, `frozen`, `unfrozen`, `closed` in the audit model. **No schema, validator, or index change is planned.**

## 3. Work packages

| # | Package | Owner |
|---|---|---|
| 0 | Stage 06 checkpoint commit; context recovery; this plan | Main |
| 1 | Server: API-14, 16 to 22, errors, audit rules, OpenAPI, unit and database tests (including T-CON-01 and `explain` evidence) | Main (backend) |
| 2 | Client: ACC-01 to ACC-04, ACC-D1 to D4, CUS-03, CUS-D5 open-account list, navigation | Frontend sub-agent (owns `client/src/features/accounts/**`, `client/src/features/customers/**`, `client/src/app/routes.tsx`, `client/src/layouts/app-pages.ts`) |
| 3 | End-to-end specs and data-tool fixtures | Main |
| 4 | Independent backend security and frontend QA reviews; fixes; re-review | Read-only sub-agents |
| 5 | Combined Stage 06 and 07 regression; consolidated manual checklist | Main |

Memory: one heavy process at a time through `<dev-root>\tools\verify-stage07\run-gate.ps1` (copy of the Stage 06 runner, same thresholds); project processes stopped after each task.

## 4. Decisions

Delegated decisions are recorded in the [Stage 07 decision register](STAGE_07_DECISION_REGISTER.md).
