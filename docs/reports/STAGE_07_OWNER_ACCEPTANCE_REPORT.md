# Stage 07 — owner acceptance report

Date: 2026-12-03. Branch `rebuild/v2`. Stage: 07 — Bank accounts. Checks 18 to 31 of the [combined checklist](STAGE_06_07_MANUAL_ACCEPTANCE.md); Stage 06 is recorded separately ([Stage 06 owner acceptance](STAGE_06_OWNER_ACCEPTANCE_REPORT.md)).

## 1. Nature of this evidence

The results below are **owner-reported manual acceptance evidence** from 2026-12-03, on the real local client, API server, and development database. The agent did not run or observe them. Where the owner supplied screenshots, this is stated. The agent's automated evidence is in the [final closure report](STAGE_07_FINAL_CLOSURE_REPORT.md).

## 2. Owner manual acceptance results

| # | Check | Owner result | Evidence kind |
|---|---|---|---|
| T18 | Accounts list and empty state | PASS for the empty state; search and filters were exercised in T21 | Owner-reported |
| T19 | Open a current account | PASS | Owner-reported |
| T20 | Open a savings account | PASS | Owner-reported |
| T21 | Account search and filters | PASS | Owner-reported |
| T22 | Freeze account | PASS | Owner-reported |
| T23 | Unfreeze account | PASS | Owner-reported |
| T24 | Permanently close account | PASS | Owner-reported |
| T25 | Customer deactivation blocked by open accounts | PASS | Owner-reported |
| T26 | Suspended customer and existing account management | PASS | Owner-reported |
| T27 | Transaction history empty state | PASS. Filters on a populated history are deferred to Stage 08 (no money movement exists before it) | Owner-reported |
| T28 | Account permissions | PASS | Owner-reported |
| T29 | Cross-module permissions | PASS | Owner-reported, **supported by screenshots**: without `accounts.view`, account numbers, balances, links, and navigation were hidden, and the deactivation restriction was still enforced |
| T30 | Responsive design | PASS | Owner-reported (browser window or device view; **no physical device**) |
| T31 | Keyboard accessibility | **Accepted through the owner's final closure approval**; no separate detailed execution evidence was provided | Unverified assertion for the manual check. Automated evidence exists: "Stage 07 dialogs work from the keyboard" in `tests/e2e/accounts-visual.spec.ts` (Enter opens Freeze and Open account, Escape closes, focus returns), part of the 63 of 63 end-to-end tests |

**Result: 13 PASS (T18 to T30, with the T18 and T27 notes) and T31 accepted without separate manual evidence.** T31 is not counted as a manually executed PASS.

## 3. Decisions confirmed at the gate

Asked one by one, the owner approved D7-01 (OI-11), D7-04, and D7-12 ([register](../progress/STAGE_07_DECISION_REGISTER.md#owner-decisions-at-closure-2026-12-03)). No code changed as a result.

## 4. Owner decision

The owner approved the final closure of Stage 07 (with Stage 06) and a local commit; no push.

## 5. Limitations of this acceptance

- No money movement exists before Stage 08: closure with a non-zero balance (T-FIN-20) and populated history filters are covered by automated tests only.
- Account lifecycle races between two real browser sessions were not part of the manual checks; they are covered by database tests (T-CON-01, closure against a balance change, concurrent freezes).
- No physical device, screen reader, Firefox, or Safari was used.

## 6. Development data

The accounts, customers, employees, and test roles the owner created stay in the development database; nothing was reset, reseeded, or deleted. Accounts and customers are never deleted (closed or inactive at most). The test roles of T28 and T29 were created by the owner; whether to keep or restore them is the owner's choice.
