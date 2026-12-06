# Stage 04 — session checkpoint (2026-11-30)

The owner ordered a stop so that work can continue later, possibly in a new session. **Stage 04 is PARTIAL.** Continue with the [resume plan](STAGE_04_RESUME_PLAN.md), only when the owner asks.

## 000-C. Closure of 2026-12-02 — CURRENT STATE

**Stage 04 is CLOSED.** The owner reported 15 of 15 manual acceptance checks PASS and approved the stage ([owner acceptance](../reports/STAGE_04_OWNER_ACCEPTANCE_REPORT.md)). The source matched `checkpoint5` and did not change. With the owner's permission the agent stopped the development server and database left running after the owner's checks (clean `db:stop`; data and administrator untouched). Closure regression PASS (evidence `<dev-root>\tools\verify-stage04\closure`); the runner of the `production-smoke` batch added its usual result line to section 000. A local commit was authorized; its hash is recorded in [project status](PROJECT_STATUS.md). Nothing was pushed. Stage 05 is not started. Sections 000-B and below are history.

## 000-B. Completion of 2026-12-01, evening — history

The owner resumed the work; **work package 8 is complete and the stage waits for the owner's approval**. Results and open points: [closure report](../reports/STAGE_04_FINAL_CLOSURE_REPORT.md). Source manifest: `checkpoint5`; evidence: `<dev-root>\tools\verify-stage04\wp9`. Done after section 000-A: `touch-390` and `touch-820` (29 PASS each), dependency checks, secret scan, third review round, fixes (R3-13, R3-10, R3-8, R2-4, R1-5, V-1 to V-5, V-2a), final regression, development environment, documents. One background browser run was stopped by the agent to apply V-2a and then continued. The batch lines that the runner appended for this session are at the end of section 000. Sections 000-A and below are history.

## 000-A. Stop of 2026-12-01, about 16:00 (+02:00) — history

The owner ordered a stop to continue later from home. **Stage 04 is PARTIAL: WP8 is in progress.** Nothing resumes automatically. This section is the newest state; sections 000, 00, 0, and 1 to 12 are history.

### Work packages

| WP | State |
|---|---|
| 0 to 4 | PASS |
| 5 (gate G1) | PASS |
| 6 | PASS |
| 7 (gate G2) | PASS (closed by the main agent) |
| 8 (gate G3 and closure) | PARTIAL: reviews and fixes done; final regression nearly complete; run preparation and documents not done |

### Final regression on the current source

Source manifest: `<dev-root>\tools\verify-stage04\checkpoint4\source-manifest.sha256` (474 files, Markdown and `docs/` excluded; matched at the stop). Evidence: `<dev-root>\tools\verify-stage04\wp8\final`.

| Check | Result |
|---|---|
| typecheck, lint, format:check, build | PASS |
| Unit and component tests | PASS: client 580; server 1048, 1 skipped (`file-mail.test.ts:207`, non-Windows only) |
| `test:db` | PASS: 941 |
| `test:e2e` | PASS: 36 of 36, one run |
| Browser and accessibility batches | PARTIAL: 28 of 30 PASS, 715 executions, 0 failed, 0 flaky, 0 skipped (`ui\browser-summary.txt`) |
| `touch-390`, `touch-820` | NOT_TESTED on the current source (29 and 29 PASS on the source before the review fixes, section 000 item 8) |
| `npm audit`, registry signatures | PASS after the `cross-spawn` update (`wp8\npm-audit.log`, `npm-signatures.log`); not repeated in the final regression; the lockfile has not changed since |
| T-SEC-18 secret pattern scan | PARTIAL: PASS before the R1-6 and R3-12 fixes (`wp8\secret-scan.log`, 12 synthetic matches); repeat on the final files. Not a complete secret scanner |
| Screen readers, Firefox, Safari, physical devices, compiled server, Linux, GitHub Actions | NOT_TESTED |

### Independent reviews (G3)

Full reports: [WP8 review reports](STAGE_04_WP8_REVIEW_REPORTS.md). All five reviewers finished; none is running. No Critical or High finding.

| Reviewer | Scope | Round 1 | Round 2 | Agent ID |
|---|---|---|---|---|
| R1 | Authentication and authorization security | PASS (1 Medium, 2 Low, 2 Info) | PASS (new Low R1-6) | `af0bf3e29eaf66860` |
| R2 | Backend and business rules | PASS (3 Low, 3 Info) | its fixes were re-reviewed by R1 | `a16c33c4253ea1131` |
| R3 | Client, UI, accessibility | PASS (2 Medium, 6 Low, 3 Info) | PASS (new Low R3-12, R3-13) | `aa52e597b3bc55e70` |
| R4 | Database security and isolation | PASS (1 Low, 3 Info) | R4-1 fix re-reviewed by R1 | `a1836e09da61afc84` |
| R5 | Testing and QA | PASS (3 Medium, 5 Low, 3 Info) | not run | `a68c86398c45b8015` |

Agent IDs work only inside the old session; a new session starts a new reviewer if one is needed.

### Disposition of every finding

| Finding | State |
|---|---|
| N-1 | Fixed earlier; verified by R1 |
| M-1 | Implemented; approved by the owner's delegation of 2026-12-01; verified by R1 |
| R1-1, R1-2, R1-4, R1-5, R2-1, R2-2, R4-1 | Fixed, tested, re-reviewed |
| R1-3 | Accepted effect, documented in 11 §11 |
| R3-1 to R3-7, R3-11 | Fixed, tested, re-reviewed |
| R2-3, R1-6 | Fixed and tested; R1-6 not re-reviewed |
| R3-12 | Fixed and tested; not re-reviewed |
| R2-4 | Partly fixed (the "unchanged" message); the index-mode error text is open; not re-reviewed |
| R5-1, R5-4 | Fixed (worker limits; one reload on a network change); seen by R3 |
| R5-2 | Scan done (T-SEC-18 PARTIAL above) |
| R5-3 | Closed: `test:e2e` and `test:db` ran on the current source |
| R5-5 | Diagnostic added (driver error code); cause unproven |
| R5-6 | Fixed (every failure case expects 401); not re-reviewed |
| `cross-spawn` advisory GHSA-ghv9-86vm-4v8m (critical) | Fixed: 7.0.6 to 7.1.2, lockfile only, development dependency of ESLint; the release was a few days old; not independently reviewed |
| R1-5 remainder (`/health` lists no 403) | Open, Info |
| R2-5 | Open: documentation work below |
| R2-6, R3-9 | Stage 05 notes |
| R3-8 | Open, Low: announcements; screen readers NOT_TESTED (Stage 11) |
| R3-10 | Open, Info: password reveal stays on after a failure |
| R3-13 | Open, Low: links leaving the reset page hand over to a signed-in colleague; needs a design choice |
| R4-2, R4-3, R4-4 | Open, Info; no harmful path found |
| R5-7 to R5-11 | Open, Low or Info: timing-dependent and weak checks, one unproven dialog flake, widened timeouts, end-to-end scope |

Changed test expectations today, with reasons: refresh count 1 to 0 on the reset page (R3-2); one database limit case allows two refusals because sign-out has its own limit (R1-1); every sign-in failure case expects 401, the over-long password included (R5-6). No test, rule, or retry setting was removed or disabled.

### Failures seen today (all resolved)

One server run: 4 process-start timeouts under load (passed alone, then in full runs). `test:db`: 1 stale expectation. `test:e2e`: 1 wrong new expectation. Lint: errors in new code, fixed. One client run: a worker termination timeout in `DataTable.test.tsx` with all tests passing.

### Open limits and risks

