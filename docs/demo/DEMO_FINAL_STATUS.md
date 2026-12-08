# Demo final status

Date: 2026-12-07. **Not merged. Not deployed. Not publicly exposed.** The branch `demo/live-preparation` is pushed to the `publish` remote for CI.

- Implementation: complete for the hosted demo profile (persona entry, restrictions, bootstrap,
  reset, 30-day synthetic history, same-origin hosting, `render.yaml`).
- Commits are on `demo/live-preparation`; `main` (published) is `b5d517e` and unchanged.
- Gate 1, Node.js security release: **OPEN.** Announced for 2026-12-09, pre-announcement only,
  and 9 December is a target date; no version numbers published on 2026-12-07 (secondary sources). No public exposure before it is applied
  (`NODE_VERSION`, `engines.node`, `.nvmrc`, CI matrix together).
- Atlas cluster: Free M0, database `bankmanager_demo`, least-privilege user, owner address only. **`npm run demo:check-atlas` on Atlas: `RESULT: PASS`** (2026-12-07, run and reported by the owner). Render: account signed in and repository connected; **no deployment**. CI run #16 on `a7fc14d`: all six jobs passed (checked 2026-12-08). Gate 1 re-checked on nodejs.org on 2026-12-08: still pre-announced only.
- Gate 2, first deployment checks on real Atlas and Render: **OPEN** (needs the owner's accounts).
- Gate 3, CI on the final code: **MET for run #15** (`5f46d75`, all six jobs). The Node.js update will change the code, so CI must pass again afterwards.
- Gate 4, browser suites: e2e **MET** (90 passed) and `test:ui` **MET** in CI. The intermittent demo entry failure is resolved (test report section 6).
- S4-9 stays DEFERRED for real deployments; the demo has no password input.
- Independent final security review: **done** (read-only reviewer, section 6a of the review); the high finding and the entry-limit finding are fixed and tested. Residual accepted risks are listed there.

Owner steps: see `DEMO_DEPLOYMENT_GUIDE.md` (Atlas, Render). Nothing is purchased; no card.
