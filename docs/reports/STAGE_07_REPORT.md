# Stage 07 — Bank accounts: stage report

> **Closed (2026-12-03):** the owner completed the combined manual acceptance and approved D7-01, D7-04, D7-12 and the closure. See the [owner acceptance](STAGE_07_OWNER_ACCEPTANCE_REPORT.md) and the [final closure report](STAGE_07_FINAL_CLOSURE_REPORT.md), which supersede the state lines below.

Date: 2026-12-03. State: **implementation complete, awaiting the owner's combined manual acceptance of Stages 06 and 07** (accelerated workflow, [Stage 06 register](../progress/STAGE_06_DECISION_REGISTER.md) P6-05 to P6-08). Stage 06 is checkpointed in local commit `559ba90` (pending acceptance, not a closure); Stage 07 is **uncommitted**. Nothing is pushed. Stage 08 is not started. Production readiness is **not claimed**.

## 1. Delivered

| Contract | Page | Delivered |
|---|---|---|
| API-14 `GET /customers/:id/accounts` (`customers.view` + `accounts.view`) | CUS-03 Accounts section; CUS-D5 open-account list | Paged, `status` filter, `createdAt` sort; 404 for an unknown customer |
| API-16 `GET /accounts` | ACC-01 | Paged; `status`, `accountType`, `customerId` filters; escaped, anchored, upper-cased number-prefix search (D7-08); sorts by `createdAt`, `accountNumber`, `balanceMinor`; the customer column only with `customers.view` |
| API-17 `GET /accounts/:id` | ACC-02, ACC-04 | Balance as integer agorot (D7-03); customer summary only with `customers.view` (OI-07) |
| API-18 `POST /accounts` | ACC-D1 | Unique `ACC-` number with bounded retry; balance ₪0.00; in one transaction with the customer coordination write (D7-06), so it can never commit beside a deactivation (T-CON-01); `CUSTOMER_NOT_ACTIVE` otherwise |
| API-19, API-20, API-21 | ACC-D2, ACC-D3, ACC-D4 | Conditional status changes with `version`+1 (D7-05); closure only from active with a zero balance in the same filter (T-FIN-20); `INVALID_STATUS_TRANSITION`, `ACCOUNT_BALANCE_NOT_ZERO`; an acknowledgement without `accounts.view` (D7-04) |
| API-22 `GET /accounts/:id/transactions` (`accounts.view` + `transactions.view`) | ACC-03 | Read only; `type`, `from`, `to` filters; no movement exists before Stage 08 except test fixtures (D7-09) |

Every write re-checks the session and permissions inside its transaction (`confirmLiveActor`) and writes its audit entry in the same transaction (`account.opened`, `frozen`, `unfrozen`, `closed`, D7-07). No schema, validator, index, or dependency changed. No money action exists on any page (D7-10). Unknown outcomes are checked by a re-read and never resent automatically (D7-11).

Stage 06 behaviour changed only where S6-01 foresaw it: the customer profile now shows the **Accounts** section with `accounts.view`, and the CUS-D5 blocked view lists the open accounts with `accounts.view` and `customers.view`.

## 2. Decisions

Delegated decisions D7-01 to D7-12 are in the [decision register](../progress/STAGE_07_DECISION_REGISTER.md). **Three need the owner's explicit confirmation at the gate** (R7-B1, R7-B2): D7-01 (OI-11: freeze, unfreeze, and close regardless of the customer's status), D7-04 (acknowledgement answers), and D7-12 (no `search` on API-14 and API-22). Until then they are implemented as recorded and are reversible.

## 3. Reviews

Independent read-only backend and frontend reviews, the fixes, and a re-review of the fixes: **no Critical or High**. Medium findings: R7-B3 (a concurrency test), R7-F1 and its re-review gap R7-RR1 (the customer picker could keep a selection that it no longer showed, after a new search or a failed one); all fixed with tests. Details: [code review](STAGE_07_CODE_REVIEW.md).

## 4. Design deviations

Reported by the frontend agent and accepted by the reviewer; none is a redesign.

| # | Deviation | Reason |
|---|---|---|
| 1 | No Deposit, Withdraw, or Transfer action; the ACC-D4 blocked-balance view gives the generic "withdrawn or transferred" text | Stage 08 (D7-10) |
| 2 | Breadcrumb "Accounts / Account details" (the prototype shows the number) | The generic crumb rule of S6-05 (b) |
| 3 | ACC-03 rows do not open TXN-02 | Stage 08 (D7-09) |
| 4 | The ACC-D1 search field has the visible label "Find customer" | A visible label for the field |
| 5 | The picker says it lists the first 20 matches | API-09 is paged |
| 6 | The customer filter chip is named from the returned rows, else "Customer filter" | No extra request |
| 7 | The CUS-D5 list has loading, error, and "N more" states | Not drawn in the prototype |
| 8 | ACC-D1 to D4 unknown outcomes: "Check accounts"; success is never claimed from a match | D7-11 (V-06), stricter than the ACC-D1 sentence "if it was saved, the dialog closes with a success toast" |
| 9 | An already-applied change found by the check is an info toast, not a success | V-06 |
| 10 | Lifecycle actions need `accounts.view` plus their own key; opening needs `accounts.create` plus `customers.view` | The ACC-D1 to D4 specifications |
| 11 | The ACC-01 search is capped at 100 characters | List parameter rule |
| 12 | Preselected ACC-D1 `CUSTOMER_NOT_FOUND` says "The customer record no longer exists." | That dialog has no search control (R7-F12) |

## 5. Verification

Windows 11, isolated Node.js 24.22.3, MongoDB 8.0.38 test replica set, installed Microsoft Edge. One gate at a time under the memory guard (stop below 450 MB for 15 s, unchanged). Evidence: `<dev-root>\tools\verify-stage07\final` (outside the repository). All results below were executed on 2026-12-03 after every review fix, unless marked otherwise.