- S4-9 DEFERRED: no compromised-password protection; production deployment is blocked. AC-SEC-02 and AC-FUN-01 stay PARTIAL.
- Legacy credential remediation is not confirmed; it blocks any push or publication.
- Test gaps by ID: the matrix in the R5 report (T-SEC-10, 11, 22, 23, T-CON-01 to 03, T-UI-09 belong to later stages).
- All Stage 04 work is uncommitted: a disk failure would lose it.

### Git and environment at the stop

Branch `rebuild/v2`, HEAD `db337765491055505be4fc5e725c7e5a5796e462`, no upstream, nothing staged, no stash. 226 changed entries: 95 modified, 1 deleted (`client/src/app/session-fixture.ts`), 130 untracked. No commit or push. No project process, listening port, or MongoDB service was running; the test database was stopped by its runner. The root `.env` and `client/.env` do not exist. The development administrator has not been seeded by this work.

### Remaining tasks, in order

1. Check Git and `sha256sum -c --quiet /c/Dev/tools/verify-stage04/checkpoint4/source-manifest.sha256`.
2. Run `touch-390` and `touch-820`: `& <dev-root>\tools\verify-stage04\wp8\run-next.ps1` (runs only batches without a PASS).
3. `npm audit`, signature verification, `python <dev-root>\tools\verify-stage04\wp8\secret-scan.py <repo>`.
4. Prepare the development environment ([resume plan §6](STAGE_04_RESUME_PLAN.md#6-draft-of-the-owners-run-instructions-verify-before-giving-them)); the owner types the administrator password in their own terminal.
5. Documents: `STAGE_04_REPORT.md`, `STAGE_04_SECURITY_REVIEW.md` (complete the interim), `STAGE_04_CODE_REVIEW.md`, `STAGE_04_TEST_MATRIX.md`, `STAGE_04_FINAL_CLOSURE_REPORT.md`; update `STAGE_04_VISUAL_COMPARISON.md` (the "Signing out…" banner, focus after sign-in, notice after a refusal); README; specification status lines (06, 10); `docs/database` 08 to 10 (administrator seed); 07 §2 fixture path; `.env.example` `API_PROXY_TARGET`; client `env.ts` comment; checkpoint §8 to §10 points; process deviations.
6. Final Arabic report (list the web sources of the `cross-spawn` check), then stop at the approval gate.

Sources for the `cross-spawn` check: <https://github.com/moxystudio/node-cross-spawn/releases/tag/v6.0.7>, <https://github.com/graphty-org/graphty-monorepo/issues/10833>, <https://github.com/openclaw/openclaw/issues/209883>, <https://nvdium.com/en/articles/584888012>.

## 000. Resume of 2026-12-01 — progress log (history behind section 000-A)

Owner's rules for this session: main agent only; sub-agent reviews (WP8) postponed until the weekly limit renews (13:59 Jerusalem), not cancelled; no paid usage; no push; no shutdown; no Stage 05. Evidence folder: `<dev-root>\tools\verify-stage04\wp7b`.

1. PASS — Git (`db33776`) and source manifest matched the third stop.
2. PASS — package 7 test edits reviewed (main agent): the 8 first end-to-end failures were wrong test expectations or key timing; the edited assertions are equal or stricter; `data-tool.ts` runs behind the test database guard.
3. `CopyableValue.tsx`: the invisible U+2060 literal replaced by the `\u2060` escape (same behaviour). Client tests 575 PASS before that edit.
4. PASS — gates on the current source (`wp7b`): typecheck, lint, format:check, test (575 client; 1018 server, 1 skip), build, `test:db` (940).
5. `test:e2e`: first attempt 35/36 (`MongoWriteConcernError` while the test data tool inserted an employee; the 5 s write-concern timeout, cause under load inferred, not proven); second attempt PASS (exit 0).
6. Running: every browser batch on the current source, `<dev-root>\tools\verify-stage04\run-ui-all.ps1` → `wp7b\ui\browser-summary.txt`. Then check completeness against `wp7\ui-list.txt` (740 tests).
7. STOPPED — the system stopped that background run for low memory. PASS before the stop (8 batches, 0 failed): the six `a11y-*`, `captures-pages-large`, `captures-pages-small`. All other batches are NOT_TESTED on the current source. No project process was left running (1605 MB free afterwards). Restart only when the owner asks; skip the 8 passed batches while client and test files are unchanged.
8. Restarted at the owner's request (about 09:35): the remaining 22 batches, in the foreground, one at a time, one worker, with `<dev-root>\tools\verify-stage04\run-ui-one.ps1 -Name <batch>`. No client or test file changed since the 8 passes. Results as they finish:
   - PASS `responsive-routes exit=0 passed=28 failed=0 flaky=0 skipped=0 seconds=318 freeMB_before=1248 freeMB_after=1913`; leftover test processes: 0; free after: 1923 MB.
   - PASS `responsive-states exit=0 passed=36 failed=0 flaky=0 skipped=0 seconds=226 freeMB_before=1865 freeMB_after=2180`; leftover test processes: 0; free after: 2182 MB.
   - PASS `states-1440-other exit=0 passed=23 failed=0 flaky=0 skipped=0 seconds=146 freeMB_before=2227 freeMB_after=2441`; leftover test processes: 0; free after: 2442 MB.
   - PASS `states-1440-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=146 freeMB_before=2338 freeMB_after=2618`; leftover test processes: 0; free after: 2622 MB.
   - PASS `states-390-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=175 freeMB_before=2618 freeMB_after=1713`; leftover test processes: 0; free after: 1724 MB.
   - PASS `states-390-other exit=0 passed=25 failed=0 flaky=0 skipped=0 seconds=158 freeMB_before=1659 freeMB_after=2042`; leftover test processes: 0; free after: 2044 MB.
   - PASS `states-768-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=125 freeMB_before=1957 freeMB_after=2185`; leftover test processes: 0; free after: 2193 MB.
   - PASS `states-768-other exit=0 passed=24 failed=0 flaky=0 skipped=0 seconds=121 freeMB_before=2210 freeMB_after=2545`; leftover test processes: 0; free after: 2549 MB.
   - PASS `states-844-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=120 freeMB_before=2549 freeMB_after=2422`; leftover test processes: 0; free after: 2421 MB.
   - PASS `states-844-other exit=0 passed=24 failed=0 flaky=0 skipped=0 seconds=121 freeMB_before=2431 freeMB_after=2398`; leftover test processes: 0; free after: 2401 MB.
   - PASS `shell exit=0 passed=30 failed=0 flaky=0 skipped=0 seconds=147 freeMB_before=2252 freeMB_after=2342`; leftover test processes: 0; free after: 2344 MB.
   - PASS `keyboard-1440-routes exit=0 passed=28 failed=0 flaky=0 skipped=0 seconds=150 freeMB_before=2352 freeMB_after=1695`; leftover test processes: 0; free after: 1700 MB.
   - PASS `keyboard-1440-states exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=181 freeMB_before=1871 freeMB_after=2093`; leftover test processes: 0; free after: 2095 MB.
   - PASS `keyboard-390-routes exit=0 passed=28 failed=0 flaky=0 skipped=0 seconds=149 freeMB_before=2091 freeMB_after=2437`; leftover test processes: 0; free after: 2434 MB.
   - PASS `keyboard-390-states exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=146 freeMB_before=2424 freeMB_after=2151`; leftover test processes: 0; free after: 2152 MB.
   - PASS `dialogs exit=0 passed=21 failed=0 flaky=0 skipped=0 seconds=183 freeMB_before=2099 freeMB_after=2242`; leftover test processes: 0; free after: 2239 MB.
   - PASS `forms-table exit=0 passed=15 failed=0 flaky=0 skipped=0 seconds=157 freeMB_before=2213 freeMB_after=2104`; leftover test processes: 0; free after: 2105 MB.
   - PASS `popups-sorting exit=0 passed=39 failed=0 flaky=0 skipped=0 seconds=247 freeMB_before=2134 freeMB_after=2281`; leftover test processes: 0; free after: 2311 MB.
   - PASS `overlays-motion-fonts exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=282 freeMB_before=2271 freeMB_after=2059`; leftover test processes: 0; free after: 2078 MB.
   - PASS `touch-390 exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=174 freeMB_before=1939 freeMB_after=2025`; leftover test processes: 0; free after: 2026 MB.
   - PASS `touch-820 exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=174 freeMB_before=2045 freeMB_after=2135`; leftover test processes: 0; free after: 2151 MB.
   - PASS `production-smoke exit=0 passed=18 failed=0 flaky=0 skipped=0 seconds=154 freeMB_before=2049 freeMB_after=2104`; leftover test processes: 0; free after: 2107 MB.
9. PASS — all 30 browser batches on the current source (8 before the stop, 22 in item 8): 773 executions, 0 failed, 0 flaky, 0 skipped. All 740 tests in `wp7\ui-list.txt` ran (matched by project, file, and full title; none missing, none extra). The 33 extra executions are the warm-up repeated per batch and four axe showcase tests selected by two batches. `states-1440-other` passed on its first run; the cause of the 2026-11-30 intermittent failure remains unproven.
10. Next, not started: visual comparison (resume plan §3 step 5), then WP8 independent reviews (only after the weekly limit renews), final regression, documentation, run instructions, approval gate. WP7 stays PARTIAL until the visual comparison is completed; WP8 NOT_STARTED.

11. Owner's instruction (2026-12-01, about 10:30): complete the visual comparison to close WP7; the owner authorized the agent to decide G-1 to G-4, V-1 to V-3, and the new interface copy while keeping the approved design. Main agent only; no WP8, push, or Stage 05.
12. PASS — comparison on the current source at 390×844, 768×1024, and 1440×900: 28 states against the prototype (`<dev-root>\tools\verify-stage04\vis\sheets.mjs`, evidence `vis\before`).
13. Corrected: G-3 (footer added to `BareLayout`; one `SIMULATION_NOTE` constant) and V-3 (busy retry button reads "Trying again…"). Accepted: G-1, G-2, G-4, V-1, V-2 (reasons in the comparison report). Changed test expectations: the busy button name (`DataTable.test.tsx`, `auth-states.ts`); added: footer on the restore failure (`session-routes.test.tsx`).
14. PASS — typecheck, lint, format:check, build, client tests 575/575 with `--maxWorkers=2` (`vis\gates`). The first two full client runs failed on timeouts under processor load (1, then 4 tests; no assertion changed).
15. Affected browser batches and `test:e2e` on the corrected source (results below as they finish):
   - PASS `states-390-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=183 freeMB_before=1803 freeMB_after=1666`; leftover test processes: 0; free after: 1643 MB.
   - PASS `states-768-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=181 freeMB_before=1618 freeMB_after=2038`; leftover test processes: 0; free after: 2038 MB.
   - PASS `states-1440-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=189 freeMB_before=2032 freeMB_after=1526`; leftover test processes: 0; free after: 1524 MB.
   - PASS `states-844-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=136 freeMB_before=1375 freeMB_after=2759`; leftover test processes: 0; free after: 2765 MB.
   - PASS `a11y-1440-state-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=145 freeMB_before=2758 freeMB_after=3132`; leftover test processes: 0; free after: 3138 MB.
   - PASS `a11y-390-state-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=142 freeMB_before=3128 freeMB_after=2960`; leftover test processes: 0; free after: 2963 MB.
   - PASS `keyboard-390-states exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=123 freeMB_before=2899 freeMB_after=2936`; leftover test processes: 0; free after: 2940 MB.
   - PASS `keyboard-1440-states exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=125 freeMB_before=2940 freeMB_after=2922`; leftover test processes: 0; free after: 2924 MB.
   - PASS `responsive-states exit=0 passed=36 failed=0 flaky=0 skipped=0 seconds=165 freeMB_before=2925 freeMB_after=2894`; leftover test processes: 0; free after: 2895 MB.
   - PASS `forms-table exit=0 passed=15 failed=0 flaky=0 skipped=0 seconds=117 freeMB_before=2862 freeMB_after=2882`; leftover test processes: 0; free after: 2882 MB.
   - PASS `overlays-motion-fonts exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=189 freeMB_before=2870 freeMB_after=2843`; leftover test processes: 0; free after: 2845 MB.
   - PASS `production-smoke exit=0 passed=18 failed=0 flaky=0 skipped=0 seconds=93 freeMB_before=2833 freeMB_after=2818`; leftover test processes: 0; free after: 2826 MB.
16. PASS — affected browser batches on the corrected source: 12 of 30 (item 15), 330 executions, 0 failed, 0 flaky, 0 skipped. The other 18 were not repeated: their pages render the same markup (their PASS is from items 7 to 9, before the correction).
17. PASS — `test:e2e -- session-end multi-tab`: 14 passed; test database stopped. The other specs keep the full-run PASS of item 5.
18. PASS — visual comparison [rewritten](../reports/STAGE_04_VISUAL_COMPARISON.md); no unaccepted difference. **WP7 PASS (G2 closed by the main agent).** Not covered and recorded: Firefox, Safari, physical devices, screen readers; AUTH-01 password-changed NOT_APPLICABLE. The corrections of item 13 are not independently reviewed: include them in WP8.
19. Next, not started: WP8 independent reviews (only after the weekly limit renews **and** the owner approves resuming), final regression, documentation, run instructions, approval gate.

20. Owner's instruction (2026-12-01, about 13:38): resume and finish Stage 04 (WP8, final regression, run preparation, documents). The agent may decide technical points inside the approved scope, including M-1 by the proposed solution. Main agent only until the weekly limit renews (13:59), then specialized reviewers. Zero extra cost; no push, Stage 05, or shutdown. Evidence: `<dev-root>\tools\verify-stage04\wp8`.
21. PASS — state check: manifest `checkpoint3` matched, HEAD `db33776`, nothing staged.
22. PASS — M-1 implemented (`ip-rate-limit.ts`, `csrf.ts`, `app.ts`, `express.d.ts`, `openapi.ts`; new tests; existing tests now send the client origin; one form-submission case split into foreign 403 and own 400). typecheck, lint, format:check, server tests 1034 passed, 1 skipped (`wp8\m1`). Database and end-to-end tests: pending the final regression. Specifications 06, 10, 11 and the decision register updated. Independent review pending.
23. PASS — `test:db` on the M-1 source: 940 passed (19 files); test database stopped.
24. WP8 review plan (reviewers start only after 13:59; read-only, no commands that start node, a database, or a browser): R1 authentication and authorization security (includes M-1, N-1); R2 backend architecture and business rules; R3 client architecture, UI, accessibility (includes the 2026-12-01 visual corrections); R4 MongoDB security and data integrity, test and development database isolation; R5 testing and QA (end-to-end edits, skipped test, timeouts, intermittent failures, test ID coverage).
25. 14:01 — the weekly limit time had passed; the five WP8 reviewers (R1 to R5) were started read-only in parallel and accepted. Their results are pending.
26. PASS — WP8 first round: R1 to R5 all PASS, no Critical or High. N-1 verified fixed (R1); M-1 verified (R1). Medium: R1-1 (shared "other" limit blocks sign-out and renewal), R3-1 (toast survives the user boundary), R3-2 (signed-in browser discards a reset link), R5-1 (client tests load-dependent), R5-2 (T-SEC-18 not run), R5-3 (end-to-end older than the source). Low: R1-2, R1-3, R2-1 to R2-3, R3-3 to R3-8, R4-1, R5-4 to R5-8. `npm audit`: 1 critical advisory, `cross-spawn` (signatures PASS). Next: fixes.
27. PASS — review fixes applied: R1-1, R1-2, R1-4, R1-5, R2-1 to R2-4, R3-1 to R3-4, R3-5 to R3-7, R3-11, R4-1, R5-1, R5-4, R5-6; `cross-spawn` 7.1.2 (`npm audit` 0, signatures PASS). typecheck, lint, client 579, server 1040 with 1 skip. One server run before the worker limit had 4 process-start timeouts under load (the two files then passed alone, 7/7). Next: format, build, `test:db`, `test:e2e`, independent re-review of the fixes, browser batches, scans.
28. PASS — format:check, build, `test:db` 941 (one expectation updated for the separate sign-out limit). `test:e2e`: 35 of 36, the one failure being a wrong new expectation (an over-long password answers 401 like every other cause); `test:e2e -- sign-in` then 8 of 8. A single full run on the final source is still to come.
29. PASS — T-SEC-18 pattern scan (`wp8\secret-scan.py`): 847 text files, 894 binary files skipped, 12 matches, all synthetic test fixtures or a code identifier. Not a complete secret scanner.
30. Re-review of the fixes requested from R1 (server) and R3 (client); pending.
31. PASS — re-review: R1 PASS (all items resolved; new Low R1-6) and R3 PASS (all fixes confirmed; new Low R3-12, R3-13). R1-6 and R3-12 fixed and tested, not re-reviewed (Low). R3-13 recorded as a limitation (needs a design choice).
32. FINAL REGRESSION on the frozen source (`wp8\final`, manifest `checkpoint4`): PASS typecheck, lint, format:check, test (580 client; 1048 server, 1 skip), build. Next: `test:db`, `test:e2e`, 30 browser batches, audit, signatures, secret scan.
   - PASS `a11y-1440-route exit=0 passed=28 failed=0 flaky=0 skipped=0 seconds=156 freeMB_before=2820 freeMB_after=2485`; leftover test processes: 0; free after: 2487 MB.
   - PASS `a11y-1440-state-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=145 freeMB_before=2481 freeMB_after=2709`; leftover test processes: 0; free after: 2711 MB.
   - PASS `a11y-1440-state-other exit=0 passed=25 failed=0 flaky=0 skipped=0 seconds=156 freeMB_before=2716 freeMB_after=2716`; leftover test processes: 0; free after: 2718 MB.
   - PASS `a11y-390-route exit=0 passed=28 failed=0 flaky=0 skipped=0 seconds=147 freeMB_before=2558 freeMB_after=2851`; leftover test processes: 0; free after: 2854 MB.
   - PASS `a11y-390-state-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=147 freeMB_before=2848 freeMB_after=2586`; leftover test processes: 0; free after: 2591 MB.
   - PASS `a11y-390-state-other exit=0 passed=27 failed=0 flaky=0 skipped=0 seconds=162 freeMB_before=2590 freeMB_after=2722`; leftover test processes: 0; free after: 2723 MB.
   - PASS `captures-pages-large exit=0 passed=4 failed=0 flaky=0 skipped=0 seconds=176 freeMB_before=2595 freeMB_after=2664`; leftover test processes: 0; free after: 2668 MB.
   - PASS `captures-pages-small exit=0 passed=3 failed=0 flaky=0 skipped=0 seconds=132 freeMB_before=2690 freeMB_after=2598`; leftover test processes: 0; free after: 2600 MB.
   - PASS `dialogs exit=0 passed=21 failed=0 flaky=0 skipped=0 seconds=143 freeMB_before=2599 freeMB_after=2596`; leftover test processes: 0; free after: 2597 MB.
   - PASS `forms-table exit=0 passed=15 failed=0 flaky=0 skipped=0 seconds=122 freeMB_before=2463 freeMB_after=2498`; leftover test processes: 0; free after: 2501 MB.
   - PASS `keyboard-1440-routes exit=0 passed=28 failed=0 flaky=0 skipped=0 seconds=139 freeMB_before=2491 freeMB_after=2553`; leftover test processes: 0; free after: 2556 MB.
   - PASS `keyboard-1440-states exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=127 freeMB_before=2551 freeMB_after=2653`; leftover test processes: 0; free after: 2659 MB.
   - PASS `keyboard-390-routes exit=0 passed=28 failed=0 flaky=0 skipped=0 seconds=130 freeMB_before=2563 freeMB_after=2574`; leftover test processes: 0; free after: 2575 MB.
   - PASS `keyboard-390-states exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=126 freeMB_before=2575 freeMB_after=2555`; leftover test processes: 0; free after: 2554 MB.
   - PASS `overlays-motion-fonts exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=195 freeMB_before=2556 freeMB_after=2640`; leftover test processes: 0; free after: 2640 MB.
   - PASS `popups-sorting exit=0 passed=39 failed=0 flaky=0 skipped=0 seconds=219 freeMB_before=2508 freeMB_after=2864`; leftover test processes: 0; free after: 2883 MB.
   - PASS `production-smoke exit=0 passed=18 failed=0 flaky=0 skipped=0 seconds=94 freeMB_before=2876 freeMB_after=2708`; leftover test processes: 0; free after: 2677 MB.
   - PASS `responsive-routes exit=0 passed=28 failed=0 flaky=0 skipped=0 seconds=202 freeMB_before=2675 freeMB_after=2766`; leftover test processes: 0; free after: 2772 MB.
   - PASS `responsive-states exit=0 passed=36 failed=0 flaky=0 skipped=0 seconds=170 freeMB_before=2658 freeMB_after=2687`; leftover test processes: 0; free after: 2685 MB.
   - PASS `shell exit=0 passed=30 failed=0 flaky=0 skipped=0 seconds=148 freeMB_before=2681 freeMB_after=2610`; leftover test processes: 0; free after: 2618 MB.
   - PASS `states-1440-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=124 freeMB_before=2610 freeMB_after=2581`; leftover test processes: 0; free after: 2580 MB.
   - PASS `states-1440-other exit=0 passed=23 failed=0 flaky=0 skipped=0 seconds=123 freeMB_before=2471 freeMB_after=2660`; leftover test processes: 0; free after: 2661 MB.
   - PASS `states-390-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=122 freeMB_before=2659 freeMB_after=2480`; leftover test processes: 0; free after: 2484 MB.
   - PASS `states-390-other exit=0 passed=25 failed=0 flaky=0 skipped=0 seconds=125 freeMB_before=2474 freeMB_after=2580`; leftover test processes: 0; free after: 2580 MB.
   - PASS `states-768-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=124 freeMB_before=2582 freeMB_after=2516`; leftover test processes: 0; free after: 2516 MB.
   - PASS `states-768-other exit=0 passed=24 failed=0 flaky=0 skipped=0 seconds=123 freeMB_before=2380 freeMB_after=2490`; leftover test processes: 0; free after: 2493 MB.
   - PASS `states-844-auth exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=120 freeMB_before=2479 freeMB_after=2728`; leftover test processes: 0; free after: 2731 MB.
   - PASS `states-844-other exit=0 passed=24 failed=0 flaky=0 skipped=0 seconds=141 freeMB_before=2685 freeMB_after=2202`; leftover test processes: 0; free after: 2201 MB.
   - PASS `touch-390 exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=144 freeMB_before=1737 freeMB_after=2464`; leftover test processes: 0; free after: 2467 MB.
   - PASS `touch-820 exit=0 passed=29 failed=0 flaky=0 skipped=0 seconds=139 freeMB_before=2463 freeMB_after=2415`; leftover test processes: 0; free after: 2421 MB.
   - PASS `a11y-390-state-auth exit=0 passed=31 failed=0 flaky=0 skipped=0 seconds=156 freeMB_before=2570 freeMB_after=2616`; leftover test processes: 0; free after: 2622 MB.
   - PASS `a11y-1440-state-auth exit=0 passed=31 failed=0 flaky=0 skipped=0 seconds=150 freeMB_before=2611 freeMB_after=2431`; leftover test processes: 0; free after: 2433 MB.
   - PASS `states-390-auth exit=0 passed=31 failed=0 flaky=0 skipped=0 seconds=125 freeMB_before=2436 freeMB_after=2476`; leftover test processes: 0; free after: 2481 MB.
   - PASS `states-768-auth exit=0 passed=31 failed=0 flaky=0 skipped=0 seconds=142 freeMB_before=2433 freeMB_after=2645`; leftover test processes: 0; free after: 2646 MB.
   - PASS `states-844-auth exit=0 passed=31 failed=0 flaky=0 skipped=0 seconds=126 freeMB_before=2403 freeMB_after=2586`; leftover test processes: 0; free after: 2594 MB.
   - PASS `states-1440-auth exit=0 passed=31 failed=0 flaky=0 skipped=0 seconds=121 freeMB_before=2583 freeMB_after=2785`; leftover test processes: 0; free after: 2789 MB.
   - PASS `keyboard-390-states exit=0 passed=31 failed=0 flaky=0 skipped=0 seconds=125 freeMB_before=2791 freeMB_after=2760`; leftover test processes: 0; free after: 2765 MB.
   - PASS `keyboard-1440-states exit=0 passed=31 failed=0 flaky=0 skipped=0 seconds=127 freeMB_before=2763 freeMB_after=2824`; leftover test processes: 0; free after: 2826 MB.
   - PASS `responsive-states exit=0 passed=38 failed=0 flaky=0 skipped=0 seconds=170 freeMB_before=2821 freeMB_after=2668`; leftover test processes: 0; free after: 2671 MB.
   - PASS `forms-table exit=0 passed=15 failed=0 flaky=0 skipped=0 seconds=116 freeMB_before=2674 freeMB_after=2760`; leftover test processes: 0; free after: 2764 MB.
   - PASS `shell exit=0 passed=30 failed=0 flaky=0 skipped=0 seconds=145 freeMB_before=2766 freeMB_after=2479`; leftover test processes: 0; free after: 2479 MB.
   - PASS `production-smoke exit=0 passed=18 failed=0 flaky=0 skipped=0 seconds=92 freeMB_before=2480 freeMB_after=2542`; leftover test processes: 0; free after: 2550 MB.
   - PASS `production-smoke exit=0 passed=18 failed=0 flaky=0 skipped=0 seconds=122 freeMB_before=2348 freeMB_after=2188`; leftover test processes: 0; free after: 2188 MB.

## 00. Third stop (2026-11-30, about 22:15) — CURRENT STATE

**This section supersedes sections 0 to 5 and 11 where they differ.** The owner resumed the stage in the evening, then ordered a stop (weekly usage limit) and a computer shutdown. No test, build, or commit was run for this stop.

**Git:** `rebuild/v2`, HEAD `db33776`, no upstream, never pushed; 87 tracked changes, 128 new files, nothing staged, no stash. New source manifest (473 files, all non-documentation): `<dev-root>\tools\verify-stage04\checkpoint2\source-manifest.sha256`.

| WP | Status |
|---|---|
| 0–5 | PASS (G1 passed; M-1 open; N-1 not re-reviewed) |
| 6 | PASS, verified by the main agent at 20:02 (evidence `wp6a`, `wp6b`); client files changed again in package 7 |
| 7 (G2) | **PARTIAL**: the QA agent was stopped; it sent no final report |
| 8 (G3) | NOT_STARTED |

**Done since the resume:** client verification (530 client, 1018 server, 8 end-to-end; `shell` 30, `keyboard` 55); two `start()` regression tests (one fails without the fix); `AuthLayout`, `PasswordInput`, sign-in, forgot, and reset pages; then typecheck, lint, format, 575 client and 1018 server tests (1 skip), build, 8 end-to-end PASS; `dialogs.spec.ts` stabilized (41/41; cause inferred, not proven). The UI agent reported 18 design deviations.

**Package 7 evidence (`wp7`, run by the QA agent; logs read, results not independently re-run):**

| Item | Result |
|---|---|
| First full end-to-end run (`e2e-dev1`, 20:27) | FAIL: 27 passed, 8 failed. No diagnosis received |
| Reruns after test edits | 11 (`access`, `sign-in`), 12 (`recovery`, `session-end`), 10 (`session-end` again) passed. No single full run since: NOT_TESTED. The test edits are not reviewed |
| Final browser batches (`wp7\final`, 20:46–22:03) | 30 batch runs passed, 2 failed, 2 not started for low memory (both passed later). `states-1440-other` failed twice (`captures.spec.ts`, first "toasts", then "user-menu") and passed on the third run: intermittent, uninvestigated. Completeness of the batch list not confirmed |
| Last edit, 22:08:43 | `CopyableValue.tsx` (new `flow` prop, contains a literal U+2060 character) and `tests/ui/responsive.spec.ts`: **NOT_TESTED**, newer than every batch |
| Gates on the final source | typecheck, lint, format, test, build, `test:db`, `test:e2e`: NOT_TESTED. `test:db` is required because `server/scripts/db/with-database.ts` changed |
| Visual comparison | [Written](../reports/STAGE_04_VISUAL_COMPARISON.md) at 20:40, before the last edit; open differences G-1 to G-4, V-1 to V-3 |

**For the G3 reviewers:** the end-to-end environment now sets `BANKMANAGER_ALLOW_TEST_DATABASE_RESET` (`with-database.ts`); new `server/src/tests/e2e/data-tool.ts`; Playwright trace is off.

**Owner decisions pending:** M-1 (not approved, code untouched); the points of section 8. G-1 to G-4, V-1 to V-3, and the new interface copy were decided on 2026-12-01 (section 000). S4-9 stays DEFERRED.

**Environment:** no project `node`, `mongod`, `mongosh`, or test browser process; e2e outbox folder empty. Development secrets and administrator not created. No secret opened, nothing deleted.

## 0. Second stop order — re-verification (2026-11-30, about 18:08 local)

The owner repeated the stop and save order in a new session. No development, test, build, or database command was run. Read-only checks:

| Check | Result |
|---|---|
| Repository root, branch, HEAD | Unchanged from section 2; no upstream configured; nothing staged; no stash |
| `sha256sum -c` of the source manifest | PASS: all 458 entries match |
| Files absent from the manifest | None added (the only listed name is the deleted `client/src/app/session-fixture.ts`) |
| Working tree | 79 tracked changes (78 modified, 1 deleted) and 111 untracked files; full list in section 12 |
| Last modifications | Source: 14:30 (`session-controller.ts`). After that, only the documents written at the first checkpoint (15:19) and this update |
| Processes and listeners | No `node`, `mongod`, `mongosh`, or headless browser process; no `node` or MongoDB listener; no MongoDB service. The `msedgewebview2` processes present are not attributed to this project and were left alone |
| Agents and background tasks | None running from this session; the two listed peer sessions are offline |
| Evidence folders (section 4) | Present |

All results in sections 3 to 5 are those of the first checkpoint; none was executed again.

## 1. Position

| Item | State |
|---|---|
| Stage | 04 — Authentication and authorization, in progress, paused |
| Work package | 6 (client): architecture half implemented; UI half not started |
| Last completed and independently verified | Gate G1 (server security review) and the fix of its follow-up finding N-1 |
| Interrupted work | None mid-edit. The frontend architecture agent finished its scope and reported when told to stop; its last end-to-end run completed normally |
| Next task | Verify the client work (resume plan step 1) |
| Authorization | The owner's start instruction of 2026-11-30 covers work packages 0 to 8 up to the final approval gate. Not Stage 05, not Git push |

## 2. Git

| Item | Value (verified at the checkpoint) |
|---|---|
| Branch | `rebuild/v2` |
| HEAD | `db337765491055505be4fc5e725c7e5a5796e462` (`chore: complete security remediation and authentication readiness`) |
| Working tree | All Stage 04 work is **uncommitted**: before this checkpoint's documents, 78 modified or deleted and 108 untracked paths; nothing staged; no stash |
| Deleted path | `client/src/app/session-fixture.ts`, moved to `client/src/app/dev/session-fixture.ts` |
| Push | Never |

`git status --untracked-files=all` is the authoritative file list. By area: `server/src/modules/auth/` (new services, tokens, policy, mail, routes), `server/src/middlewares/`, `server/src/modules/{audit-logs,employees,roles,settings}/`, `server/src/seeds/administrator.ts`, `server/src/shared/`, `server/src/shutdown.ts`, `server/scripts/{auth,db}/`, server tests, `client/src/features/auth/`, `client/src/app/`, `client/src/layouts/`, `client/src/lib/`, `client/vite.config.ts`, `tests/{e2e,ui}/`, both Playwright configs, `package.json` (scripts `auth:secrets`, `db:seed-admin`), `.gitignore`, both `.env.example` files, and documentation. No dependency, lockfile, schema, or index change.

Change detection: SHA-256 of every non-documentation file (458 files, `CLAUDE.md` excluded) is in `<dev-root>\tools\verify-stage04\checkpoint\source-manifest.sha256`. From the repository root, in Git Bash: `sha256sum -c --quiet /c/Dev/tools/verify-stage04/checkpoint/source-manifest.sha256` (it does not detect added files; compare `git status`).

## 3. Work packages and gates

| WP | Content | Status | Evidence |
|---|---|---|---|
| 0 | Baseline | PASS | Gates exit 0; 483 browser runs in 12 batches (before any client change); Node 24.22.3 still newest 24.x; audit and signatures clean; bcrypt cost 12 about 268 ms |
| 1 | Configuration, secrets tool, policy, tokens, cookie, content type | PASS | 667 server tests. It had left 3 database tests failing (spawned server without authentication settings); fixed in package 2, assertions unchanged |
| 2 | Audit writer, mail adapter, administrator seed | PASS | 782 server, 752 database |
| 3 | Login, logout, refresh, middleware, CSRF, rate limits | PASS | 914 server, 830 database, 7 e2e |
| 4 | Me, forgot, reset, activation, change password, OpenAPI | PASS | 968 server, 934 database, 7 e2e |
| 5 | Gate G1 and fixes | PASS | [Interim security review](../reports/STAGE_04_SECURITY_REVIEW.md) |
| 6 | Client | **PARTIAL** | Section 5 |
| 7 | Gate G2: real end to end, multi-tab, visual comparison, accessibility | NOT_TESTED (not started) | |
| 8 | Gate G3: reviews, documentation, deliverables | Not started | |

| Gate | Status |
|---|---|
| G0 | PASS |
| G1 | PASS: no open Critical or High. M-1 open (owner). N-1 fixed and tested, **not re-reviewed** |
| G2, G3 | Not started |

## 4. Verification by the main agent

Last full server verification (`n1fix`, 13:53), **valid for the server**: no file under `server/` changed afterwards.

| Check | Result |
|---|---|
| typecheck, lint, format:check | PASS |
| Client tests | 391 PASS (before the client work) |
| Server tests | 1018 PASS, 1 skipped (non-Windows outbox permission test: NOT_TESTED) |
| `test:db` | 940 PASS (19 files) |
| `test:e2e` | 7 PASS |

The N-1 regression tests were shown to fail without the fix (2 failed, 46 passed in the rate-limit file).

Evidence folders under `<dev-root>\tools\verify-stage04\`: `baseline`, `wp1`, `wp2`, `wp3`, `wp4`, `g1fix`, `n1fix`, `checkpoint` (manifest, review probes, an unrun screenshot script). Runner: `run-gates.ps1 -Out <folder> -Gates "typecheck,lint,format:check,test,build,test:db,test:e2e"` (one comma-separated string). Browser batches: `run-ui-batches-baseline.ps1` (all, writes into `baseline`: change its `$log` first) and `run-ui-batch-one.ps1 -Only <batch>` (same). Both folders are local and untracked.

## 5. Work package 6

### 5.1 Done (reported by the agent; **not yet verified by the main agent**)

API client (Bearer, credentials, CSRF header, one retry after `TOKEN_EXPIRED`), Vite `/api` proxy, session controller and provider (memory-only token, restore, Web Locks, BroadcastChannel, conflict retries, cache clearing), protected and public-only routes, safe return paths, reset-token removal from the address, real sign-out, fixture moved to development only. Agent decisions: one cross-tab lock for refresh, sign-in, and sign-out; sign-out reports success only when the server confirms; two conflict retries (250 and 750 ms), then "unavailable"; renewal on demand only; Web Locks wait capped at 30 s.

| Agent-run check on the final client source | Result |
|---|---|
| lint, format:check, typecheck, build | PASS (initial JavaScript 394.85 kB, was 293.78 kB: zod now loads initially) |
| `npm run test` | client 530 PASS (31 files); server 1018 PASS, 1 skipped |
| `test:e2e` (Edge) | 8 PASS |
| Browser: a11y 101, responsive 28, dialogs+forms-table+sorting 48, motion+overlays+popups 48, touch+fonts-network+captures+production+smoke 171 | PASS |
| Browser: shell 30, keyboard 55 | PASS **before** the last source edit; re-run needed |
| Fixture absent from the production build | PASS |

One keyboard run had 1 failure (missing trace file) while a second browser run was started at the same time, against the one-process rule; alone it passed. The cause is an inference.

### 5.2 Remaining

1. Re-run `shell` and `keyboard` browser specs.
2. Regression test for the last edit: `session-controller.ts` `start()` uses its own `started` flag.
3. UI: shared `AuthLayout` and `PasswordInput`; replace the placeholders `SignInPage`, `ForgotPasswordPage`, `ResetPasswordPage` in `client/src/features/auth/pages/` (keep the export names), delete `AuthPlaceholder`; AUTH-01 to 05 states; D4 wording from [design §6](STAGE_04_IMPLEMENTATION_DESIGN.md).
4. Component tests, including T-UI-04 for the new forms; T-UI-06.
5. Restore and unavailable screens: axe, overflow, visual comparison (never run).

### 5.3 Seams for the UI engineer (`client/src/features/auth/`)

- `session-context.ts`: `useSession()` gives `state`, `signIn({email,password,rememberMe})`, `signOut()`, `retry()`; `useRecoveryApi()` gives `requestPasswordReset(email)`, `resetPassword(token,newPassword)`; also `useSignedIn`, `useApiClient`.
- `useSignInContext()`: `notice` (`none`, `signed-out`, `session-expired`) and `returnPageTitle`.
- `authFailureOf(error)`: `invalid-credentials`, `invalid-link`, `password-policy`, `rate-limited`, `unavailable`, `unexpected`; `policyMessage(error)`. `useResetToken()`; `useDocumentTitle` in `layouts/use-document-title.ts`.
- Pages never navigate after sign-in (`PublicOnlyRoute` redirects and unmounts them, so `onSuccess` does not run). Use `useFormSubmission`, not `useMutation`.
- Placeholder headings and statuses are asserted in `session-routes.test.tsx`, `shell.spec.ts`, `production.spec.ts`, and `e2e/session.spec.ts`: update them with the real pages without weakening them.

### 5.4 Test and problem summary

| Group | State |
|---|---|
| Passed, verified by the main agent | Server: type check, lint, format check, 1018 server tests, 940 database tests, 7 end-to-end tests (section 4) |
| Passed, agent report only | Client work: section 5.1 table |
| Failing now | None known |
| Skipped | 1 server test (non-Windows outbox permissions): NOT_TESTED |
| Stale | Browser specs `shell` and `keyboard` |
| Not run | Main-agent verification of the client; UI component tests; gate G2; gate G3; final regression; T-SEC-18; T-API-02 |

| Resolved during Stage 04 | Open |
|---|---|
| Three database tests left failing by package 1 (fixed in package 2, assertions unchanged) | M-1 (owner decision) |
| Review findings H-1 (High), L-1, L-2, L-3, and the rotation-filter test gap ([review](../reports/STAGE_04_SECURITY_REVIEW.md)) | N-1: fixed and tested, independent re-review due |
| N-1 (introduced by the L-1 fix) | S4-9 DEFERRED; owner points in section 8; limits in section 9 |
| First baseline browser run stopped for low memory; remaining batches completed | One keyboard failure during two concurrent browser runs: cause inferred, passed alone |

## 6. Server facts needed later

- Endpoints under `/api/v1/auth`: `login`, `logout`, `refresh` (CSRF: exact `Origin` and `X-BankManager-CSRF: 1`), `me` (GET, PATCH), `forgot-password`, `reset-password`, `change-password`. Shapes: `auth.schemas.ts`, `auth.dto.ts`, OpenAPI (non-production).
- Limits per 15 minutes: login 5 per address and email, 100 per address (400 and 401 only); forgot 3 and 30; reset 50; change password 5 per employee; refresh 60 per session, 1000 per address; authenticated 1000 per employee; other 300 per address.
- Mail link: `<APP_BASE_URL>/reset-password#token=…`; reset 15 minutes, activation 24 hours, cooldown 5 minutes.

Test mapping so far (for the test matrix): `auth-login.db` T-SEC-01, 02, 06, 15, T-CON-06; `auth-refresh.db` T-SEC-05 to 07, OI-08 R1 to R8; `auth-access.db` T-SEC-03, 05, 08; `auth-account.db` T-SEC-13, 14, 24, 26, 27, T-CON-06, T-DOM-12; `auth-recovery.db` T-SEC-16, 19, 25, T-CON-04, 07, D2; `account-http`, `auth-http` T-SEC-12 to 14, T-API-01, 02; `rate-limit` T-SEC-21; `route-access` T-SEC-08; `password-policy`, blocklist cases T-SEC-04, 20. End-to-end parts of T-SEC-07, 19 and T-DOM-12 are NOT_TESTED. Confirm every ID against the test files before writing the matrix.

Timing measured once (bcrypt 12, loopback): sign-in failure cases medians 273.7 to 274.2 ms; forgot-password cases 1.58 to 1.61 ms. No visible difference in this sample; not proof of no leak.

## 7. Approved decisions

[Decision register](STAGE_04_DECISION_REGISTER.md): S4-1 to S4-14 and the open items approved before the start, with **S4-9 DEFERRED**; D1 to D4 approved 2026-11-30. Specifications 06 §3, 10 §1.3, 11 §9 and the design approval status carry D1 to D4. Design: the approved design is binding; the `TXN-03` safety change is still unapproved and is not part of this stage.

## 8. Open points for the owner (none approved)

| ID | Point | State |
|---|---|---|
| M-1 | Any website visited from the branch can consume its address limits (sign-in, recovery, logout, renewal blocked for the window). Proposed: refuse a foreign or absent `Origin` on those routes before their counters. Changes D1 and S4-11 | OWNER_ACTION_REQUIRED |
| Wording | Refusals not covered by D4: "This password contains a character that is not allowed.", "Choose a different password." (test index only) | Report; confirm |
| Client copy | Sign-out failure toast, "The server returned an error. Try again.", "Too many requests. Wait a moment, then try again.": not in the approved design | Report; confirm |
| Behaviour | A signed-in visitor opening a reset link is redirected and the token discarded; no heading focus right after sign-in; toasts not cleared at session end; no password-changed notice (Stage 10) | Report |
| Additions | Per-instance memory of permanently ended sessions (G1 fix); audit entity `Session` for logout and reuse; mail adapter in `modules/auth` as 07 §4 says | Recorded in the design; report |
| Cooldown | Consumed or removed tokens allow a new one within 5 minutes (OI-09 as written; BR-AUTH-08 may read stricter) | Confirm |
| OI-26 | Peers with equal permissions may administer each other: still PROPOSED | Before Stage 05 |
| S4-9 | Compromised-password source | DEFERRED; screening NOT_TESTED; blocks production |

## 9. Risks and limits

In-memory rate limits, one instance. A shared branch address can block a colleague's sign-in. Background mail work is lost on a crash or after the 4 s drain, with no queue cap. A new password equal to the current one is accepted. Lone UTF-16 surrogates are accepted and equivalent to each other. Control characters in names are not forbidden. An explicit foreign ACL entry on the mail outbox would survive restriction; the existing `.local\mail-outbox` is restricted only when an adapter next starts on that folder. A malformed logout clears the cookie without revoking. Preflights and CSRF-rejected sign-ins are not limited. A limited address still has a body parsed before 429, and one lookup per distinct ended session. Timing differences reduced, not eliminated. No production mail transport or blocklist: production start is refused. The real process signal path, Linux, GitHub Actions, other browsers, screen readers, devices: NOT_TESTED. `__Secure-` does not stop a sibling host setting a same-named cookie (dedicated host before deployment). Legacy credential remediation still blocks any publication.

Process deviations to report: one server agent once ran an editing script with the global Node 24.8.0; the client agent once ran two browser runs at the same time; two test timeouts were widened because of machine load (`startup.test.ts` to 30 s, a rate-limit window to 2 s), assertions unchanged.

## 10. Documentation still to do (package 8)

10 (states only API-50 is implemented; S4-6 "not yet implemented"), `docs/database/08`, `09`, `10` (administrator seed, command, tests), README (setup, secrets, seed), 07 §2 (fixture path), root `.env.example` (`API_PROXY_TARGET`), client `env.ts` comment, the six deliverables. Stage 05 note: bound `normalizeDescription` (`server/src/shared/idempotency.ts`) before any route reaches it.

## 11. Environment at the checkpoint

No `mongod`, `node`, headless browser, or listener on the project ports; only the main agent's shell. Both database instances are stopped; the development database was never seeded or written in Stage 04. Development authentication secrets have **not** been generated. No secret, root `.env`, database data, or log was opened. No machine setting changed. Peer Claude sessions listed as offline are not part of this work.

## 12. File list at the second stop

Output of `git status --porcelain=v1 --untracked-files=all` (`M` modified, `D` deleted, `??` new).

```text
 M .env.example
 M .gitignore
 M CLAUDE.md
 M client/.env.example
 M client/src/app/AppProviders.test.tsx
 M client/src/app/AppShell.tsx
 M client/src/app/ShellFrame.tsx
 M client/src/app/dev/DevPreviewShell.tsx
 M client/src/app/query-client.ts
 M client/src/app/routes.test.tsx
 M client/src/app/routes.tsx
 D client/src/app/session-fixture.ts
 M client/src/features/system/HomeLink.tsx
 M client/src/features/system/NotFoundPage.tsx
 M client/src/layouts/AppLayout.tsx
 M client/src/layouts/route-handle.ts
 M client/src/lib/api-client.test.ts
 M client/src/lib/api-client.ts
 M client/src/lib/api-error.ts
 M client/src/lib/error-reporting.ts
 M client/src/main.tsx
 M client/vite.config.ts
 M docs/design/DESIGN_APPROVAL_STATUS.md
 M docs/progress/NEXT_TASKS.md
 M docs/progress/PROJECT_STATUS.md
 M docs/progress/STAGE_04_DECISION_REGISTER.md
 M docs/progress/STAGE_04_PLAN.md
 M docs/specifications/06_SYSTEM_ARCHITECTURE.md
 M docs/specifications/10_API_CONTRACTS.md
 M docs/specifications/11_SECURITY_ARCHITECTURE.md
 M package.json
 M playwright.config.ts
 M playwright.ui.config.ts
 M server/scripts/db/cli.ts
 M server/scripts/db/lib/commands.ts
 M server/scripts/db/lib/instance.ts
 M server/scripts/db/lib/layout.ts
 M server/scripts/db/lib/report.ts
 M server/scripts/db/lib/secrets.ts
 M server/src/api-v1.router.ts
 M server/src/app.ts
 M server/src/config/env.ts
 M server/src/config/local-files.ts
 M server/src/docs/docs.routes.ts
 M server/src/docs/docs.test.ts
 M server/src/docs/openapi.ts
 M server/src/middlewares/error-handler.ts
 M server/src/modules/audit-logs/audit-changes.test.ts
 M server/src/modules/audit-logs/audit-changes.ts
 M server/src/modules/employees/employee.coordination.ts
 M server/src/modules/health/health.routes.ts
 M server/src/seeds/seed-guard.ts
 M server/src/server.ts
 M server/src/shared/database-errors.ts
 M server/src/shared/envelope.ts
 M server/src/shared/errors.ts
 M server/src/tests/database/connection.db.test.ts
 M server/src/tests/errors.test.ts
 M server/src/tests/runtime-guard.test.ts
 M server/src/tests/server-database.test.ts
 M server/src/tests/startup.test.ts
 M server/src/tests/test-app.ts
 M server/src/types/express.d.ts
 M tests/e2e/smoke.spec.ts
 M tests/ui/a11y.spec.ts
 M tests/ui/captures.spec.ts
 M tests/ui/dialogs.spec.ts
 M tests/ui/fonts-network.spec.ts
 M tests/ui/forms-table.spec.ts
 M tests/ui/keyboard.spec.ts
 M tests/ui/motion.spec.ts
 M tests/ui/overlays.spec.ts
 M tests/ui/popups.spec.ts
 M tests/ui/production.spec.ts
 M tests/ui/responsive.spec.ts
 M tests/ui/shell.spec.ts
 M tests/ui/sorting.spec.ts
 M tests/ui/touch.spec.ts
 M tests/ui/warmup.setup.ts
?? client/src/app/app-session.ts
?? client/src/app/dev/DevShell.tsx
?? client/src/app/dev/session-fixture.ts
?? client/src/app/session-routes.test.tsx
?? client/src/features/auth/PublicOnlyRoute.tsx
?? client/src/features/auth/RequireSession.tsx
?? client/src/features/auth/ResetTokenBoundary.tsx
?? client/src/features/auth/RestoreScreen.tsx
?? client/src/features/auth/SessionProvider.tsx
?? client/src/features/auth/auth-api.ts
?? client/src/features/auth/auth-failure.ts
?? client/src/features/auth/me.ts
?? client/src/features/auth/pages/AuthPlaceholder.tsx
?? client/src/features/auth/pages/ForgotPasswordPage.tsx
?? client/src/features/auth/pages/ResetPasswordPage.tsx
?? client/src/features/auth/pages/SignInPage.tsx
?? client/src/features/auth/reset-token.ts
?? client/src/features/auth/return-path.test.ts
?? client/src/features/auth/return-path.ts
?? client/src/features/auth/session-context.ts
?? client/src/features/auth/session-controller.test.ts
?? client/src/features/auth/session-controller.ts
?? client/src/features/auth/tab-coordination.test.ts
?? client/src/features/auth/tab-coordination.ts
?? client/src/features/auth/use-sign-in-context.ts
?? client/src/features/system/AnonymousNotFoundPage.tsx
?? client/src/layouts/app-pages.ts
?? client/src/layouts/use-document-title.ts
?? client/src/test/session.ts
?? docs/progress/STAGE_04_IMPLEMENTATION_DESIGN.md
?? docs/progress/STAGE_04_RESUME_PLAN.md
?? docs/progress/STAGE_04_SESSION_CHECKPOINT.md
?? docs/reports/STAGE_04_SECURITY_REVIEW.md
?? server/scripts/auth/cli.ts
?? server/scripts/auth/lib/secrets.ts
?? server/src/config/auth-env.test.ts
?? server/src/config/auth-env.ts
?? server/src/middlewares/authenticate.ts
?? server/src/middlewares/authorize.ts
?? server/src/middlewares/content-type.ts
?? server/src/middlewares/csrf.ts
?? server/src/middlewares/ip-rate-limit.ts
?? server/src/middlewares/no-store.ts
?? server/src/middlewares/rate-limit.ts
?? server/src/middlewares/route-registry.ts
?? server/src/modules/audit-logs/audit-writer.test.ts
?? server/src/modules/audit-logs/audit-writer.ts
?? server/src/modules/auth/access-token.test.ts
?? server/src/modules/auth/access-token.ts
?? server/src/modules/auth/account.controller.ts
?? server/src/modules/auth/auth.controller.ts
?? server/src/modules/auth/auth.dto.ts
?? server/src/modules/auth/auth.routes.ts
?? server/src/modules/auth/auth.schemas.test.ts
?? server/src/modules/auth/auth.schemas.ts
?? server/src/modules/auth/auth.service.ts
?? server/src/modules/auth/blocklist.ts
?? server/src/modules/auth/credential-token.ts
?? server/src/modules/auth/dependencies.ts
?? server/src/modules/auth/ended-sessions.test.ts
?? server/src/modules/auth/ended-sessions.ts
?? server/src/modules/auth/file-mail.test.ts
?? server/src/modules/auth/file-mail.ts
?? server/src/modules/auth/identity.ts
?? server/src/modules/auth/mail.ts
?? server/src/modules/auth/new-password.ts
?? server/src/modules/auth/password-policy.test.ts
?? server/src/modules/auth/password-policy.ts
?? server/src/modules/auth/password.service.test.ts
?? server/src/modules/auth/password.service.ts
?? server/src/modules/auth/recovery.service.ts
?? server/src/modules/auth/refresh-cookie.ts
?? server/src/modules/auth/refresh-token.test.ts
?? server/src/modules/auth/refresh-token.ts
?? server/src/modules/auth/self-service.ts
?? server/src/modules/auth/session.service.ts
?? server/src/modules/employees/employee.deactivation.ts
?? server/src/modules/roles/authority.test.ts
?? server/src/modules/roles/authority.ts
?? server/src/modules/roles/role.authority-reader.ts
?? server/src/modules/settings/settings.reader.ts
?? server/src/seeds/administrator.test.ts
?? server/src/seeds/administrator.ts
?? server/src/shared/background-tasks.ts
?? server/src/shared/restrict-access.ts
?? server/src/shared/route-access.ts
?? server/src/shared/validation.ts
?? server/src/shutdown.ts
?? server/src/tests/account-http.test.ts
?? server/src/tests/auth-http.test.ts
?? server/src/tests/auth-secrets.test.ts
?? server/src/tests/background-tasks.test.ts
?? server/src/tests/content-type.test.ts
?? server/src/tests/database/administrator-seed.db.test.ts
?? server/src/tests/database/audit-writer.db.test.ts
?? server/src/tests/database/auth-access.db.test.ts
?? server/src/tests/database/auth-account.db.test.ts
?? server/src/tests/database/auth-login.db.test.ts
?? server/src/tests/database/auth-recovery.db.test.ts
?? server/src/tests/database/auth-refresh.db.test.ts
?? server/src/tests/database/support/auth.ts
?? server/src/tests/database/support/recovery.ts
?? server/src/tests/error-mapping.test.ts
?? server/src/tests/rate-limit.test.ts
?? server/src/tests/route-access.test.ts
?? server/src/tests/support/auth-app.ts
?? server/src/tests/support/auth-env.ts
?? server/src/tests/support/auth-requests.ts
?? server/src/tests/support/route-walker.ts
?? tests/e2e/session.spec.ts
?? tests/ui/session.ts
```
