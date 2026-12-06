# Stage 04A — isolated runtime verification

> **Historical.** Stage 04A closed on 2026-11-30; current results: [final closure report](STAGE_04A_FINAL_CLOSURE_REPORT.md). The text below records the state before closure.

Date: 2026-11-29. Windows 11, 8 GB memory. Base: commit `ad48e762ad39cc55c7199d0e9878514768d9ec11` plus the uncommitted Stage 04A changes.

**Overall: PARTIAL.** Everything that needs no database passes in the workspace on Node.js 24.22.3. Database and end-to-end suites are **BLOCKED**; GitHub Actions is **NOT_TESTED**.

## 1. Release selection and authenticity

Checked on 2026-11-29 against <https://nodejs.org/dist/index.json> and the [vulnerability announcements](https://nodejs.org/en/blog/vulnerability): **v24.22.3** (2026-11-10, npm 11.19.1) is the newest 24.x release and a security release (announcement of 2026-11-11: 16 CVEs, 7 high, 6 medium, 3 low, across the maintained lines). No later 24.x release or announcement was listed. The owner approved the installation.

| Check | Result |
|---|---|
| Download from `https://nodejs.org/dist/v24.22.3/` | `node-v24.22.3-win-x64.zip`, 37,762,649 bytes |
| PGP signature of `SHASUMS256.txt.asc` (`gpgv` 2.4.5, official [release keyring](https://github.com/nodejs/release-keys)) | PASS: good signature, key `5BE8A3F6C8A5C01D106C0AD820B1A390B168D356` (Antoine du Hamel), listed among the active release keys; signed 2026-11-11 |
| Signed list against the unsigned `SHASUMS256.txt` | Same entries; the verified output has one extra trailing blank line |
| Archive SHA-256 | PASS: `e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f` |
| Extracted `node.exe` SHA-256 against the signed `win-x64/node.exe` entry | PASS: `86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6` |
| Authenticode signature of `node.exe` | PASS: Valid, signer OpenJS Foundation |
| Archive paths | 2,459 entries, all inside the top folder |

Keyring file SHA-256: `610b8d249da3d5733f5a128def2dd0294dbbf5b5713e6ca2529db8db419dee00`, obtained over HTTPS from the official repository; that download is the trust anchor of the PGP check.

## 2. Activation and verification

| Path (outside the repository) | Content |
|---|---|
| `<dev-root>\tools\node-v24.22.3-win-x64\` | Runtime, about 102 MB |
| `<dev-root>\tools\use-bankmanager-node.ps1` | Activation script |
| `<dev-root>\tools\npm-prefix-bankmanager\`, `npm-cache-bankmanager\` | Separate npm prefix and cache |
| `<dev-root>\tools\downloads\node-v24.22.3\` | Archive, checksum lists, keyring |

**PowerShell**, in every terminal used for BankManager, including IDE terminals (note the leading dot):

```powershell
. <dev-root>\tools\use-bankmanager-node.ps1
node -v                      # v24.22.3
npm -v                       # 11.19.1
(Get-Command node).Source    # <dev-root>\tools\node-v24.22.3-win-x64\node.exe
```

**Git Bash:**

```bash
export PATH="/c/Dev/tools/node-v24.22.3-win-x64:$PATH"
export npm_config_prefix='<dev-root>\tools\npm-prefix-bankmanager' npm_config_cache='<dev-root>\tools\npm-cache-bankmanager' npm_config_update_notifier=false
node -v && npm -v
```

The script changes the current session only. Other computers and contributors: [README, "Project runtime"](../../README.md#project-runtime). Rollback: close the terminal; delete the paths above to remove the installation.

## 3. Runtime enforcement

| Layer | Definition |
|---|---|
| `engines` and `devEngines` | Node.js `^24.22.3`, npm `>=11.19.1`, `onFail: error` ([documented](https://docs.npmjs.com/cli/v11/configuring-npm/package-json#devengines) for `install`, `ci`, `run`) |
| [`runtime-guard.mjs`](../../runtime-guard.mjs) | Reads `engines.node`; imported by the Vite, Vitest (two), and Playwright (two) configurations, `db/cli.ts`, and `db/with-database.ts` |
| `.nvmrc`, CI matrix | `24.22.3`; matrix `24.22.3` and `24` |
| Tests | [`runtime-guard.test.ts`](../../server/src/tests/runtime-guard.test.ts): accepted and refused versions, fail-closed ranges, consistency of the files, imports, and a child process stopped on a simulated old version |

### Scenarios, run for real

Outdated: global Node.js 24.8.0 with npm 11.2.0.

| Command | Result |
|---|---|
| `npm run` `dev`, `dev:client`, `dev:server`, `build`, `typecheck`, `lint`, `test`, `test:db`, `test:ui`, `test:e2e` | PASS: refused, `EBADDEVENGINES` |
| From `server/`: `npm test`; `npm run build --workspace client` | PASS: refused |
| `npm ci --dry-run`, `npm install --dry-run` | PASS: refused |
| `npx vite build` | PASS: refused |
| Direct `node`: Vitest (client, server, database configuration), Playwright (both configurations), database `cli.ts` and `with-database.ts` | PASS: refused, `Unsupported Node.js 24.8.0` |
| Node.js 24.22.3 running the npm 11.6.0 found in the global installation folder | PASS: refused (corrected 2026-11-30; this row first named npm 11.2.0, which was not tested with 24.22.3) |
| Lockfiles afterwards | Unchanged |

With the project runtime the same direct commands ran (tests listed or passed; the database CLI printed its usage text without a command). No database command was executed.

**Limits.** Not covered: ESLint, Prettier, or TypeScript started directly, and `node` on a server file directly (including the compiled production server). npm older than 10.9 ignores `devEngines`; the guard still covers the listed tools. `npm run db:*` was covered by the direct calls above rather than run. Vitest started with direct `node` from the repository root loads no project configuration, so no guard. The test's list of guarded entry points is fixed: a new entry point is not detected automatically. The `ajv` import restriction was checked with a temporary probe and has no lasting regression test.

## 4. Isolation

| Check | Result |
|---|---|
| Global `node` | v24.8.0, unchanged |
| Persistent user and machine `Path` | Identical hash before and after installation |
| Persistent `npm_config_*` variables, registry, other projects | Not changed |

The user environment already sets `NODE_OPTIONS=--max-old-space-size=4096`; it applies to the isolated runtime too and was not changed. All results were obtained with it.

## 5. Regression in the workspace

Final dependencies and configuration. The development server on port 5173 was stopped **with the owner's permission** (only that process); restart with `npm run dev:client`.

| Check | Status | Result |
|---|---|---|
| `npm ci` | PASS | 498 packages added, 131 s |
| `npm ls --all` | PASS | [Root cause and fix](STAGE_04A_DEPENDENCY_PROPOSAL.md#5-npm-ls-root-cause-and-resolution) |
| `npm audit`, `--omit=dev` | PASS | 0 vulnerabilities |
| `npm audit signatures` | PASS | 502 signatures, 215 attestations |
| `npm run typecheck`, `lint`, `format:check` | PASS | After fixing one lint and one format finding in the new test files |
| `npm run test`, client | PASS | 27 files, 391 tests |
| `npm run test`, server (no database) | PASS | 21 files, 382 tests (45 new) |
| `npm run build` | PASS | `index` 293.77 kB, `react` 218.75 kB, `router` 97.52 kB (gzip 97.34, 68.27, 31.81): same sizes as before |
| `npm run test:ui` | **PASS** | All 472 unique tests, table below |
| `npm run test:db`, `test:e2e`, `db:*` | **BLOCKED** | Await credential rotation |
| `npm run dev` with API and database | NOT_TESTED | Needs the database |
| GitHub Actions, Linux | NOT_TESTED | Nothing pushed |

### Browser batches (installed Microsoft Edge, one worker, sequential)

Earlier results (batches 1 to 5 in a copy, before these changes) were **not reused**: the lockfile and the configurations changed.

| Batch | Specifications | Status | Passed | Seconds | Lowest free memory (MB) |
|---|---|---|--:|--:|--:|
| 1 | `a11y` | PASS | 101 | 389 | 952 |
| 2 | `dialogs`, `overlays`, `forms-table`, `motion`, `fonts-network` | PASS | 58 | 280 | 1089 |
| 3 | `responsive`, `shell` | PASS | 56 | 237 | 1134 |
| 4 | `touch` | PASS | 57 | 169 | 1376 |
| 5 | `keyboard` | PASS | 55 | 176 | 1339 |
| 6 | `popups`, `sorting` | PASS | 39 | 210 | 785 |
| 7 | projects `production`, `smoke` | PASS | 15 | 93 | 1596 |
| 8a–8e | `captures` (pages; states at four sizes) | PASS | 6, 25, 24, 23, 24 | 101–175 | 1295 or more |

483 runs, 472 unique (the warm-up repeats per batch); 0 failed, 0 flaky, 0 skipped. Captures are screenshots, not assertions; they were not visually compared again.

## 6. Evidence and leftovers

`<dev-root>\tools\verify-stage04a-final\` (local, not tracked): command logs, `runtime-scenarios.log`, `browser-summary.txt`, per-batch JSON results and memory samples. After the runs no project Node.js or MongoDB process and no listener on the test ports remained.

Folders `<dev-root>\tools\verify-stage04a` and `verify-stage04a-lock` hold the superseded first run and may be deleted.
