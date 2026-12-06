# Session handoff — Live Demo phase (paused 2026-12-06)

Status: **LIVE DEMO — PAUSED, PROGRESS SAVED, READY TO RESUME.** The implementation is
**not finished** and **not deployed**. The earlier handoff of the same date (Stages 10 and 11) is
now [SESSION_HANDOFF_2026-12-06_STAGES_10_11.md](SESSION_HANDOFF_2026-12-06_STAGES_10_11.md).

## 1. Objective

Put the real BankManager (React, Express, TypeScript, MongoDB with transactions; synthetic data;
simulated money) online as a free, public, HTTPS portfolio demo for recruiters, next to the
public GitHub repository `najeebmosab/BankManager` (default branch `main`). No mock backend, no
redesign, nothing paid, nothing exposed before the demo security gates and the Node.js security
release are satisfied. Final reports in Arabic.

## 2. Completed

1. Verified Git and CI. The `c5d2ec8` run had failed at "start the isolated test database"
   (the same step passed in a concurrent job): the readiness wait was raised from 60 to 120 seconds
   and pushed to `main` as `b5d517e` (the only push of this phase; before the pause request). **The
   CI result of `b5d517e` was not checked.**
2. Research (sources: vendor documentation, read 2026-12-06): Render Free web service and Atlas Free
   cluster limits; Node.js security release announced for 2026-12-09 is **not yet published**.
3. Demo profile `DEPLOYMENT_PROFILE=demo` (production only), hosted-database settings, no mail,
   rules-only screening for this profile only, proxy hop count, HTTPS enforcement, same-origin
   client hosting with its own CSP and SPA fallback.
4. Persona sign-in without passwords (`GET /demo/config`, `POST /demo/session`), 2-hour sessions,
   deny list for credential, profile, employee, role, and settings changes.
5. Idempotent startup bootstrap, extended synthetic ledger (12 customers, 17 accounts, 60
   operations, all statuses), bounded reset with target guards, maintenance timer.
6. Client role chooser (build flag `VITE_DEMO_MODE=true`) and friendly refusal messages.
7. `render.yaml` blueprint (free plan, secrets not in the file), documents
   `docs/demo/DEMO_ARCHITECTURE.md`, `DEMO_SECURITY_REVIEW.md`, `DEMO_DEPLOYMENT_GUIDE.md`.

## 3. Current task and exact stopping point

Stopped after the full regression runs of the code and before writing `DEMO_TEST_REPORT.md` and
`DEMO_FINAL_STATUS.md`. No half-written code exists; the working tree is committed.

## 4. Pending, in order

1. Write `docs/demo/DEMO_TEST_REPORT.md` (from section 7 below) and `DEMO_FINAL_STATUS.md` (Arabic
   summary for the owner may be given in chat; the documents are English).
2. Push the branch only after the owner approves; check GitHub Actions for `demo/live-preparation`
   (workflow `on.push` lists only `main` and `rebuild/v2`; pull requests also trigger it).
3. Run `npm run test:e2e` and `npm run test:ui` in sequential batches (not run in this phase);
   add one Playwright smoke test for the demo entry if the profile can be served locally.
4. Responsive check of the entry page (320, 768, 1280) and keyboard/axe check of `DemoSignIn`.
5. Decide the chart history question (all history is created at seed time; see architecture §5).
6. README: add the live-demo section only after a successful deployment, with the real URL.
7. Owner prerequisites (section 9), then merge to `main` (owner approval), then deploy per
   `DEMO_DEPLOYMENT_GUIDE.md`, then record the first-deployment checks (§4 of the guide).
8. Update `NODE_VERSION`, `engines.node`, `.nvmrc`, and the CI matrix together once the December
   Node release exists (never invent the version).

## 5. Decisions made

- Hosting: Render Free web service plus MongoDB Atlas Free (M0). Zero cost; one Node service serves
  client and API. Alternatives were not evaluated further because both meet the requirements.
- Visitor model B: shared, writable, periodically reset (6 hours or 1,500 transactions). Per-visitor
  workspaces (C) rejected as a data-layer rewrite that risks the financial guarantees; read-only (A)
  rejected as it hides the main skill shown.
- S4-9 for the demo only: allowed because no visitor can set a password; production stays fail-closed.
- Restricted in the demo: login, forgot/reset/change password, profile edit, any change under
  employees, roles, settings. Allowed: customers, accounts, transactions.
- Database user for the demo: `readWrite` and `dbAdmin` on `bankmanager_demo` only.

## 6. Files

