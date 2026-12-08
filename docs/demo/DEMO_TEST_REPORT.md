# Demo test report

Date: 2026-12-07. Branch `demo/live-preparation`. Runtime Node.js 24.22.3 (isolated).
Statuses follow CLAUDE.md; anything not executed is `NOT_TESTED`.

## 1. Results

| Check | Status | Detail |
|---|---|---|
| `typecheck`, `lint`, `format:check` | PASS | clean after the last change (lint and typecheck re-run after final edits) |
| Server and client unit (`npm run test`) | PASS | GitHub Actions run #15, both Node matrix entries. Supersedes the partial local server run of 2026-12-06 (two test cases edited while it ran) |
| Client unit, local (2026-12-06) | PASS | 1006 passed (58 files) |
| `npm run test:db` (real replica set) | PASS | 1390 passed (34 files), run before the session-expiry test was added |
| `test:db -- demo-profile` (final) | PASS | 15 passed, including history spread, ledger chain consistency, 2-hour persona session end |
| `npm run test:demo` (new, Edge, no server) | PASS | 8 passed: role chooser, persona session without `/auth/login`, keyboard order and Enter, rate-limit and unavailable messages, axe (ready and focused), no horizontal overflow and button size at 320, 768, 1280 px |
| `test:e2e` parts 1 and 2 (sign-in, access, session, multi-tab, recovery, session-end) | PASS | exit 0 (224 s and 160 s) after the demo auth changes |
| `test:e2e` parts 3 to 13 locally | NOT_TESTED | stopped for low memory; the whole suite passes in GitHub Actions (next row) |
| GitHub Actions run #15, commit `5f46d75`, branch `demo/live-preparation` | PASS | all six jobs succeeded: quality gate (Node 24.22.3 and latest 24.x), database integration, dependency audit, browser smoke tests (**90 e2e passed** and the demo entry tests), and the browser UI suite |
| `test:ui` (visual, axe, responsive suites of the application) | PASS in CI | runs #13 to #15, bundled Chromium on Linux, 758 tests listed in 16 files, job succeeded. Locally on Windows only `overlays`, `popups`, and `forms-table` were run |
| GitHub Actions `b5d517e` on `main` | PASS | run #6 succeeded (public page, read 2026-12-06) |
| Real Atlas Free: transactions; Render: `X-Forwarded-Proto`, client address | NOT_TESTED | first-deployment checks (guide section 4) |
| Screen-reader and physical-device checks | NOT_TESTED | |

## 2. Changes verified in this session

1. Demo entry page tests (`tests/demo`, `playwright.demo.config.ts`, `npm run test:demo`).
2. Synthetic history over 30 days: services stamp `createdAt` from the injected clock; the seed
   uses `createHistoryClock`. Proven: at least 14 distinct activity days, nothing in the future,
   no record predates its account or customer, each account's snapshots chain without a gap,
   every balance equals its ledger, a second seed adds nothing, employees are not back-dated.
3. Session limits: a persona session lasts at most 2 hours from creation; refresh works inside
   and is refused after.
4. Profile gating: `DEPLOYMENT_PROFILE=demo` must be named explicitly, requires
   `NODE_ENV=production`, and `TRUSTED_PROXY_HOPS` is refused for the standard profile; an
   unknown name is refused; a standard production app exposes no demo route (database test).

## 3. Not covered / residual

- Concurrency of many visitors on one Atlas Free cluster is not load tested.
- Audit-log entries of the seeded history show the seeding time (documented limit).

## 4. Independent security review

A separate read-only reviewer found one high (mixed-case paths bypassed the deny list) and two
medium issues (uncounted successful persona entries; reset races). The first two are fixed and
tested; the others are mitigated or accepted. See `DEMO_SECURITY_REVIEW.md` section 6a.

## 5. CI findings fixed on 2026-12-06

Two flaky checks found by CI were corrected: a database test that matched "555" inside a random
request id, and an end-to-end check of a duplicated toast. The test-database start step now
detects a stopped container and retries once (an earlier run had failed there).

## 6. UI suite diagnosis (2026-12-07)

