# Stage 04 — test matrix

Date: 2026-12-01. Windows 11, isolated Node.js 24.22.3, MongoDB 8.0.38 test replica set, installed Microsoft Edge. Evidence (outside the repository): `<dev-root>\tools\verify-stage04\wp9` (this session) and `wp8` (earlier the same day).

## 1. Runs on the final source

Final source manifest: `<dev-root>\tools\verify-stage04\checkpoint5\source-manifest.sha256` (476 files; Markdown and `docs/` excluded). The last edit (V-2a: one link and its test) came after the first `checkpoint5` run: type check, lint, format check, build, and all client tests were repeated after it; server, database, and end-to-end runs were not, because it touches no server file and no flow the end-to-end suite follows.

| Check | Result |
|---|---|
| typecheck, lint, format:check, build | PASS |
| Unit and component tests | PASS: client 589 (34 files); server 1049, 1 skipped (41 files) |
| `test:db` | PASS: 941 (19 files) |
| `test:e2e` | PASS: 37 of 37, one run |
| Browser and accessibility batches | See section 2 |
| `npm audit` (0 advisories), registry signatures (502 packages), `npm ls` | PASS. The lockfile has not changed since |
| T-SEC-18 pattern scan | PASS (section 3) |
| Screen readers, Firefox, Safari, physical devices, compiled server, Linux, GitHub Actions | `NOT_TESTED` |

The skipped test is `server/src/modules/auth/file-mail.test.ts` (outbox folder mode on systems other than Windows): `NOT_TESTED`.

### 1.1 Closure regression of 2026-12-02

On the same source (manifest `checkpoint5` matched; evidence `<dev-root>\tools\verify-stage04\closure`): typecheck, lint, format:check, build PASS; client 589, server 1049 (1 skipped), `test:db` 941, `test:e2e` 37 of 37, browser batch `production-smoke` 18 of 18 PASS; `npm audit` 0, 502 signatures, `npm ls` PASS; T-SEC-18 PASS with the same 12 synthetic matches. This repeats the server, database, and end-to-end runs that had not followed V-2a. The owner's manual checks are separate evidence ([owner acceptance](STAGE_04_OWNER_ACCEPTANCE_REPORT.md)).

## 2. Browser batches

All 30 batches have a PASS on source that renders what they check: **791 executions, 0 failed, 0 flaky, 0 skipped**, in installed Edge, one batch at a time with one worker.

| Batches | Source | Executions |
|---|---|---|
| 12 that render a component changed in the last work: `a11y-*-state-auth` (2), `states-*-auth` (4), `keyboard-*-states` (2), `responsive-states`, `forms-table`, `shell`, `production-smoke` | `checkpoint5` | 349 (includes two new states for the added screen) |
| 18 others, `touch-390` and `touch-820` among them: shell and showcase routes, other states, dialogs, popups, sorting, overlays, motion, fonts, captures | `checkpoint4` | 442 |

Why the 18 were not repeated: the later changes are in the authentication pages, the restore screen, the sign-out handler, and the re-hiding of a revealed password; those batches render unchanged markup.

Four of the 12 (`a11y-390-state-auth`, `a11y-1440-state-auth`, `states-390-auth`, `states-768-auth`) ran just before the last edit, which changes only the target of one link; for the test user the rendered markup is identical.

## 3. Secret scan

**PASS** on the final files (`wp9secret-scan-final.log`): 855 text files scanned, 894 binary files skipped, 12 matches, each a synthetic test fixture or a code identifier, the same twelve as in the earlier scan. The scan reads only files Git would accept; ignored files, secrets, and data are never opened. It is a pattern scan, not a complete secret scanner.

## 4. By test ID

"Share" means the part due in Stage 04; the rest belongs to the named stage.

