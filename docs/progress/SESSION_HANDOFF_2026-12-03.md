# Session handoff — 2026-12-03 (end of day)

## Update: Stages 06 and 07 closed; Stage 08 handoff (2026-12-03, night)

This section supersedes the rest of this file. The older sections below are kept as history.

### State

| Item | Value |
|---|---|
| Stage 06 — Customers | **CLOSED** 2026-12-03 ([owner acceptance](../reports/STAGE_06_OWNER_ACCEPTANCE_REPORT.md), [final closure](../reports/STAGE_06_FINAL_CLOSURE_REPORT.md)) |
| Stage 07 — Bank accounts | **CLOSED** 2026-12-03 ([owner acceptance](../reports/STAGE_07_OWNER_ACCEPTANCE_REPORT.md), [final closure](../reports/STAGE_07_FINAL_CLOSURE_REPORT.md)) |
| Commits | Local only, on `rebuild/v2`; hashes in [PROJECT_STATUS](PROJECT_STATUS.md). **Not pushed**; publication waits until the whole project is complete |
| Stage 08 | **Not started.** It needs the owner's plan approval and the financial decisions below |
| Processes | None. The owner's `npm run dev` had already ended; the development database was stopped with `npm run db:stop` |
| Development data | Preserved, never reset or reseeded: the administrator, the owner's synthetic customers, accounts, employees (including Omar Haddad and Youssef Ali), and test roles |

### Tomorrow's starting point

1. Read `CLAUDE.md`, [PROJECT_STATUS](PROJECT_STATUS.md), [NEXT_TASKS](NEXT_TASKS.md), and this section.
2. Verify the branch `rebuild/v2`, HEAD (the Stage 07 closure commit), and a clean `git status`.
3. Do **not** implement Stage 08. The first task is a **Stage 08 plan** (`docs/progress/STAGE_08_PLAN.md`, PROPOSED) for the owner's approval, together with the decisions below.

### Stage 08 handoff — Financial transactions

