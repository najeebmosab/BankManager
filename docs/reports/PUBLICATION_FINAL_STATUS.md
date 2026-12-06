# BankManager: final publication status and online demo plan

Date: 2026-12-06. Branch `rebuild/v2`.

## 1. Publication preparation (done locally)

| Item | Result |
|---|---|
| Machine paths (`C:\Dev\...`) in public documentation | Replaced by `<repo>`, `<tools>`, `<local-data>`, `<dev-root>` (63 files, text only) |
| `minimatch` advisory (GHSA-3924-r96c-gp9w) | Fixed by `npm audit fix`: 11.0.9 to 11.0.10, lock file only. `npm audit`: 0 vulnerabilities |
| `typecheck`, `lint`, `format:check`, `build` | PASS |
| Unit suites | server 1274 passed (1 skipped); client 998 of 1002 passed in one loaded run, the 4 first-render timeouts passed on isolated re-run (78 of 78) |
| Screenshots (15) | All reviewed: synthetic names, masked national IDs, `.example` addresses; approved for publication |
| Git author metadata | Every commit carries the author email of the owner's GitHub account. It becomes public with the history (decision D5 keeps the history). A GitHub no-reply address would need a history rewrite |

## 2. Legacy repository and credentials

- The legacy repository (`najeebmosab/BankManeger`) was public and the signed-in GitHub account administers it. The owner approved making it private (2026-12-06); GitHub requires a two-factor confirmation code for that change, which only the owner can enter, so the change is **pending the owner's code** unless done manually (Settings, Danger Zone, Change visibility).
- The owner explicitly accepted the remaining credential risk and granted a one-time exception to gate B1 for this independent publication.
- The legacy repository stays separate: no legacy commit, branch, or tag is imported; no exposed credential was tested.
- Making it private **does not revoke** anything that was exposed since 2023-03-26. Revocation of the legacy database user, network access, and signing secret remains **unverified**.

## 3. Online demo: implementation plan (not started, nothing purchased)

1. **Now:** source publication with README and screenshots (no demo URL claimed).
2. **Step 1, free, no server:** record a short walkthrough GIF/video for the README.
3. **Step 2, free, static:** GitHub Pages demo of the real React client with an in-browser mock API on synthetic data (new code and approval needed; no server attack surface).
4. **Step 3, optional full stack, free tiers:** client and Express on one free Node host, MongoDB Atlas free replica set (transactions available). Preconditions: apply the Node.js security release (announced for 2026-12-09), resolve S4-9 (or an explicit demo profile), a `disabled` mail transport, a read-mostly demo role with a scheduled re-seed, secrets only in the host's secret store, restricted database user and network policy, README cold-start notice. Keep every production refusal in place; do not run the demo as `development`.

## 4. Publication record (2026-12-06)

- Repository: `najeebmosab/BankManager` (public), default branch `main`, pushed from `rebuild/v2` through the separate `publish` remote without force. `origin` still points at the legacy repository and was never pushed.
- The empty repository already held one README-only commit on a `master` branch (created before the push); it was left in place, and `main` was made the default.
- First CI runs exposed two genuine problems, fixed in normal commits: a strict-mode duplicate toast locator in `tests/e2e/accounts.spec.ts`, and an 8-minute end-to-end budget too small for the hosted runner (now 30 minutes; job limit 40). The workflow also now runs on pushes to `main`.
- CI on `a66ed06`: dependency audit, both quality gates, database integration tests, and the 90 browser tests all passed.
- No license (owner decision D3). Git author metadata (the owner's email) is public in the history.
