# Stage 08 — code review summary

Date: 2026-12-04. Independent, read-only reviews of the Stage 08 implementation. Reviewers were sub-agents with no write access; every finding was verified by the main agent against the files and the test output before it was relied on.

## 1. Gates and reviews

| Gate | Scope | Reviewer | Critical | High | Medium | Low | Report |
|---|---|---|---|---|---|---|---|
| Planning | ADR-014 options, B+ refinements R1–R8 | Independent architecture review | 0 | 2 (H1, H2) | — | — | [architecture review](STAGE_08_FINANCIAL_ARCHITECTURE_REVIEW.md) |
| G1 | Money core, operations, read APIs, database | Financial integrity reviewer | 0 | 0 | 2 | several | [integrity review](STAGE_08_FINANCIAL_INTEGRITY_REVIEW.md) |
| G1 | Same scope | Security reviewer | 0 | 0 | see report | see report | [security review](STAGE_08_SECURITY_REVIEW.md) |
| Design | Financial design delta before the production screens (FD-05) | Visual and UX reviewer | 1 | 14 findings in total; severities in the delta | | | [delta §9](../design/STAGE_08_FINANCIAL_DESIGN_DELTA.md) |
| G2 | Integrated frontend, financial flow, tests, captures | Frontend and financial-flow reviewer | 0 | 0 | 4 | 8 | [delta §10](../design/STAGE_08_FINANCIAL_DESIGN_DELTA.md) |
| G3 | Final source: financial core, changed test expectations, regression harness | Main agent (read-only verification), then an independent read-only reviewer | 0 | 0 | 0 | 3 (test harness) + 3 (G3-R1..R3) | [§4](#4-final-verification-at-g3-2026-12-04) |

H1 (a rejection decided by a write, which could create money in a transfer) and H2 (a lost registration executed automatically after the employee acted elsewhere) were resolved in the design by R4, R7, and R8. G1 found them resolved in the code. The design review's one Critical finding (an empty API-52 answer does not prove that nothing happened) led to the `registration-unknown` state and cancel by key (API-55).

## 2. G2 findings (2026-12-04)

All Medium findings are fixed and tested. Low findings are fixed, or recorded as accepted deviations under the FD-05 delegation. Details: [delta §10](../design/STAGE_08_FINANCIAL_DESIGN_DELTA.md).

| ID | Severity | Summary | State |
|---|---|---|---|
| G2-01 | Medium | Cancel confirmation could reopen by itself after an unconfirmed cancel | Fixed, component test |
| G2-02 | Medium | No notice after an unconfirmed cancel from the `registered` step | Fixed, component test |
| G2-03 | Medium | Wording claimed a lost registration was "kept on the server"; first attempt titled as a retry | Fixed, component tests |
| G2-10 | Medium (test) | End-to-end gaps: registration retry (T-OPS-11), double activation (T-UI-10), no money permission (T-UI-11) | Fixed, end-to-end |
| G2-04 | Low | A proxy 4xx at registration treated as "nothing registered" | Fixed, unit test |
| G2-05 | Low | An unreachable state mapping | Fixed by type |
| G2-06 | Low | "Start again" keeps the entry after a rejection | Accepted deviation |
| G2-07 | Low | No leave guard in `registration-unknown` | Fixed; reload or tab close stays the recorded residual risk |
| G2-08 | Low | `check-failed` also offers Close | Accepted deviation |
| G2-09 | Low | A note below the fold at 390 px | Fixed |
| G2-11 | Low (test) | Component gaps | Fixed for the listed cases; a 401 in the middle of the dialog flow has no dialog test (`NOT_TESTED` at that level) |
| G2-12 | Low (test) | The end-to-end state read all operation records | Fixed |

## 3. Verified by the main agent

- No TypeScript `any`, no unsafe assertions, and no disabled lint or axe rules in the Stage 08 changes; lint passes with `--max-warnings 0`.
- Unexpected errors go only through `lib/error-reporting.ts`; no raw error is logged.
- No financial data, idempotency key, or token in browser storage (end-to-end check of every stored value); the query cache is not persisted.
- No hard-coded role-name checks; display follows permissions, and the server decides.
- No new dependency: `package-lock.json` is unchanged since the Stage 07 baseline `0d8dc1c`; the only `package.json` change is the `db:seed-demo` script.

## 4. Final verification at G3 (2026-12-04)

Read-only verification of the final source by the main agent before the regression was declared complete.

**Financial core unchanged since G1.** `git diff 6aedec0` shows no change under `server/src/modules/` or `shared/`. The Stage 08 server changes after G1 are the demo-data command and the end-to-end data tool (a read-only `money-state` command). The G1 findings and their tests therefore apply to the final source, and the database and server suites were rerun on it.

Checked against `server/src/modules/transactions/financial.service.ts` and the `financialOperations` definition:

| Requirement | Where it holds |
|---|---|
| Registration before execution (R1, R2) | API-25 to 27 find the record by `{performedBy, key}`; no record → `OPERATION_NOT_REGISTERED`, nothing moves |
| One pending operation per employee (FD-02) | Read inside the registration transaction, and the partial unique index `performedBy_pending_unique` (`status: 'pending'`); a second collision answers `UNRESOLVED_OPERATION_EXISTS` |
| No automatic execution (FD-04, H2) | The server executes only on API-25 to 27 or API-53. The client executes only after an explicit confirmation; a retried registration goes to the `registered` step (R8) |
| Same-key replay | A terminal record answers its stored result (transaction, rejection, or `OPERATION_CANCELLED`); the ledger's unique `{performedBy, idempotencyKey}` index is a second guarantee |
| Registration and cancellation race; tombstones | API-55 writes a `cancelled` tombstone for an unknown key; a later registration of that key answers `OPERATION_CANCELLED`; a key collision is retried once and then answered as non-final |
| Execution and cancellation race | Both write the record conditionally on `status: 'pending'`; exactly one commits, the other reruns and finds the terminal state; an executed record is never reversed |
| Unknown commit results; lost answers | A body is never rerun after an unknown commit; the retry replays by key. End-to-end tests drop the answer after the server processed the request |
| Decisions by reads before writes (H1) | `decide()` decides existence, status, customer, funds, and limit before any write; a conditional write that misses throws `FinancialIntegrityError` and aborts everything |
| Atomicity | Customer coordination writes, conditional balance writes in ascending account order, ledger record, audit entry, and record state commit in one transaction |
| Live actor and permission | `confirmLiveActor` (session, status, current permission) inside each registration and execution; cancellation needs only `confirmLiveEmployee` (FD-03) |
| Employee isolation | Every lookup filters on `performedBy`; another employee's ID answers `OPERATION_NOT_FOUND` |
| Money | Integer agorot validated by `parseTransactionAmount`, stored as int64 through `shared/money.ts`; balance writes are conditional on the balance; identifiers are lowercase hexadecimal only, so the same-account check cannot be bypassed by case |
| INV-01 to INV-11 | Database tests after every money-changing case and after the mixed concurrent load; INV-11 by the freeze, suspension, and close races |

**Changed test expectations.** Every pre-existing test changed in Stage 08 was reviewed. The changes follow approved contracts: the shell's API-52 check (D-07), the money actions on the account and customer pages, the tenth collection, the new guarded routes, and the `Idempotent-Replayed` exposed header. No assertion was weakened to hide a defect.

### G3 findings (test harness only)

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| G3-01 | Low (test) | The client-only browser suite (`test:ui`) had not been run since Stage 04. Its API stub answered only the session routes, so the list pages of Stages 05 to 08 logged a 404 error report, and console-error checks failed (`responsive`, `shell`, `touch`, `production`, `fonts-network`) | The stub answers the list endpoints with an empty page; every other route stays unknown. The e2e smoke test, which imports the stub, now also needs the API-52 answer |
| G3-02 | Low (test) | `settle()` accepted the visually hidden "Restoring your session" heading as the page heading, so axe could scan the moment between the restore screen and the lazily loaded page (`page-has-heading-one` on `/customers/example`; intermittent on `/customers`). A probe showed the page's own heading about 100 ms later; the final page is correct | `settle()` waits until the restore heading is gone; the restore-screen states opt out explicitly |
| G3-03 | Low (test) | The page-transition motion test selected `main > div > div`; Stage 08 made the banner container always present (hidden when empty), so it measured that container | The test selects the transition wrapper that contains the heading |

No product defect was found at G3.

### Independent final review (G3)

After the main agent's verification, an independent, read-only sub-agent reviewed the final source. It edited nothing and ran nothing. Its scope was the financial core, operations, authorization, the client flow, the diff since `9e8b679`, and the database race coverage. Result: **0 Critical, 0 High, 0 Medium, 3 Low.** The main agent checked each finding against the files.

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| G3-R1 | Low (docs) | The test plan said "EXECUTED", but its §4 manifest still showed `NOT_TESTED`. Some §5 rows relied on the new, uncommitted end-to-end recovery test | §4 is now filled from the actual gate logs. §5 separates fresh results from reused ones |
| G3-R2 | Low (test) | `tests/e2e/transactions.spec.ts`: the `beforeunload` check sat inside `page.once('dialog')`. If the leave guard stopped firing, the test would still pass | The dialog types are recorded and asserted after the navigation, so the check now binds. Part e2e-p09 was rerun |
| G3-R3 | Low (gap) | No database test races a permission removal against an in-flight execution; T-OPS-08 runs the two steps in sequence. `confirmLiveActor` writes the session but only reads the role, so an execution whose snapshot predates the removal can commit and is ordered before it | Not a defect. It is the accepted "serializable ordering, not prevention" behaviour ([architecture review](STAGE_08_FINANCIAL_ARCHITECTURE_REVIEW.md)). Revoking a session and deactivating an employee do conflict, because both write the records being read. Recorded as a limitation |

The reviewer also confirmed the following against the code:
- registration happens before execution;
- the one-pending-per-employee rule is enforced by both the service and the partial index;
- decisions are made from reads, and writes are conditional and abort the transaction when their condition fails;
- terminal states are immutable, by the model hook and by refused deletes;
- after an unknown commit, only the commit is retried;
- permission is checked inside the transaction, and lookups are limited to the employee's own operations;
- tombstones work;
- error messages are fixed and reveal no balance;
- request schemas are strict;
- the audit entry is written in the same transaction;
- the client stores nothing in browser storage, never retries automatically, and needs an explicit confirmation for retry and cancel;
- the harness changes do not weaken any assertion.