| Check | Result |
|---|---|
| typecheck | PASS (rerun after the last change) |
| lint (`client`, `server`, the rest) | PASS (rerun after the last change) |
| format:check | PASS on the third run. The second run found one unformatted file (the new `accounts-visual.spec.ts`); Prettier changed only its whitespace, and the check then passed |
| build | PASS |
| Client unit and component tests (full suite) | PASS: 889 in 50 files, one run, after the R7-RR1 fix |
| Server unit tests (full suite) | PASS: 1196, 1 skipped (the non-Windows `file-mail` test), 45 files |
| `test:db` (real replica set, including concurrency and the query plans) | PASS: 1144 in 26 files |
| **`test:e2e` (combined Stages 06 and 07)** | **PASS: 63 of 63 tests in 13 files** (`--list` confirms 63), run in **seven sequential parts**, each with a fresh server, database, and browser: 8 + 13 + 6 + 26 + 5 + 2 + 3. Not a single run; see below |
| Stage 07 visual and accessibility (`accounts-visual.spec.ts`, part of the above) | PASS: ACC-01, ACC-02 (active, frozen, closed), ACC-03, ACC-D1 (both modes), ACC-D2 to D4, the ACC-D4 blocked view, CUS-03 Accounts, CUS-D5 with the list, at 1440, 768, 390, and 320 px; no blocking axe violation, no page overflow; keyboard focus return. Captures: `test-results/stage07-captures` |
| `npm audit` / signatures | PASS: 0 vulnerabilities / 502 verified registry signatures, 215 attestations; package files and lockfile unchanged |
| T-SEC-18 pattern scan | PASS: 1007 text files, 45 matches, the same 45 as in Stage 06 (two moved 47 lines down in `audit-writer.test.ts`; `git blame` shows both lines from commit `08bc653`, unchanged). None on a Stage 07 line; all 45 classified in the [Stage 06 report](STAGE_06_REPORT.md#31-classification-of-the-45-secret-pattern-matches-t-sec-18). `.env`, `.local/`, and the database `secrets` folder were not opened |

**Interrupted and invalid runs, not counted as results.**

- A single full `test:e2e` run was stopped by the memory guard after 8 tests (389 MB free).
- The batch with `administration-visual.spec.ts` was stopped by the guard after 2 of its 5 tests.
- Two attempts to rerun that spec in parts failed to start, because the runner dropped the inner quotes. One of them reported exit 0 with no test executed; it is not a result.
- The spec was then run in two parts (2 + 3 tests), both PASS.
- Free memory falls steadily within one browser run on this 8 GB computer. Only the owner's programs and system processes were left to free (no project process was running), so none was stopped.
- An earlier targeted run (`accounts`, `customers`): 7 PASS and 2 failures from wrong test assumptions (the blocked closure dialog's title; a request filter that also matched source modules). Both were corrected, and the corrected specs are included in the 63.

**Reused or earlier evidence:** none of the results above is reused. The Stage 06 captures and comparison (`verify-stage06`) are not retaken; the Stage 06 visual spec passed again within the 63.

### 5.1 Query plans (20,000 accounts, 5,000 movements; `test:db`)

| Query | Plan | Keys / documents examined |
|---|---|---|
| Default list, page 1 / page 50 | `IXSCAN(createdAt_id)`, no sort | 20 / 20; 1,000 / 20 |
| Sort by number or balance, both orders | `IXSCAN(accountNumber_unique)`, `IXSCAN(balanceMinor_id)`, no sort | 20 / 20 |
| Number prefix search | `IXSCAN(accountNumber_unique)` | 11 / 10 |
| One customer | `IXSCAN(customerId_status)` | 5 / 5 |
| Status with type | `IXSCAN(status_accountType_createdAt_id)`, no sort | 20 / 20 |
| Status alone, page 50 | `IXSCAN(status_accountType_createdAt_id)` with an in-memory sort | 2,000 / 20 |
| History, default; type and range | `SORT_MERGE` over the source and destination indexes | 20 / 20 |
| History by amount | `OR` of the account indexes with an in-memory sort | 201 / 201 |

No collection scan anywhere. The two in-memory sorts are bounded by one status or one account; recorded, no index change proposed.

## 6. Limitations and open items

| Item | Status |
|---|---|
| D7-01, D7-04, D7-12 | **OWNER_ACTION_REQUIRED** (confirmation at the gate) |
| The single-run full `test:e2e` | **Not achieved**: stopped by the memory guard (in Stage 06 and again now). The whole suite passed in seven sequential parts (§5); reported as such, not as one run |
| Account lifecycle concurrency between two real browser sessions | Database-tested (T-CON-01, closure versus a balance change, concurrent freezes); covered by manual checks |
| History rows | Only test fixtures exist until Stage 08; ACC-03 shows its empty state in practice |
| Identifier exhaustion (`IDENTIFIER_GENERATION_FAILED`) for accounts | The shared mechanism is tested; the account mapping is not tested end to end (R7-B9) |
| Screen readers, other browsers, physical devices, manual accessibility review | `NOT_TESTED` / `PARTIAL`, as in earlier stages |
| Stage 06 open items (P6-01 search cost, R-B3, Node.js security release, S4-9, mail transport, legacy credentials, publication) | Unchanged; see the [Stage 06 report](STAGE_06_REPORT.md#4-limitations-and-open-items) |
| Production readiness | **Not claimed** |

## 7. Manual acceptance

The combined checklist for Stages 06 and 07 is in [STAGE_06_07_MANUAL_ACCEPTANCE.md](STAGE_06_07_MANUAL_ACCEPTANCE.md).
