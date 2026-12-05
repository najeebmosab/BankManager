# Stage 08 — owner acceptance report

Date: 2026-12-05. Branch `rebuild/v2`. Stage: 08 — Financial transactions (ADR-014 B+). Checks of the [manual acceptance checklist](STAGE_08_MANUAL_ACCEPTANCE_CHECKLIST.md).

## 1. Nature of this evidence

The results below are **owner-reported manual acceptance evidence** from 2026-12-05, on the real local client, API server, and development database. The agent did not run or observe them. The transaction numbers are the ones the owner reported. The agent's automated evidence is in the [final closure report](STAGE_08_FINAL_CLOSURE_REPORT.md) and the [test manifest](STAGE_08_TEST_PLAN.md#4-execution-manifest-filled-during-execution).

Before the checks, the owner provisioned the development database for Stage 08 (`db:provision`, `db:init`, `db:verify`, additive) and reported the schema verification as successful. The agent did not run these steps and did not copy database files.

## 2. Owner manual acceptance results

| # | Check | Owner result | Evidence kind |
|---|---|---|---|
| T01–T03 | Preparation: test role, second employee, two accounts | Accepted | Owner-reported |
| T04–T05 | Deposit review and execution | Accepted. **TRX-D6A265VA**, deposit ₪1,000.00 | Owner-reported, transaction number supplied |
| T06 | Withdrawal above the balance refused, no money moved | Accepted | Owner-reported |
| T07 | Third decimal refused by the amount field | Accepted | Owner-reported |
| T08 | Transfer between the two accounts | Accepted. **TRX-V0YP2X0W**, transfer ₪250.00 | Owner-reported, transaction number supplied |
| T09 | Double click on the transfer confirmation | Accepted. **TRX-595W2N69**, transfer ₪1.00, recorded once | Owner-reported, transaction number supplied |
| T10–T11 | Transaction details; customer and account histories | Accepted | Owner-reported |
| T12 | Frozen account offers no money action | Accepted | Owner-reported |
| T12b | Suspended customer: deposit refused | **PASS**: `CUSTOMER_NOT_ACTIVE` ("Customer is not active"), no money moved | Owner-reported |
| T12c | Closure with a non-zero balance | **PASS**: closure refused; the account stayed active | Owner-reported |
| T12d | Two simultaneous withdrawals of ₪15.00 from ₪20.00 (Chrome administrator, Edge teller) | **PASS**: exactly one succeeded (**TRX-2G2JXWKA**); both browsers showed the final balance ₪5.00 and four account transactions. Preparation: **TRX-26RKDGJQ**, withdrawal ₪231.00 to bring the account to ₪20.00 | Owner-reported, transaction numbers supplied |
| T13 | Offline registration: "Registration not confirmed" | **PASS**: the uncertainty was displayed correctly; Escape and outside-click dismissal were prevented | Owner-reported |
| T14 | Registration recovery, then explicit execution | **Accepted, partially confirmed**: the registration recovery and the explicit withdrawal execution were confirmed (**TRX-ERBFXRN5**, withdrawal ₪10.00, performed by the teller "Khaled Mansour", a synthetic employee). The final balance and that only one record exists were **not separately confirmed by hand** | Owner-reported; the single-execution guarantee is covered by automated tests (T-FIN-24, T-FIN-27, T-OPS-11) |
| T15–T25 | Remaining checks | **NOT_TESTED_MANUALLY / OWNER_WAIVED**: the owner waived them. Not a manual PASS | See §3 |

## 3. Waived checks and the automated coverage that exists

The owner waived T15 to T25. The table names only automated coverage that actually exists in the repository and passed in the Stage 08 final verification (G3, [manifest](STAGE_08_TEST_PLAN.md#4-execution-manifest-filled-during-execution)). Automated coverage is not a manual result.

| # | Check | Automated coverage |
|---|---|---|
| T15 | "Resolve later" leaves a global warning | Component: `client/src/features/transactions/recovery-and-pages.test.tsx` (warning shown and hidden). End to end: `tests/e2e/transactions.spec.ts` "a pending operation is recovered from the server, by its owner only" (warning after leaving and reloading) |
| T16 | A new money action is blocked while one is pending | Component: `financial-dialog.test.tsx` ("Resolve the earlier operation first"); end to end: `transactions.spec.ts` (blocked dialog, **Resolve it**); visual state `TXN-D-blocked` |
| T17 | Warning survives a reload (server-side) | End to end: `transactions.spec.ts` (reload, then a second browser context of the same employee, T-OPS-05) |
| T18 | Another employee sees nothing to resolve | End to end: `transactions.spec.ts` ("Nothing to resolve" for a colleague, FD-03); database: `financial-operations.db.test.ts` (another owner's ID answers `OPERATION_NOT_FOUND`) |
| T19 | **Retry safely** → **Not now** sends nothing | Component: `recovery-and-pages.test.tsx` ("Not now") |
| T20 | Cancel a pending withdrawal | End to end: `transactions.spec.ts` (cancel, "Withdrawal cancelled", balance unchanged, record `cancelled`); visual states `TXN-03-confirm-cancel`, `TXN-03-cancelled` |
| T21 | Permission removed: retry hidden, cancel works | End to end: `transactions.spec.ts` (T-OPS-08); database: `financial-operations.db.test.ts` |
| T22 | Nothing financial in browser storage | Component: `financial-dialog.test.tsx` (local and session storage empty); end to end: `transactions.spec.ts` (storage inspection) |
| T23 | Phone width | Visual: `tests/e2e/transactions-visual.spec.ts` at 1440, 768, 390, and 320 px with axe and overflow checks (80 captures, [visual comparison](STAGE_08_VISUAL_COMPARISON.md)) |
| T24 | Keyboard | End to end: `transactions-visual.spec.ts` "Stage 08 dialogs work from the keyboard" (focus in first field, Escape returns focus, confirm never focused automatically) |
| T25 | Owner visual acceptance | **No automated equivalent.** A visual judgement is the owner's. The owner waived the check and approved closure; this is recorded as a waived visual check, not as a visual PASS |

## 4. Owner decision

The owner approved closing Stage 08 with these exceptions and a local closure commit; no push. The owner also authorized Stage 09 in the same instruction.

## 5. Limitations of this acceptance

- T14: the final balance and the single record after recovery were not confirmed by hand.
- T15 to T25 were not executed by hand; T25 (visual acceptance of the Stage 08 screens) has no automated substitute.
- A lost answer after the server performed the operation cannot be produced by hand; it is covered by automated tests only.
- No physical device, screen reader, Firefox, or Safari was used.

## 6. Development data

The transactions listed above are permanent ledger records in the development database (BR-FIN-06). The customers, accounts, employees (including the teller "Khaled Mansour"), and test roles created during acceptance stay; nothing was reset, reseeded, or deleted. `db:seed-demo` has never been run on the development database.
