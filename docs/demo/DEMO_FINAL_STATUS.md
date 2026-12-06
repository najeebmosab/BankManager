# Demo final status

Date: 2026-12-06. **Not deployed. Not pushed. Not publicly exposed.**

- Implementation: complete for the hosted demo profile (persona entry, restrictions, bootstrap,
  reset, 30-day synthetic history, same-origin hosting, `render.yaml`).
- Local commits on `demo/live-preparation`; `main` (published) is `b5d517e` and unchanged.
- Gate 1, Node.js security release: **OPEN.** Announced for 2026-12-09, pre-announcement only,
  no version numbers published on 2026-12-06. No public exposure before it is applied
  (`NODE_VERSION`, `engines.node`, `.nvmrc`, CI matrix together).
- Gate 2, first deployment checks on real Atlas and Render: **OPEN** (needs the owner's accounts).
- Gate 3, CI on the final code: **MET for run #9** (branch pushed to `publish` with the owner's approval, not merged; `main` is still `b5d517e`). Informational UI suite failed in CI and is unresolved.
- Gate 4, browser suites: e2e **MET** in CI (90 passed); `test:ui` **OPEN** (not run locally for memory; CI job failed informationally).
- S4-9 stays DEFERRED for real deployments; the demo has no password input.
- Independent final security review: **done** (read-only reviewer, section 6a of the review); the high finding and the entry-limit finding are fixed and tested. Residual accepted risks are listed there.

Owner steps: see `DEMO_DEPLOYMENT_GUIDE.md` (Atlas, Render). Nothing is purchased; no card.