| ID | Status | Main evidence | Note |
|---|---|---|---|
| T-SEC-01 | PASS | `auth-login.db` | |
| T-SEC-02 | PASS (share) | `auth-login.db`, `auth-recovery.db`, e2e `sign-in` | Deactivation through the service function; endpoint in Stage 05 |
| T-SEC-03 | PASS | `auth-access.db`, `auth-http` | |
| T-SEC-04 | PASS | `access-token`, `auth-http` | |
| T-SEC-05 | PASS | `auth-access.db`, `auth-refresh.db`, `auth-login.db`, e2e `sign-in` | Time injected for expiry |
| T-SEC-06 | PASS | `auth-refresh.db`, `auth-login.db` | |
| T-SEC-07 | PASS | `auth-refresh.db`, e2e `multi-tab`, `session-end`, `sign-in`; client session tests | One end-to-end case depends on timing (R5-7); it now reports the elapsed time |
| T-SEC-08 | PASS (current routes) | `route-access`, `auth-access.db` | Repeats through Stage 10 |
| T-SEC-09 | PASS (share) | `auth-access.db`, e2e `access` | Administration endpoints in Stage 05 |
| T-SEC-10, 11 | `NOT_TESTED` | | Stage 05 |
| T-SEC-12 | PASS | `auth-http`, `rate-limit` | |
| T-SEC-13 | PASS (current routes) | `auth-http`, `account-http`, `auth-account.db` | No search surface yet |
| T-SEC-14 | PASS (current routes) | same | |
| T-SEC-15 | PASS (current routes) | `auth-login.db`, `auth-account.db` | |
| T-SEC-16 | PASS | `auth-recovery.db` | |
| T-SEC-17 | PASS (share) | `auth-account.db`, `auth-recovery.db`, `auth-login.db` | Deactivation endpoint in Stage 05 |
| T-SEC-18 | PASS | `secret-scan.py` | Pattern scan (section 3) |
| T-SEC-19 | PASS (share) | `auth-recovery.db`, e2e `recovery` | Administrator issue and reissue in Stage 05 |
| T-SEC-20 | **PARTIAL** | `password-policy`, `auth-recovery.db` | Rules and synthetic lists only. Compromised-password screening: `NOT_TESTED` (S4-9 `DEFERRED`) |
| T-SEC-21 | PASS | `rate-limit`, `account-http`, `auth-*.db`, e2e `sign-in` | In-memory counters, one instance |
| T-SEC-22, 23 | `NOT_TESTED` | | Stages 07 to 09 |
| T-SEC-24 | PASS (share) | `auth-account.db`, `authority` | Self-targeted administration in Stage 05 |
| T-SEC-25 | PASS on Windows | `file-mail`, `administrator` seed tests, `administrator-seed.db`, `auth-recovery.db` | Non-Windows folder permissions skipped |
| T-SEC-26 | PASS (Stage 04 actions) | `audit-writer` (unit, database), `auth-account.db`, `administrator-seed.db` | Repeats in Stage 10 |
| T-SEC-27 | PASS (share) | `auth-account.db`, `docs.test` | Stage 05 APIs |
| T-CON-01 to 03 | `NOT_TESTED` | | Stages 05, 07 |
| T-CON-04 | PASS | `auth-recovery.db` | |
| T-CON-06 | PASS | `auth-login.db`, `auth-account.db` | Deactivation at service level |
| T-CON-07 | PASS (share) | `auth-recovery.db` | Endpoint in Stage 05 |
| T-DOM-12 | PASS (share) | `auth-account.db`, e2e `access` | Profile page in Stage 10 |
| T-API-01, 02 | PASS (current routes) | `errors`, `content-type`, `account-http` | |
| T-UI-01 | PASS (current screens) | UI `responsive`; e2e layout checks | Edge only |
| T-UI-02, 03 | PASS (current screens) | UI `keyboard`, `dialogs`; e2e `sign-in`, `access` | Edge only |
| T-UI-04 | PASS | `auth-pages`, `PasswordInput`, `Form`, UI `forms-table` | |
| T-UI-05 | **PARTIAL** | UI `a11y`, `keyboard` | Automated checks only; no manual review |
| T-UI-06 | PASS (current screens) | `AuthLayout`, UI `motion` | |
| T-UI-07, 08 | PASS (current surfaces) | `DataTable`, `session-routes`, UI states; e2e `access` | Feature pages later |
| T-UI-09, 10 | `NOT_TESTED` | | Stage 08 (generic duplicate-submission tests exist) |
| T-UI-11 | PASS (share) | `session-routes`, e2e `access` | Feature actions later |
| T-UI-12 | `NOT_TESTED` for feature pages | component tests | Stage 05 onward |

## 5. Acceptance criteria

| Criterion | Status | Reason |
|---|---|---|
| AC-SEC-01 Authentication and sessions | PASS | |
| AC-SEC-02 Passwords and tokens | **PARTIAL** | S4-9 deferred |
| AC-FUN-01 | **PARTIAL** | S4-9 deferred |
| AC-SEC-03, AC-SEC-04 | **PARTIAL** | Stage 04 share passes; they repeat through Stage 10 |
| AC-SEC-07 Safe audit and mail | PASS | Development adapter only |
| AC-SEC-12 Safe seeds, no tracked secrets | PASS | Pattern scan, not a complete secret scanner |
| AC-FUN-03, 10, 12; AC-UI-05 | **PARTIAL** | Completed in Stages 05 and 10 |

## 6. Changed test expectations in Stage 04 work package 8

Refresh count 1 to 0 on the reset page (R3-2). One database limit case allows two refusals because sign-out has its own limit (R1-1). Every sign-in failure case expects 401, the over-long password included (R5-6). An unreadable password index at the seed is `BLOCKLIST_UNAVAILABLE` instead of `SERVICE_UNAVAILABLE` (R2-4). No test, rule, or retry setting was removed or disabled.
