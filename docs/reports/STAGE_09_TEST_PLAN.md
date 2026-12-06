# Stage 09 — tests and execution manifest

Date: 2026-12-05. Tests of 12 §Stage 09: T-DOM-10, T-DOM-11, T-SEC-23; acceptance AC-FUN-08, AC-FUN-09.

## 1. Tests by requirement

| Requirement | Layers | Files |
|---|---|---|
| T-DOM-10: figures from stored data; transfers apart; net flow; balances from accounts; business dates and daylight-saving boundaries (2026-03-27, 2026-10-25, 2027 change days); empty data; 7/30/90 and 366-day series; precision and `AGGREGATE_OUT_OF_RANGE` (sum at 2^53−1 accepted, one agora more and an int64 overflow refused, no `data`) | U, I, C, E | `server/src/modules/reports/report.schemas.test.ts`, `server/src/modules/dashboard/dashboard.service.test.ts`, `server/src/shared/money.test.ts`, `server/src/tests/database/dashboard-reports.db.test.ts`, `client/src/features/{dashboard,reports}/*.test.tsx`, `tests/e2e/dashboard-reports.spec.ts` |
| T-DOM-11: strict query validation, unknown parameters, 366/367 days, `from ≤ to`, invalid calendar dates, `days`, `limit`, sort and page | U, I, C, E | same |
| T-SEC-23 (BR-RPT-05): API-40 fields absent and their queries not run for each of the 8 permission combinations; API-41 and 42 403 without `transactions.view`; reports need `reports.view` and it alone suffices; no request without permission in the browser; quick actions per map; minimal `EmployeeRef` | U, I, C, E | same, plus the route inventory `server/src/tests/route-access.test.ts` (T-SEC-08, 51 guarded routes) |
| Query plans | I | `dashboard-reports.db.test.ts` (`explain`: IXSCAN `createdAt_id` or `closedAt`; no COLLSCAN for the period reads) |
| UI: states, URL, charts and their tables, keyboard, responsive, axe | C, E (visual) | `client/src/components/data-display/charts.test.tsx`, `tests/e2e/dashboard-reports-visual.spec.ts` |

U unit, I database integration on the real replica set, C component, E end to end.

## 2. Execution manifest (G3, final source)

Gates through `<dev-root>\tools\verify-stage09\run-gate.ps1` (memory guard: 450 MB sustained for 15 s), one at a time. Evidence: `<dev-root>\tools\verify-stage09\out\g3`, `g3-ui`, `g3-e2e`.

| Gate | Result | Evidence |
|---|---|---|
| typecheck (all workspaces and root) | PASS | `g3/gate-typecheck.log` |
| lint server, client, tests and configs (`--max-warnings 0`) | PASS (three parts; a single full run was stopped by the memory guard earlier) | `g3/gate-lint-*.log` |
| format (`prettier --check .`) | PASS (rerun after the documents and the G3 test fix) | `g3/gate-format*.log` |
| build | PASS | `g3/gate-build.log` |
| server (Vitest) | 1272 PASS, 1 platform skip, 48 files | `g3/gate-test-server.log` |
| client (Vitest) | 988 PASS, 56 files | `g3/gate-test-client.log` |
| `test:db` (real replica set) | 1342 PASS, 32 files (53 new) | `g3/gate-test-db.log` |
| `test:ui` | 764 runs PASS, 0 failed, in 7 batches (758 tests plus warmups, as Stage 08); union: 740 distinct titles listed = executed, 0 differences | `g3-ui/gate-ui-0*.log`, `ui-list.txt`, `ui-exec.txt`, `ui-union-diff.txt` |
| `test:e2e` | 84 PASS in 12 parts (71 of Stages 04 to 08, 13 of Stage 09); union 84 = 84, 0 differences | `g3-e2e/gate-e2e-p*.log`, `e2e-list.txt`, `e2e-exec.txt`, `e2e-union-diff.txt` |
| Visual | 80 captures, 0 blocking axe violations, no page overflow | `<dev-root>\tools\verify-stage09\captures`, `report.jsonl` |
| Dependencies | No package or lockfile change since Stage 08 (`git diff`); audit and signatures of Stage 08 apply (0 vulnerabilities; 502 verified) | — |
| Secret scan (Stage 09 change set, 89 files) | PASS: 2 matches, both known synthetic fixtures (`bank.example` sign-in input; the Stage 04 error-mapping string) | `g3/secret-scan.txt` |

### Interruptions and reruns (recorded, not hidden)

- The first background `test:ui` sequence and the first background `test:e2e` sequence were stopped by the Claude Code harness for low memory while the session waited (88 tests and 0 tests completed respectively, no failure). Both were rerun in full: `test:ui` batch by batch, `test:e2e` part by part in the foreground. Batch `ui-01a` was meant to run half of `a11y.spec.ts`; the name filter did not pass through npm, so it ran the whole file (160 tests plus warmup).
- `e2e-p10` (Stage 08 visual spec) failed twice, at 320 px and then at 390 px: a **test defect** present since Stage 08 (Q9-03 in the [review](STAGE_09_CODE_REVIEW.md)). The account picker lists the first 5 matches by account number; the spec seeds two accounts with random numbers per width without resetting, so the funded account was sometimes not among the first 5. The spec now searches the account number first; p10 then passed 5 of 5. The captured `TXN-D1-details` image now shows the search filled in. Parts p01 to p09 ran before this change, which touched only `transactions-visual.spec.ts`.

## 3. Not tested

Screen readers, Firefox, Safari, physical devices, a manual accessibility audit: NOT_TESTED. The owner's manual checks: pending ([checklist](STAGE_09_MANUAL_ACCEPTANCE_CHECKLIST.md)).
