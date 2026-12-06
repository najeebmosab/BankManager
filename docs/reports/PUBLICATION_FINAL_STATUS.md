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

- The legacy repository (`najeebmosab/BankManeger`) is public and the signed-in GitHub account administers it, so its visibility can be changed to private. Nothing was changed.
- The legacy repository stays separate: no legacy commit, branch, or tag is imported; no exposed credential was tested.
- Making it private **does not revoke** anything that was exposed since 2023-03-26. Revocation of the legacy database user, network access, and signing secret remains **unverified**.

## 3. Online demo: implementation plan (not started, nothing purchased)

1. **Now:** source publication with README and screenshots (no demo URL claimed).
2. **Step 1, free, no server:** record a short walkthrough GIF/video for the README.
3. **Step 2, free, static:** GitHub Pages demo of the real React client with an in-browser mock API on synthetic data (new code and approval needed; no server attack surface).
4. **Step 3, optional full stack, free tiers:** client and Express on one free Node host, MongoDB Atlas free replica set (transactions available). Preconditions: apply the Node.js security release (announced for 2026-12-09), resolve S4-9 (or an explicit demo profile), a `disabled` mail transport, a read-mostly demo role with a scheduled re-seed, secrets only in the host's secret store, restricted database user and network policy, README cold-start notice. Keep every production refusal in place; do not run the demo as `development`.