Created: `server/src/demo/` (`personas.ts`, `restrictions.ts`, `demo.routes.ts`, `site.ts`,
`bootstrap.ts`, `dataset.ts`, and tests `demo-config.test.ts`, `restrictions.test.ts`,
`site.test.ts`), `server/src/tests/database/demo-profile.db.test.ts`,
`client/src/features/auth/pages/DemoSignIn.tsx`, `demo-mode.ts`, `demo-sign-in.test.tsx`,
`render.yaml`, `docs/demo/*` (three documents), this file.
Modified: `server/src/config/{env,auth-env,database-env,database}.ts` (+ `env.test.ts`),
`app.ts`, `server.ts`, `api-v1.router.ts`, `shared/errors.ts`, `modules/auth/{auth.service,
session.service,blocklist,dependencies,file-mail,mail}.ts`, `seeds/demo-data.ts` (exports only),
client `auth-api.ts`, `session-controller.ts`, `session-context.ts`, `SignInPage.tsx`,
`ChangePasswordDialog.tsx`, `admin-failure.ts`, `vite-env.d.ts`, `.github/scripts/start-test-mongodb.sh`.
Renamed: the earlier handoff (see top); links updated in CLAUDE.md, status files, and closure reports.

## 7. Tests executed (actual results)

| Check | Result |
|---|---|
| `npm run typecheck`, `lint`, `format:check`, `npm audit --audit-level=info` | PASS, 0 vulnerabilities |
| `npm run build` with `VITE_DEMO_MODE=true` | PASS; demo text is in the client bundle |
| Server unit (`npm run test --workspace server`) | PASS, 1322 passed, 1 skipped (51 files) |
| Client unit (`npm run test --workspace client`) | PASS, 1006 passed (58 files) |
| `npm run test:db` (real replica set) | PASS, 1389 passed (34 files), incl. 13 new demo tests: persona sign-in over HTTP, CSRF/origin, permissions, deny list, standard profile has no demo route, ledger equals balances, second seed adds nothing, reset guards, reset and reseed |
| `test:e2e`, `test:ui` | NOT_TESTED in this phase |
| Real Atlas cluster, real Render proxy (transactions, `X-Forwarded-Proto`, client address) | NOT_TESTED |
| GitHub Actions on the demo branch | NOT_TESTED (not pushed) |
| Responsive layouts, axe on the entry page | NOT_TESTED |

## 8. Unresolved errors and blockers

- **Security gate:** the Node.js December 2026 security release is not published (2026-12-06). No public
  deployment before it is applied.
- Atlas Free transactions and Render `X-Forwarded-Proto` are unconfirmed by documentation: first-deployment checks.
- The CI result of `b5d517e` is unchecked.
- Reports show a single day of activity (real clock); a decision is open.
- Legacy credential revocation remains unverified (owner accepted the risk earlier).

## 9. External accounts and authorizations still required

Owner: MongoDB Atlas account, Free cluster, restricted database user, network access (guide §2);
Render account linked to GitHub and the Blueprint (guide §3); approval to push and merge
`demo/live-preparation`; approval of the demo security review. Never send passwords in chat; no card.

## 10. Git state at pause

Branch `demo/live-preparation`; latest commit: see the final line of this section, written after the
checkpoint commit; working tree clean after it. `main`/`publish` head: `b5d517e`. `origin` (legacy)
never pushed. `rebuild/v2` equals `b5d517e`. No project process is running (test database stopped).

## 11. Resume commands

```powershell
. C:\Dev\tools\use-bankmanager-node.ps1
cd C:\Dev\BankManager
git status; git branch --show-current   # expect demo/live-preparation
npm run typecheck; npm run lint; npm run format:check
```

Heavy runs one at a time: `npm run test --workspace server`, `npm run test --workspace client`,
`npm run test:db`, then `test:e2e` / `test:ui` in sequential batches.

## 12. Continuation prompt

> Resume the BankManager Live Demo phase. Read CLAUDE.md, docs/progress/SESSION_HANDOFF_2026-12-06.md,
> docs/demo/*.md, PROJECT_STATUS.md and NEXT_TASKS.md. Verify the branch `demo/live-preparation`
> and a clean tree. Check GitHub Actions for `b5d517e` on `main`, and check nodejs.org for the December
> 2026 security release (do not invent versions). Then do the pending tasks in section 4 in order:
> write DEMO_TEST_REPORT.md and DEMO_FINAL_STATUS.md, run e2e and ui batches, check the entry page
> responsively, and prepare the owner steps. Do not push, merge, deploy, create accounts, or buy
> anything without my explicit approval; never ask me for passwords in chat. Reports to me in Arabic.
