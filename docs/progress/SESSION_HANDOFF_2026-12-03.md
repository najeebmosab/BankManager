# Session handoff — 2026-12-03 (end of day)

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