**Scope** ([12 Stage 08](../specifications/12_DEVELOPMENT_PLAN.md)): API-15 (`GET /customers/:id/transactions`, the profile's Transactions section, S6-01), API-23 and API-24 (transaction list and details), API-25 deposit, API-26 withdrawal, API-27 internal transfer; the review dialogs `TXN-D1` to `TXN-D3`, `TXN-01` to `TXN-03`; the money actions on account pages (D7-10), the TXN-02 links from ACC-03 (D7-09), and the ACC-D4 blocked-balance view with real data; a ledger-based synthetic seed; OpenAPI entries. Tests T-FIN-01 to 27, T-SEC-22, T-DOM-11, T-UI-09 to 11, reconciliation. Acceptance AC-FIN-*, AC-FUN-07, AC-UI-04.

**Rules already approved (must hold):**

| Topic | Rule |
|---|---|
| Money | Integer agorot, ILS only, int64 through `shared/money.ts`; no floating point, including the client (BR-FIN-01); amount at most 100,000,000 (`AMOUNT_EXCEEDS_LIMIT`) |
| Atomicity | Balance changes and the immutable transaction record commit together in one `runInTransaction`; no non-atomic fallback (BR-FIN-04); records never modified or deleted (BR-FIN-08); corrections are new compensating transactions (BR-FIN-09) |
| Funds and status | No overdraft or negative balance (BR-FIN-02); every account and owning customer `active`, evaluated **inside** the transaction (BR-FIN-03); business conditions in the update filter |
| Concurrency | Cannot commit against a customer suspended or deactivated concurrently (BR-CON-01, coordination write, T-FIN-15); withdrawals refused on concurrently frozen or closed accounts (BR-CON-03); concurrent withdrawals and transfers never overdraw or lose updates (BR-CON-04); at most 5 body attempts, then `CONCURRENT_MODIFICATION`; never rerun a body after an unknown commit result (BR-CON-06) |
| Idempotency | `Idempotency-Key` UUID required; SHA-256 fingerprint of the canonical payload; keys scoped to the employee; same key and fingerprint replays the original (201, `Idempotent-Replayed: true`); a different fingerprint is `IDEMPOTENCY_KEY_CONFLICT`; concurrent duplicates execute once by the unique index (BR-IDM-01 to 06, [ADR-007](../decisions/ADR-007-financial-idempotency.md)) |
| Unknown outcome | `TRANSACTION_OUTCOME_UNKNOWN`: retried only with the same key and payload; nothing authorizes a replacement while unresolved (BR-IDM-07, 08); the client never claims success from a match alone (Stage 06 V-06, D7-11) |
| Permissions | `transactions.view`, `transactions.deposit`, `transactions.withdraw`, `transactions.transfer`; deny by default; permissions and session re-read inside the transaction (`confirmLiveActor`); no balance or ownership detail in error messages |
| Audit | Financial events audited in the same transaction, without sensitive values |
| Reconciliation | For every account, balance equals credits minus debits; the total of balances equals total deposits minus withdrawals (BR-FIN-10) |

**Owner decisions required before implementation** (none was taken in this session):

| Item | Question | Source |
|---|---|---|
| ADR-014 (PROPOSED) | Server-side recovery of unresolved operations: option B (a tenth collection, an operation record with pending, executed, cancelled; new endpoints; ADR-007 and BR-IDM amendments), another option, or a written acceptance that the tab-closure guarantee is not met | [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md) |
| D-07 access rule | Who may open the recovery page (TXN-03) | [approval status](../design/DESIGN_APPROVAL_STATUS.md) |
| D-08 | Financial and unknown-outcome wording (`TXN-03`, unknown state of `TXN-D2`) | Same |
| D-12 | While an operation is unresolved, block only an exact replacement, or more | Same |
| Q-11 | Who resolves an operation of an employee who is unavailable or lost a permission | Same, ADR-014 |
| Q-12 | Does a cash retry require a confirmation | Same, ADR-014 |
| Design 0.2.0 | The financial safety change on `TXN-03` and `TXN-D1` to `TXN-D3` is not approved yet (CLAUDE.md) | Same |

A schema change (ADR-014 option B) and new endpoints change the approved database and API scope: they need explicit approval and `explain` evidence for any index.

**Blockers carried forward:** S4-9 (compromised-password source) `DEFERRED`, blocks any deployment; no production mail transport; legacy credential remediation `OWNER_ACTION_REQUIRED`, blocks any push or publication; Node.js security release watch; a single uninterrupted `test:e2e` run does not fit in free memory on this 8 GB computer (run in sequential parts with `C:\Dev\tools\verify-stage07\run-gate.ps1`).

**Recommended sequence after approval:** (1) plan and decisions recorded; (2) database: transaction model, validator and indexes already defined in 08 §4.3 checked against the live definition, plus any ADR-014 collection; (3) server: one transaction service for the three operations with idempotency, coordination writes, and audit; `test:db` concurrency and reconciliation tests first (T-FIN-12 to 16, T-CON); (4) read APIs 15, 23, 24; (5) independent security and financial review (gate); (6) frontend dialogs and history on the approved design, after the owner confirms the 0.2.0 change; (7) e2e and visual specs in parts; (8) final regression, report, owner acceptance.


## Update: resumed for final verification (2026-12-03, evening)

The owner resumed Stage 06 explicitly and decided P6-01 a, P6-02 b, P6-03 (optimistic concurrency), P6-04 (minimal answer), and accepted V-01 to V-07. All four are implemented and independently reviewed (no Critical or High). New regression in `C:\Dev\tools\verify-stage06\final2`: every gate PASS except **`test:e2e`, BLOCKED by insufficient free memory** (stopped by the system after 3 tests; not restarted; no project process left). Current state and instructions: [Stage 06 report](../reports/STAGE_06_REPORT.md) (17 manual checks), [checkpoint](STAGE_06_SESSION_CHECKPOINT.md). Still uncommitted on HEAD `9af1191`; no push; Stage 07 not started. The sections below describe the state before the resumption.

Development is paused by the owner. Nothing was decided on the owner's behalf. Stage 06 is not closed and Stage 07 is not started.

## 1. State

| Item | Value |
|---|---|
| Stage 06 | **Implementation complete, awaiting the owner's manual acceptance** ([report](../reports/STAGE_06_REPORT.md)) |
| Repository | `C:\Dev\BankManager` |
| Branch | `rebuild/v2` |
| HEAD | `9af1191b9ce7313029b473e540a8fd610150e358` (`docs: approve Stage 06 implementation plan and decisions`) |
| Stage 06 implementation | **Uncommitted** (working tree only). It must not be committed before owner acceptance. Never reset, stash, discard, or delete it |
| Push | None. Publication is postponed until the project is complete; legacy credential remediation is still open |
| Processes | No project `node` or `mongod` process was running at handoff, so nothing needed stopping |
| Development database | Untouched by Stage 06: it was never reset or reseeded; the administrator, employees, and roles are preserved. Every test used the isolated `bankmanager_test` replica set |

## 2. Uncommitted changes (`git status` at handoff)

Modified (22 files, 366 insertions, 34 deletions):

- **Documents:** `CLAUDE.md`, `docs/progress/NEXT_TASKS.md`, `PROJECT_STATUS.md`, `STAGE_06_DECISION_REGISTER.md`, `STAGE_06_SESSION_CHECKPOINT.md`.
- **Client:** `client/src/app/app-session.ts`, `app/routes.tsx`, `layouts/app-pages.ts`.
- **Server:** `api-v1.router.ts`, `docs/docs.test.ts`, `docs/openapi-administration.ts`, `docs/openapi.ts`, `modules/audit-logs/audit-writer.ts` and its test, `modules/roles/administration.ts`, `shared/business-date.ts`, `shared/errors.ts`, `shared/list-query.ts`, `tests/e2e/data-tool.ts`, `tests/errors.test.ts`, `tests/route-access.test.ts`.
- **End to end:** `tests/e2e/sign-in.spec.ts`.

New (untracked):

- **Client:** `client/src/features/customers/`, 24 files: pages, dialogs, API, model, form schemas, failure mapping, `search-reference.ts`, 5 test files, `testing/`.
- **Server:** `server/src/modules/customers/customer.{controller,dto,routes,schemas,service}.ts` and `customer.schemas.test.ts`; `server/src/docs/openapi-customers.ts`; `server/src/tests/database/customers.db.test.ts` and `customers-explain.db.test.ts`.
- **End to end:** `tests/e2e/customers.spec.ts`, `tests/e2e/customers-visual.spec.ts`.
- **Reports:** `docs/reports/STAGE_06_REPORT.md`, `STAGE_06_CODE_REVIEW.md`, `STAGE_06_SECURITY_REVIEW.md`, `STAGE_06_VISUAL_COMPARISON.md`, `STAGE_06_SEARCH_EXPLAIN.md`.
- **This handoff.**

Ignored folders as usual: `.env`, `.local/`, `node_modules/`, `dist/`, `test-results/`, `.claude/`.

## 3. Work completed

- **WP0 baseline:** PASS.
- **WP1 to WP3:** API-09 to API-13.
- **WP4 gate G1:** no Critical or High. F1, F3 to F6, and F8 fixed.
- **WP5 client:** CUS-01, CUS-02, CUS-D1 to CUS-D5.
- **WP6 gate G2:** end-to-end, visual, responsive, and axe checks.
- **WP7 gate G3:** reviews, fixes, final regression, and reports.
- **Review findings:** see the [security review](../reports/STAGE_06_SECURITY_REVIEW.md) and the [code review](../reports/STAGE_06_CODE_REVIEW.md). No Critical or High finding anywhere; every Medium finding was fixed or recorded.
- **Decisions:** [register](STAGE_06_DECISION_REGISTER.md) (S6-01 to S6-07 by the owner; I-01 to I-09 implementation decisions).

## 4. Test results (executed 2026-12-03)

Evidence is kept outside the repository, in `C:\Dev\tools\verify-stage06\{baseline,wp3,wp4,wp5,wp6,final}`, with the gate runner `run-gate.ps1` and the scanner `secret-scan.ps1`.

| Check | Result |
|---|---|
| typecheck, lint (3 batches), format, build | PASS |
| Client tests | 788 PASS |
| Server unit tests | 1154 PASS, 1 skipped (non-Windows) |
| `test:db` | 1059 PASS |
| `npm audit` / signatures | 0 / 502 verified; no dependency change |
| T-SEC-18 | PASS for the Stage 06 changes |
| **`test:e2e` (full)** | **PARTIAL: not enough free memory** |

Detail of the end-to-end runs:

- **Full run 1:** 48 PASS, 5 FAIL. All five were wrong test assumptions, and were corrected without weakening any test.
- **Corrected specs** (`customers`, `customers-visual`, `sign-in`): 18 of 18 PASS.
- **Full run 2:** stopped by the system for low memory, and not restarted.
- **Missing evidence:** a single clean full run is still missing. It needs about 1.5 GB free throughout.

## 5. Pending owner decisions

| ID | Question |
|---|---|
| P6-01 | Name and national-ID search cost grows linearly. Options: accept, collation indexes, or normalized fields |
| P6-02 | `sort=customerNumber` reads the whole collection. Options: accept, omit the redundant `_id` tie-breaker, or add an index |
| P6-03 | Stale edit forms: last writer wins per field. Options: accept, or a version precondition (contract change) |
| P6-04 | A mutation key without `customers.view` receives the list-form answer. Options: accept, a minimal shape, or require `customers.view` |

Visual deviations to accept or reject ([visual comparison §4](../reports/STAGE_06_VISUAL_COMPARISON.md#4-deviations)):

- **V-01:** the national ID is masked with `*` (the API value), where the prototype draws `•`.
- **V-02:** spacing offsets of 8 to 16 px.
- **V-03:** permission-aware navigation (not a real deviation).
- **V-04:** a save with no change shows a warning inside the form, not a toast.
- **V-05:** CUS-D1 fields stay locked after an unknown outcome.
- **V-06:** a matching record is never reported as this request's success.
- **V-07:** the "reactivate first" sentence in the suspended banner is shown only to actors who may change the status.

Already accepted: S6-01 and S6-05.

## 6. Manual acceptance (13 checks, preserved)

The steps and expected results are in [Stage 06 report §5](../reports/STAGE_06_REPORT.md#5-manual-acceptance-instructions-owner):

1. Customer list.
2. Empty-form validation.
3. Add a customer; check the profile, the crumb, and the single tab.
4. Duplicate national ID.
5. Name search kept out of the URL.
6. National ID: 8 digits are not found, 9 digits are.
7. Edit, then save with no change.
8. Suspend: only Edit and Reactivate are offered.
9. Reactivate, deactivate, then reactivate.
10. The row menu offers only the allowed actions.
11. A view-only role has no actions.
12. Phone width.
13. Keyboard focus.

## 7. Next session: starting point

1. Recover context: `CLAUDE.md`, this handoff, [checkpoint](STAGE_06_SESSION_CHECKPOINT.md), [Stage 06 report](../reports/STAGE_06_REPORT.md). Verify the branch, HEAD `9af1191`, and that `git status` matches §2.
2. Review P6-01 to P6-04 and V-01 to V-07 with the owner. Apply only what the owner approves; an index or schema change needs `explain` evidence and approval.
3. Complete the remaining verification:
   - one clean full `test:e2e` run, after the owner closes heavy programs (`$env:PLAYWRIGHT_CHANNEL='msedge'`, through `run-gate.ps1`);
   - rerun the gates affected by any approved change.
4. The owner performs the 13 manual checks.
5. Close and commit Stage 06 locally only after explicit approval. No push. Do not start Stage 07.

## 8. Open carried items

- **Node.js 24.x security release:** pre-announced for 2026-12-09 (HIGH); owner action after its release.
- **S4-9:** deferred.
- **Production mail:** not built.
- **Legacy credential remediation:** open; it blocks publication.
- **Platforms:** screen readers, other browsers, and devices are `NOT_TESTED`.
- **Production readiness:** not claimed.

---

## Earlier handoff of the same day (Stage 05 closure), kept as written

### Session handoff — 2026-12-03 (Stage 05 closure)

Status: **Stage 05 CLOSED** (PASS with recorded exceptions). **Stage 06 is planning only**: do not implement anything until the owner explicitly approves its plan.

#### 1. How to resume

1. Read [CLAUDE.md](../../CLAUDE.md), [project status](PROJECT_STATUS.md), [next tasks](NEXT_TASKS.md), and the [Stage 05 final closure](../reports/STAGE_05_FINAL_CLOSURE_REPORT.md).
2. Verify the repository: root `C:\Dev\BankManager`, branch `rebuild/v2`, HEAD is the Stage 05 closure commit (hash in project status), `origin` never fetched or pushed.
3. The Stage 06 plan, `docs/progress/STAGE_06_PLAN.md`, is written after the closure commit and is intentionally **uncommitted** until the owner approves it, as the Stage 05 plan was. Do not discard it.

#### 2. Runtime and data

| Item | State |
|---|---|
| Node.js | Isolated 24.22.3, activated per shell with `. C:\Dev\tools\use-bankmanager-node.ps1` |
| Development database | Stopped cleanly after the closure (`db:stop`). Data under `C:\Dev\data\bankmanager`, including the owner's administrator and the synthetic Stage 05 acceptance employees and roles, preserved |
| `npm run dev` | Started by the owner in their own window; the agent could not stop it (access denied). The owner stops it with Ctrl+C |
| Evidence | `C:\Dev\tools\verify-stage05\{baseline,wp4,g2,final3,closure}`, outside the repository |
| Memory | 8 GB: one heavy process at a time; `test:e2e` needs about 1.5 GB free |

#### 3. Restrictions in force

No push, fetch, merge, rebase, history rewrite, or deployment; publication postponed until the project is complete. No paid services. No secrets opened or rotated. No destructive operation on the development database. Exceptions unchanged: S4-9 DEFERRED, no production mail transport, legacy credential remediation `OWNER_ACTION_REQUIRED`, `NOT_TESTED` platforms. Production readiness not claimed.
