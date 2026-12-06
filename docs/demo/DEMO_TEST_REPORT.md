# Demo test report

Date: 2026-12-06. Branch `demo/live-preparation`. Runtime Node.js 24.22.3 (isolated).
Statuses follow CLAUDE.md; anything not executed is `NOT_TESTED`.

## 1. Results

| Check | Status | Detail |
|---|---|---|
| `typecheck`, `lint`, `format:check` | PASS | clean after the last change (lint and typecheck re-run after final edits) |
| Server unit (`npm run test --workspace server`) | PASS (after fix) | first run: 1324 passed, 2 failed. The 2 failures were new `env.test.ts` cases that were edited while the run was in progress; `env.test.ts` re-run alone: 31 passed. A complete server unit run after the fix was not repeated: `PARTIAL` |
| Client unit | PASS | 1006 passed (58 files) |
| `npm run test:db` (real replica set) | PASS | 1390 passed (34 files), run before the session-expiry test was added |
| `test:db -- demo-profile` (final) | PASS | 15 passed, including history spread, ledger chain consistency, 2-hour persona session end |
| `npm run test:demo` (new, Edge, no server) | PASS | 8 passed: role chooser, persona session without `/auth/login`, keyboard order and Enter, rate-limit and unavailable messages, axe (ready and focused), no horizontal overflow and button size at 320, 768, 1280 px |
| `test:e2e` parts 1 and 2 (sign-in, access, session, multi-tab, recovery, session-end) | PASS | exit 0 (224 s and 160 s) after the demo auth changes |
| `test:e2e` parts 3 to 13 | NOT_TESTED | the batch was stopped by the system for low memory (about 1 GB free during part 1); not restarted |
| `test:ui` (visual, axe, responsive suites of the application) | NOT_TESTED | same reason |
| GitHub Actions `b5d517e` on `main` | PASS | run #6 succeeded (public page, read 2026-12-06) |
| GitHub Actions for the demo branch | NOT_TESTED | not pushed |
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
