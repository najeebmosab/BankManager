# Demo final status

Date: 2026-12-07. **Not merged. Not deployed. Not publicly exposed.** The branch `demo/live-preparation` is pushed to the `publish` remote for CI.

- Implementation: complete for the hosted demo profile (persona entry, restrictions, bootstrap,
  reset, 30-day synthetic history, same-origin hosting, `render.yaml`).
- Commits are on `demo/live-preparation`; `main` (published) is `b5d517e` and unchanged.
- Gate 1, Node.js security release: **OPEN.** Announced for 2026-12-09, pre-announcement only,
  and 9 December is a target date; no version numbers published on 2026-12-07 (secondary sources). No public exposure before it is applied
  (`NODE_VERSION`, `engines.node`, `.nvmrc`, CI matrix together).
- Atlas cluster: created by the owner (Free M0, database `bankmanager_demo`, owner address only). First `npm run demo:check-atlas` on Atlas (2026-12-07): connection, transaction support, and least privilege **PASS**; the synthetic seed **FAIL** (`SESSION_REVOKED`), fixed afterwards (test report). The rerun on Atlas is `NOT_TESTED`. CI has not run on the fix (not pushed).
- Gate 2, first deployment checks on real Atlas and Render: **OPEN** (needs the owner's accounts).
- Gate 3, CI on the final code: **MET for run #15** (`5f46d75`, all six jobs). The Node.js update will change the code, so CI must pass again afterwards.
- Gate 4, browser suites: e2e **MET** (90 passed) and `test:ui` **MET** in CI. The intermittent demo entry failure is resolved (test report section 6).
- S4-9 stays DEFERRED for real deployments; the demo has no password input.
- Independent final security review: **done** (read-only reviewer, section 6a of the review); the high finding and the entry-limit finding are fixed and tested. Residual accepted risks are listed there.

Owner steps: see `DEMO_DEPLOYMENT_GUIDE.md` (Atlas, Render). Nothing is purchased; no card.
