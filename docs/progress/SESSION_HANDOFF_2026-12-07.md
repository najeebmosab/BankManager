# Session handoff, 2026-12-07 (Live Demo, deployment preparation)

Read this first, then [NEXT_TASKS.md](NEXT_TASKS.md) and [the demo status](../demo/DEMO_FINAL_STATUS.md).
Communicate with the owner in Arabic.

## Exact stop point

- Branch `demo/live-preparation`, pushed to `https://github.com/najeebmosab/BankManager`.
  `main` is `b5d517e`, unchanged. **Nothing is merged or deployed.**
- Owner: signed in to Render, GitHub repository connected, Free plan chosen, and was on
  "Configure and deploy your new Web Service". **"Deploy Web Service" must not be clicked**;
  leave that page. No service should exist yet.
- Work stopped right after pushing. **CI on the pushed commit has not been checked.**

## MongoDB Atlas

Free M0 cluster, database `bankmanager_demo`, database user with `readWrite` and `dbAdmin` on
that database only, Network Access limited to the owner's address. The cluster host, username,
and password are not recorded here; the owner keeps them.

**`npm run demo:check-atlas` on the real cluster: `RESULT: PASS` (2026-12-07, run and reported
by the owner)**, after the seeding-session fix. It covers TLS, authentication, transactions,
least privilege, schema, seed, deposit, withdrawal, transfer, replay, key reuse, overdraft,
concurrent withdrawals, abort, and ledger consistency. It empties the data afterwards.

## Fixed today

1. Seeding session born expired, deleted by the TTL monitor on Atlas (`SESSION_REVOKED`).
2. Render build would fail: `NODE_ENV=production` omitted the build tools. The build command is
   now `npm ci --include=dev && npm run build` (rehearsed on a clean copy; the built server
   starts and stops at `DATABASE_UNREACHABLE` with a non-existent host).
3. A visitor renaming a seeded customer stopped every later server start. Startup now rebuilds
   the demo data in that case.

Details and evidence: [test report](../demo/DEMO_TEST_REPORT.md).

## Remaining, in order

1. Check CI on the pushed commit (all six jobs, **including the informational UI suite**).
2. One client unit test failed twice and then passed:
   `client/src/features/auth/pages/auth-pages.test.tsx`, "applies no password rule at sign-in".
   Client code did not change today. Diagnose it.
3. After the December Node.js 24.x security release is published (expected 2026-12-09 or
   later, verify at <https://nodejs.org/en/blog/vulnerability>): update `NODE_VERSION` in
   `render.yaml`, `engines.node`, `devEngines`, `.nvmrc`, the CI matrix, and the local runtime
   (ask the owner before downloading it). CI green again.
4. Owner: accept [the demo security review](../demo/DEMO_SECURITY_REVIEW.md) sections 2 and 3,
   then approve the merge to `main`.
5. Owner creates the Render service with
   [the guide, section 3](../demo/DEMO_DEPLOYMENT_GUIDE.md), adds Render's outbound ranges to
   Atlas, and runs the first-deployment checks (section 4).

## On another computer

The repository is public; it contains no credentials. A fresh clone names the remote `origin`
(it is the **new** repository there, not the legacy one that `origin` means on the work
computer). Check out `demo/live-preparation`, use Node.js 24.22.3 with npm 11.19.1, run
`npm ci`. Local database setup is only needed for database or browser tests
([setup](../database/09_LOCAL_DATABASE_SETUP.md)). To run the Atlas check from home, first add
the home address in Atlas Network Access; **never** `0.0.0.0/0`. Claude's memory does not
travel between computers: this file is the record.

---

## Earlier handoff kept for reference

### After development completion

Written 2026-12-06. Supersedes [SESSION_HANDOFF_2026-12-06_STAGES_10_11.md](SESSION_HANDOFF_2026-12-06_STAGES_10_11.md).

- Stages 00 to 11 closed locally on `rebuild/v2` (Stages 08 to 11 with owner acceptance exceptions). Nothing pushed. Latest commits: Stage 10 closure `de1a6dd`, then the Stage 11 closure commit.
- Read first: [delivery report](../reports/FINAL_DELIVERY_REPORT.md), [Stage 11 closure](../reports/STAGE_11_FINAL_CLOSURE_REPORT.md).
- Verification tooling (outside the repository): `<dev-root>\tools\verify-stage10` (`run-gate.ps1`, `run-ui-parts.ps1`, `run-e2e-parts.ps1`). Run `test:ui` one spec at a time and `test:e2e` in 13 parts, in the foreground; Claude Code stops background shells under memory pressure. A shell started inside `client/dist` keeps a handle that breaks the next build: start monitors from the repository root.
- Open owner items: legacy credential remediation; S4-9; production mail; shared rate-limit store; p95 measurements; waived manual checks; Node.js security release (2026-12-09); the dev-only `minimatch` low advisory.
- Shutdown state: development database stopped with `npm run db:stop`; no project process running.