Run #11 named seven failures once `tests/ci-failure-reporter.mjs` published them as an
annotation. All were timing assumptions in the tests; no product code was changed.

| Failures | Cause | Fix |
|---|---|---|
| 1, `forms-table` (server field error) | The test released the arrow key at once. The radio group moves focus on a timer and checks the radio only while the key is down. Reproduced locally on a headless shell | The key is held for 50 ms |
| 6, `overlays` and `popups` (tooltip in a dialog) | The test left a tooltip trigger and returned within about 9 ms. The closing tooltip, still mounted, took the reopening for another tooltip and closed it. Shown by a temporary event log in run #12; not reproduced locally | The tests wait for the closed tooltip to leave |

Known product behavior, accepted: a person who left such a trigger and returned before the
fade-out ended would see no tooltip until the next focus or hover. Tooltips are never the only
source of information.

**Intermittent demo entry failure, resolved.** The step failed in runs #10 and #14, both on
commits that changed only documents. Run #14 named it: axe `color-contrast` on the entry page.
The page fades in, so contrast was sometimes measured on half-transparent text. The test now
waits for the animations to end (no axe rule is disabled); 10 repeated local runs and run #15
passed. The test name of run #10 was not recorded; the same cause is inferred.

The UI job stays informational (`continue-on-error`): a red job does not block a deployment, so
read its result before every merge.

## Atlas check and the seeding session (2026-12-07)

The seed back-dates 30 days of history and also opened its administrator session with that
clock, so the session was already expired for the server. MongoDB's TTL monitor (one pass a
minute) deletes such a session; a seed on Atlas lasts long enough to be hit, a local one did
not. The next operation answered `SESSION_REVOKED`. A first deployment on Render would have
failed the same way at startup. Fix: the seeding session lives by the real clock; ledger
records stay back-dated; no index, privilege, or session check changed.

Evidence, all local and on throwaway instances: reproduced with `ttlMonitorSleepSecs=1`
(same error); the check passes twice with the fix under that setting; the new test in
`demo-profile.db.test.ts` fails without the fix and passes with it; unit tests, `test:db`
(1394), lint, format, typecheck, and build pass. Browser suites and CI were not rerun.

**Rerun on Atlas after the fix: `RESULT: PASS`** (run and reported by the owner).

## Render rehearsal and restart safety (2026-12-07)

- A clean copy built with Render's environment failed (`tsc` not found): `NODE_ENV=production`
  made `npm ci` omit development tools. With `npm ci --include=dev` it builds, and the built
  server stops at `DATABASE_UNREACHABLE` for a non-existent host. Not run on Render itself.
- The server seeds at every start. After a seeded customer was renamed, seeding threw and the
  server could not start again (reproduced on a throwaway instance). Startup now empties the
  demo collections and seeds again for application-level seed failures only; the new test
  passes, demo database tests 26 of 26.
- Local unit tests: server 1333 passed, 1 skipped; client 1006 of 1006 on the last full run.
  Intermittent and unexplained: `auth-pages.test.tsx` "applies no password rule at sign-in"
  failed twice (once alone). The full `test:db` (1394) ran before the restart fix.

## Checks of 2026-12-08

- GitHub Actions run #16, commit `a7fc14d`: all six jobs succeeded, the UI suite included.
- `auth-pages.test.tsx` intermittent failure, diagnosed: one cold run of five failed two tests
  with `Unable to find role="heading" and name "Overview"`; the four warm runs passed. Signing
  in lands on the lazy dashboard route, whose first transform can outlast the one second
  `findByRole` waits (inferred from that pattern). Test-only fix: the module is loaded in
  `beforeAll`. The cold failure is intermittent, so passing runs do not prove it gone.
- After the fix, locally on Node.js 24.22.3: typecheck, format check, lint of the changed file,
  client unit 1006 passed, server unit 1333 passed and 1 skipped. `test:db`, browser suites,
  and CI were not rerun locally before the commit.
- Node.js: https://nodejs.org/en/blog/vulnerability/december-2026-security-releases still
  announces 26.x, 24.x, and 22.x releases (highest severity HIGH) "on, or shortly after"
  2026-12-09. Newest 24.x is 24.23.0 (2026-11-30, not a security release).
