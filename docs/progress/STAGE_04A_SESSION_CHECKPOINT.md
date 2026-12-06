# Stage 04A — session checkpoint

Saved at the end of the working day, 2026-11-29. Resume with the [resume plan](STAGE_04A_RESUME_PLAN.md).

> **Historical.** Stage 04A closed on 2026-11-30; current state: [final closure report](../reports/STAGE_04A_FINAL_CLOSURE_REPORT.md). The text below records the state before closure.

## 1. Status

**Stage 04A: PARTIAL, OWNER_ACTION_REQUIRED. Stage 04: not ready, not approved, not started.** No authentication feature exists. Nothing was committed or pushed.

| Item | Value |
|---|---|
| Repository | `<repo>` |
| Branch | `rebuild/v2` |
| HEAD | `ad48e762ad39cc55c7199d0e9878514768d9ec11` (as expected) |
| Staged / stashed / deleted | None / none / none |
| Working tree | Uncommitted changes, listed in [§10](#10-working-tree) |

## 2. Completed Stage 04A tasks

| Task | Status |
|---|---|
| Isolated Node.js 24.22.3 installed and authenticated | PASS |
| Runtime enforcement, tested with correct and outdated runtimes | PASS, with limits |
| `npm ls --all` root cause found and fixed | PASS |
| Approved authentication dependencies installed and verified on Windows | PASS |
| Workspace regression without a database, including all browser tests | PASS |
| Decision register, plan, and reports | Written |
| Credential rotation instructions | Written; **not executed** |
| Database and end-to-end suites | BLOCKED |
| Independent engineering and security review | NOT_TESTED |

## 3. Node.js and npm configuration

| Item | Value |
|---|---|
| Runtime | Node.js 24.22.3, npm 11.19.1, `<dev-root>\tools\node-v24.22.3-win-x64` |
| Activation, every terminal | `. <dev-root>\tools\use-bankmanager-node.ps1` (Git Bash: [runtime report §2](../reports/STAGE_04A_RUNTIME_VERIFICATION.md#2-activation-and-verification)) |
| npm prefix and cache | `<dev-root>\tools\npm-prefix-bankmanager`, `npm-cache-bankmanager` |
| Global installation | 24.8.0, unchanged; refused by this project |
| Inherited user setting | `NODE_OPTIONS=--max-old-space-size=4096`, unchanged |

## 4. Runtime enforcement

| Part | Content |
|---|---|
| `package.json` | `engines` and `devEngines`: Node.js `^24.22.3`, npm `>=11.19.1`, `onFail: error` |
| `runtime-guard.mjs` (+ `.d.mts`) | Reads `engines.node`; imported by the Vite, two Vitest, and two Playwright configurations, `server/scripts/db/cli.ts`, and `with-database.ts` |
| `.nvmrc`, CI | `24.22.3`; matrix `24.22.3` and `24` |
| Test | `server/src/tests/runtime-guard.test.ts` |
| Limits | Not covered: ESLint, Prettier, TypeScript started directly, and `node` on a server file (including the compiled server). npm older than 10.9 ignores `devEngines` |

## 5. `npm ls` problem and solution

- **Problem:** `invalid: ajv@6.15.0` for the optional peer `ajv@^8.12.0` of `@hookform/resolvers`.
- **Root cause:** npm 11.19.1 `npm ci` prunes the optional-peer copy of `ajv` 8 that `npm install` places, so the linter's `ajv` 6 is found. Reproduced minimally; matches open [npm/cli#10086](https://github.com/npm/cli/issues/10086) and [#9249](https://github.com/npm/cli/issues/9249).
- **Solution:** override `"@hookform/resolvers": { "ajv": "^6.14.0 || ^8.12.0" }` in `package.json`; ESLint refuses `@hookform/resolvers/ajv` in the client. Nothing installed for it. Remove both together when upstream is fixed.
- Details: [dependency record §5](../reports/STAGE_04A_DEPENDENCY_PROPOSAL.md#5-npm-ls-root-cause-and-resolution).

## 6. Installed authentication dependencies

Installed in `server`; used only by tests so far.

| Package | Version | Kind |
|---|---|---|
| `bcrypt` | 6.0.0 | Runtime |
| `jose` | 6.2.17 | Runtime |
| `express-rate-limit` | 8.7.4 | Runtime |
| `cookie` | 2.0.2 | Runtime |
| `@types/bcrypt` | 6.0.0 | Development |
| `ip-address` | 10.7.6 | Transitive; must stay at 10.7.4 or later |
| `node-addon-api` | 8.9.2 | Transitive |
| `node-gyp-build` | 4.8.4 | Transitive |

No existing package changed version. `package-lock.json` SHA-256: `242287cdb88ffde9b44123678c1bed78a70dc5a3fefed98cdee25c3829f5b246`.

## 7. Engineering decisions

Full definitions: [decision register](STAGE_04_DECISION_REGISTER.md).

| ID | Decision in short | State |
|---|---|---|
| OI-02 | Activation link 24 hours; reissue through forgot-password | APPROVED in principle |
| OI-03 | No self-targeted role or status change; deactivation clears tokens | APPROVED in principle |
| OI-08 | 10-second grace that issues nothing; MAC-protected refresh token; cases R1 to R8 | APPROVED in principle |
| OI-09 | Rate limits of 11 §11; 5-minute cooldown | APPROVED in principle |
| OI-13 | Local password screening only | APPROVED in principle |
| OI-18 | First administrator by development seed; no default password or backdoor | APPROVED in principle |
| OI-20 | Permission changes apply on the next request | APPROVED in principle |
| OI-23 | HS256, cookie and CSRF parameters, cost at least 12 | APPROVED in principle |
| Q-09 | Audit `changes` per field `{from, to}` or `[REDACTED]`; `null` if none | APPROVED in principle |
| Q-10 | Copy confirmed by the items above | APPROVED in principle |
| S4-1 | Same origin through the Vite proxy | APPROVED in principle |
| S4-2 | Auth secrets generated outside the repository | APPROVED in principle |
| S4-3 | Neutral activation wording | APPROVED in principle |
| S4-4 | Safe intended route, else first permitted page | APPROVED in principle |
| S4-5 | Failed sign-in audited separately without changing the response | APPROVED in principle |
| S4-6 | Non-JSON bodies refused with `MALFORMED_REQUEST` | APPROVED in principle |
| S4-7 | Report three client-bug error codes | APPROVED in principle |
| S4-8 | Network stubs in `tests/ui`; real flows in `test:e2e` | APPROVED in principle |
| **S4-9** | Blocklist: local offline Have I Been Pwned index | **PROPOSED** |
| **S4-10** | Whole-password context words and repetitions | **PROPOSED** |
| **S4-11** | 400 and 401 count as failed sign-ins | **PROPOSED** |
| **S4-12** | Cookie name, attributes, JWT checks | **PROPOSED** |
| **S4-13** | Cost 12 to 15; 4 allowed only when `NODE_ENV=test`, enforced twice | **PROPOSED** |
| **S4-14** | Synthetic administrator record and one audit entry | **PROPOSED** |

The specifications still show the earlier PROPOSED state; the required edits are in the register's [reconciliation table](STAGE_04_DECISION_REGISTER.md#specification-reconciliation) (Stage 04 work package 0). No conflict with an approved business rule was found.

## 8. Password blocklist: alternatives and open approval

**Download approval: not given. Nothing was downloaded.** Only three sample ranges were requested, to estimate size.

| Option | Licence | Cost | Coverage | Assessment |
|---|---|---|---|---|
| A. Full Pwned Passwords offline index | Terms allow any lawful purpose | About 90 GB of responses before compression, about 14 GB stored; estimates; 90 GB was free; duration unmeasured | Broad | Recommended in S4-9; practicality on this laptop is the open concern |
| B. Prevalence-limited subset of the same data | Same | Same transfer, smaller storage | Loses most long passwords | Weak with a 15-character minimum |
| C. Rules only (S4-10) | Own code | None | No breach coverage | PARTIAL; development fallback |
| D. SecLists or NCSC lists | Data licence unverified; NCSC page removed | Small | Very small (329 to 16,008 usable) | Rejected |
| E. Online k-anonymity query | Same as A | None | Broad | Rejected: sends a hash prefix outward |
| F. Other lists or npm packages | None verified | — | — | Not selected |

## 9. Risks, blockers, and pending reviews

| Risk or blocker | State |
|---|---|
| Local database credentials not rotated | OWNER_ACTION_REQUIRED |
| `test:db`, `test:e2e`, `db:*`, running the API with its database | BLOCKED or NOT_TESTED |
| Legacy credential exposure | OWNER_ACTION_REQUIRED; blocks any publication |
| S4-9 to S4-14; blocklist download | OWNER_ACTION_REQUIRED |
| Independent code and security review of Stage 04A | NOT_TESTED |
| Linux and GitHub Actions | NOT_TESTED |
| Runtime enforcement limits (§4); outdated global Node.js installed | Recorded |
| `bcrypt` without provenance attestation; `jose` one maintainer; three install scripts run | Recorded |
| `ip-address` held only by the lockfile; `jose` 6.2.18 and `express-rate-limit` 8.7.5 excluded by age | Re-check before Stage 04 |
| Override widens an unused adapter's peer range; server production install may include `ajv` 6 (untested) | Recorded |
| Rate limits will be in memory on one instance | Planned limit |
| One unexplained server test failure in Stage 03B | Not reproduced in this stage's runs |

### Database credential rotation prerequisites

The owner runs it in their own PowerShell window: [instructions, steps 1 to 8](../reports/STAGE_04A_READINESS_REPORT.md#3-database-credential-rotation-owner-executes). Before step 4: project runtime active; application, tests, and database commands closed; no `mongod` process or listener on 27117 or 27118; no overriding `MONGODB_*`, `TEST_MONGODB_*`, `BANKMANAGER_*`, or `NODE_ENV` variables; no password line in a root `.env`; access-restricted backup made.

## 10. Working tree

At the checkpoint. **Deleted files: none.**

| Modified | Added (untracked) |
|---|---|
| `.github/workflows/ci.yml` | `docs/progress/STAGE_04_DECISION_REGISTER.md` |
| `.nvmrc` | `docs/progress/STAGE_04A_SESSION_CHECKPOINT.md` |
| `CLAUDE.md` | `docs/progress/STAGE_04A_RESUME_PLAN.md` |
| `README.md` | `docs/reports/STAGE_04A_DEPENDENCY_PROPOSAL.md` |
| `client/vite.config.ts` | `docs/reports/STAGE_04A_READINESS_REPORT.md` |
| `docs/progress/NEXT_TASKS.md` | `docs/reports/STAGE_04A_RUNTIME_VERIFICATION.md` |
| `docs/progress/PROJECT_STATUS.md` | `runtime-guard.d.mts` |
| `docs/progress/STAGE_04_PLAN.md` | `runtime-guard.mjs` |
| `docs/specifications/07_PROJECT_STRUCTURE.md` | `server/src/tests/auth-dependencies.test.ts` |
| `eslint.config.js` | `server/src/tests/runtime-guard.test.ts` |
| `package-lock.json` | |
| `package.json` | |
| `playwright.config.ts` | |
| `playwright.ui.config.ts` | |
| `server/package.json` | |
| `server/scripts/db/cli.ts` | |
| `server/scripts/db/with-database.ts` | |
| `server/vitest.config.ts` | |
| `server/vitest.db.config.ts` | |

SHA-256 of every changed and added file: `<dev-root>\tools\verify-stage04a-final\checkpoint-hashes.txt`.

## 11. Verified test results

Latest run on 2026-11-29, Node.js 24.22.3, on the code and lockfile above (only documentation changed afterwards). Not repeated at the checkpoint.

| Check | Status | Result |
|---|---|---|
| Frontend tests | PASS | 391 (27 files) |
| Backend tests without a database | PASS | 382 (21 files) |
| Browser tests | PASS | 472 unique (483 runs, 0 failed) |
| **Total** | PASS | **1,245** |
| TypeScript, ESLint, formatting, build | PASS | |
| `npm ci`, `npm ls --all` | PASS | |
| `npm audit` | PASS | 0 known vulnerabilities |
| `npm audit signatures` | PASS | 502 signatures, 215 attestations |
| Database and end-to-end tests | BLOCKED | Await rotation (last database run: 704 passed on 2026-11-28, Node.js 24.8.0) |
| Independent review | NOT_TESTED | |

## 12. Reports and evidence

| Content | Path |
|---|---|
| Readiness and rotation instructions | [STAGE_04A_READINESS_REPORT.md](../reports/STAGE_04A_READINESS_REPORT.md) |
| Runtime and test evidence | [STAGE_04A_RUNTIME_VERIFICATION.md](../reports/STAGE_04A_RUNTIME_VERIFICATION.md) |
| Dependencies and `npm ls` | [STAGE_04A_DEPENDENCY_PROPOSAL.md](../reports/STAGE_04A_DEPENDENCY_PROPOSAL.md) |
| Decisions; plan | [register](STAGE_04_DECISION_REGISTER.md); [plan](STAGE_04_PLAN.md) |
| Final logs, browser results, memory samples, file hashes | `<dev-root>\tools\verify-stage04a-final\` |
| Reproduction and probe scripts copied from the temporary session folder | `<dev-root>\tools\verify-stage04a-final\scratch-evidence\` |
| Superseded first run | `<dev-root>\tools\verify-stage04a\`, `verify-stage04a-lock\` |
| Runtime download and signatures | `<dev-root>\tools\downloads\node-v24.22.3\` |

Nothing was deleted at the checkpoint. These folders are local and not tracked.
