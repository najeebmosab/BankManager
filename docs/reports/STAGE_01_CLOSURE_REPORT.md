# Stage 01 Closure Report — Foundation Stabilization and Stage 02 Readiness

Date: 2026-11-27. The [Stage 01 report](STAGE_01_REPORT.md) is unchanged and remains the historical record.

## 1. Executive summary

Stage 01 is stabilized and verified locally. The independent re-review found one new Medium defect: the Vite development server still served server source through the npm workspace link. It was reproduced, fixed, and re-verified. The Node.js assessment showed that a High advisory in the runtime's Brotli decoder was reachable through the API's body parser; compressed request bodies are now refused. The approved body limit and `ROUTE_NOT_FOUND` are recorded and tested, and CI now includes the dependency audit and browser smoke tests. Nothing was committed, pushed, or installed on the machine. Stage 02 has not started.

| Item | Status |
|---|---|
| Closure implementation and local verification | **PASS** |
| Critical or High defect introduced by Stage 01 and left open | none found |
| GitHub Actions, Linux, Node.js 24.22.3, Playwright-managed Chromium | NOT_TESTED |
| Node.js 24.8.0 security update | OWNER_ACTION_REQUIRED |
| Local commit | OWNER_ACTION_REQUIRED |
| Legacy credential remediation | OWNER_ACTION_REQUIRED |
| Publication | BLOCKED |
| MongoDB environment | DEFERRED |
| Stage 02 | Not approved, not started |

## 2. Context recovery results

Read: `CLAUDE.md`, `README.md`, both progress files, the 00A, 00B, and 01 reports, the design record, specifications 03, 06–13, the ADR index and ADR-001, 004, 006, 007, 011, 012, 013, and the complete open-items register. Specification 02 §7 was read for the incident checklist. Specifications 01, 04, and 05 and the other ADRs were not read in full by the main agent (a reviewer checked them where relevant to the design record and open items).

## 3. Repository preflight — PASS

| Check | Result |
|---|---|
| Root | `C:\Dev\BankManager` |
| Branch | `rebuild/v2` |
| Commit | `8c26b86755196befa296dbaf2ec78e815b241025`, as expected |
| Staged | nothing |
| Unstaged and untracked | 16 modified tracked files and 66 untracked files, matching the Stage 01 report (102 trackable files) |
| Ignored | `.local/`, `node_modules/`, `client/node_modules/`, `server/node_modules/`, both `dist/`, `test-results/` |
| Remote | `origin` = `https://github.com/najeebmosab/BankManeger.git`; not contacted |
| Unexpected owner changes | none |

No fetch, pull, push, merge, tag, or legacy access. SHA-256 hashes of all 102 files were recorded before changes.

### Baseline (before any change) — PASS

Windows 11 (10.0.26200), Node.js 24.8.0, npm 11.2.0.

| Command | Exit | Duration | Result |
|---|:-:|--:|---|
| `npm run typecheck` | 0 | 11.6 s | |
| `npm run lint` | 0 | 16.5 s | |
| `npm run format:check` | 0 | 2.2 s | |
| `npm run test` | 0 | 15.0 s | client 29, server 66 |
| `npm run build` | 0 | 6.1 s | |
| `npm audit` | 0 | 3.2 s | 0 vulnerabilities |
| `npm ls --all` | 0 | 2.8 s | |
| `npm run test:e2e` (`msedge`) | 0 | 21.0 s | 5 passed |

100 tests passed, as previously recorded. The only notable output was Vite's expected "outside of allow list" messages from the file-denial test.

## 4. Agents

| Agent | Role | Access |
|---|---|---|
| Main | Decisions, all repository writes, verification, integration | read and write |
| Security reviewer | Re-review, local probes, two verification passes | read-only; local servers on ports 4300–4399 |
| Architecture, dependency, and QA reviewer | Boundaries, lockfile, tests, Playwright, CI | read-only |
| Documentation and database readiness reviewer | Open items, specification gaps, design record, links | read-only |
| Web reader | Official MongoDB and Docker pages | web only |

Reviewer conclusions used here were checked against files or command output, or are attributed. One deviation: the architecture reviewer's `npm ls` redirected a temporary file into the repository and removed it at once; no file remained.

## 5. Node.js security assessment

Status: **OWNER_ACTION_REQUIRED.** The runtime was not changed, so the issue is **not resolved**.

| Fact | Evidence |
|---|---|
| Installed | Node.js 24.8.0 (`C:\Program Files\nodejs`, 104 MB); global npm 11.2.0 in `%APPDATA%\npm`, which also holds the Angular CLI |
| Latest 24.x LTS | 24.22.3 (security release announced 2026-11-11; dist index date 11-10; npm 11.19.1) — [release index](https://nodejs.org/dist/index.json), [changelog](https://github.com/nodejs/node/blob/v24.22.3/doc/changelogs/CHANGELOG_V24.md) |
| Security releases missed | 24.13.0, 24.14.1, 24.17.0, 24.18.1, 24.22.1, 24.22.3 |
| [Node.js security database](https://github.com/nodejs/security-wg/blob/main/vuln/core/index.json) | 44 entries match 24.8.0 (14 high, 20 medium, 10 low); 0 match 24.22.3 |
| Not yet in that database | the 16 CVEs listed for 24.22.3 (7 high, 6 medium, 3 low), mostly HTTP/2 and TLS |
| Support | 24 "Krypton": maintenance LTS since 2026-10-20, end of life 2028-04-30 |
| Dependencies | The lockfile has no `engines` mismatch with 24.8.0 or 24.22.3 (reviewer script); `.nvmrc` is `24`; `engines.node` is `^24.8.0` |

Relevance to this project, assessed from advisory text and a code search; not exploited or tested:

| Advisory | Relevance now |
|---|---|
| CVE-2026-111497 (high): Brotli decoder memory corruption | Was reachable: `express.json` decompressed `Content-Encoding: br` on every route. **Mitigated for API request bodies** (§12). Other tools that decompress Brotli with this runtime remain affected |
| CVE-2026-21717 (medium): hash flooding through `JSON.parse` | Applies to the API; exposure limited by the loopback binding |
| CVE-2026-21710 (high): `__proto__` header with `headersDistinct` | No use of `headersDistinct` found in the server code or its main middleware packages |
| CVE-2026-21713 (medium): HMAC comparison timing | Review before Stage 04 token work |
| CVE-2025-59466 (medium): uncatchable stack overflow with `async_hooks` | Relevant if async context tracking is added |
| HTTP/2 and TLS advisories | The application serves neither; TLS client advisories matter for outbound TLS, such as a hosted database |
| Permission model, SQLite | Not used |

Local verification on 24.8.0 remains valid as functional evidence. It says nothing about 24.22.3.

## 6. Project-isolated runtime recommendation

Status: **OWNER_ACTION_REQUIRED.** Nothing was downloaded or installed.

**Recommended: the official 24.22.3 Windows ZIP, activated only in BankManager terminals.**

| Item | Value |
|---|---|
| Download | `https://nodejs.org/dist/v24.22.3/node-v24.22.3-win-x64.zip`, 37,762,649 bytes (about 36 MiB) |
| SHA-256 | `e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f` (from the release `SHASUMS256.txt`) |
| Disk | about 150 MB for archive and extraction (estimate; the installed 24.8.0 folder is 104 MB). 91 GB free |
| Location | `C:\Dev\tools\node-v24.22.3-win-x64`, outside the repository |

Activation, current PowerShell session only:

```powershell
$env:Path = 'C:\Dev\tools\node-v24.22.3-win-x64;' + $env:Path
$env:npm_config_prefix = 'C:\Dev\tools\npm-prefix-bankmanager'
```

The prefix line matters: the bundled `npm.cmd` hands over to any npm found in the user's global prefix, which here is npm 11.2.0 beside the Angular CLI. A separate prefix keeps the bundled npm 11.19.1 in use and keeps any global install away from other projects.

Verification: compare the checksum with `Get-FileHash`; `node -v` shows 24.22.3 and `npm -v` shows 11.19.1; `where.exe node` lists the new folder first; run `npm ci` and the full §14 list; open a new terminal and confirm 24.8.0 and npm 11.2.0 are unchanged.

Impact: no change to the global Node.js, npm, system or user PATH, environment variables, or Angular projects. The npm download cache stays shared (set `npm_config_cache` too for full separation). Every BankManager terminal, including IDE terminals, must be activated. Rollback: delete the two folders.

Alternatives: a version manager (installs system tooling that affects how other projects resolve Node.js) or updating the global installation (affects the Angular projects). Neither is recommended.

## 7. OI-24 — request body limit — PASS

| Requirement | Evidence |
|---|---|
| Limit 100 KB, defined as 102,400 bytes | `server/src/app.ts` |
| Requests within the limit accepted | exactly 102,400 bytes parsed on four routes (T-API-01) and on the compiled production server |
| Oversized requests get 413 | 102,401 bytes on the same routes |
| Approved envelope, request ID | exact `error` object asserted |
| No stack or request content disclosed | strict schema; body markers absent from response and log |
| Consistently applied | one global parser before all routes |
| Tests detect a wrong limit | raising it to `101kb` failed 5 tests |

Only `application/json` is parsed; other content types are not read (no route consumes a body). No upload was added. **All other parts of OI-24 remain PROPOSED** ([readiness §3.7](STAGE_02_READINESS.md#37-oi-24--contract-details)). Updated: 03, 06 (dependency wording only), 10, 11, 12, 13 (T-API-01, AC-API-01).

## 8. OI-28 — unknown routes — PASS

`ROUTE_NOT_FOUND` is **APPROVED**: 404, standard envelope, server request ID equal to the header, fixed message, no path or internal detail. It is distinct from entity codes of `:id` routes. Verified for unknown paths, unmatched methods, the empty `/api/v1` mount, and documentation paths in production (T-API-02); changing the code failed 15 tests. Updated: 03, 10 §1.3 (error-code catalog), 13.

Limitation: a malformed absolute-form target such as `GET http://[/x` receives Express's default HTML 404 without envelope, request ID, or log entry (reviewer finding N-4).

## 9. CI workflow improvements

| Requirement | Implementation |
|---|---|
| `npm ci`, type check, lint, format, tests, build | quality job on Node.js 24.8.0 and latest 24.x |
| Latest release actually used | `check-latest: true`; versions printed (finding A-1) |
| Dependency audit | separate job, `npm audit --audit-level=info`, no install |
| Browser smoke tests | separate job: `npm ci`, `npx --no-install playwright install --with-deps chromium`, `npm run test:e2e` |
| Permissions and credentials | `contents: read`; `persist-credentials: false`; no secrets; no database |
| Pinning | `checkout` v7.0.1 and `setup-node` v7.1.0 SHAs match their tags (`git ls-remote`); added `upload-artifact` v7.0.2, `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| Timeouts | jobs 15, 5, 15 minutes; Playwright global 5 minutes; server readiness 60 seconds |
| Failure reporting | GitHub annotations; HTML report and traces uploaded only on failure, kept 7 days; Git commit metadata disabled in the report |
| Audit policy | [README](../../README.md#continuous-integration): any finding fails; no suppression without a recorded owner acceptance |

Reproducibility limit: `--with-deps` installs unpinned system packages. A failing trace may contain repository file content.

Local validation: every project command of the workflow was replayed in a clean temporary copy of the 102 files then trackable (`npm ci` exit 0, lockfile unchanged), with Edge instead of Chromium. No workflow linter is installed; syntax was checked by Prettier and review only. **GitHub Actions execution: NOT_TESTED.**

## 10. Playwright verification

| Area | Result |
|---|---|
| Browser selection | `PLAYWRIGHT_CHANNEL` selects an installed browser; unset selects managed Chromium (CI) |
| Server startup | now `node --import tsx src/server.ts`, no watcher; server output piped |
| Isolation | own ports 5174 and 3100, no reuse of running servers, explicit server environment. A local `client/.env` would still apply to the client |
| Cleanup | no listener left on any used port after runs |
| Rendering, health, unknown route, Swagger UI | PASS in installed Edge |
| Vite file access | extended: positive control (200), workspace-link paths and root-relative probe (403); failed before the fix, passes after |
| CI mode (`CI=1`) locally | 5 passed; report contained no author or commit data |
| Playwright-managed Chromium | NOT_TESTED |

Optional local installation: `npx --no-install playwright install chromium`. Download about **349 MB** (Chromium 217 MB, headless shell 130 MB, ffmpeg and helper under 2 MB; HTTP headers). Disk after extraction roughly 700 MB (estimate from the older revision present). Not downloaded.

## 11. Independent security findings

No Critical or High finding in the code review.

| ID | Severity | Finding | Outcome |
|---|---|---|---|
| S-1 | **Medium** | `/@fs/…/node_modules/@bankmanager/server/…` served server source, bypassing the Stage 01 fix | **Fixed**, re-verified (8,150 probe requests, 0 leaking responses) |
| S-2 | Low | Import boundaries missed template-literal imports and `import()` types | Fixed for those forms; `import.meta.glob` and run-time-built paths remain |
| S-3 | Info | Contrived errors could put message lines in logs or break the handler | Fixed for realistic cases; residual needs a changed message containing a frame-shaped line |
| S-4 | Info | Absolute-form request target logged embedded credentials | Fixed |
| N-1 | Low | CI report would carry commit author data and diffs | Fixed |
| N-3 | Info | Workflow cited a missing README section | Fixed |
| A-1 | Medium | "Latest 24.x" not guaranteed in CI | Fixed |
| A-2 (L6) | Medium | No audit or browser tests in CI | Fixed (authorized) |
| A-3, A-4, A-5 | Medium, Low, Low | Server errors hidden; watcher in tests; thin reporting | Fixed |
| A-6 to A-9, A-11 | Medium, Low | Loose or missing assertions | Fixed (A-11: health schema asserted; other parts deferred) |

Accepted or awaiting a decision, unchanged:

| ID | Severity | Item |
|---|---|---|
| A-10 | Low | CI builds but does not start the built server (verified manually) |
| A-12 | Info | Linux lockfile entries without `libc` may cause an extra download |
| S-5 | Info | Non-JSON content types are neither parsed nor refused; decide before the first write route |
| S-6, N-4 | Info | Some parser-level errors have no error envelope |
| S-7 | Info | Production accepts an `http` client origin and `HOST=0.0.0.0` |
| S-8 | Info | Client accepts some unusual operator-supplied URL spellings |
| S-9 | Info | Vite development CORS allows any localhost origin |
| S-10 | Info | `.npmrc` and `.envrc` are not ignored |
| N-2 | Info | Failure traces may contain repository content |

Earlier findings: M1, L1–L4, and L7 resolved with live evidence from the reviewer (L7 with the contrived S-3 residual, now narrowed). L5 completed by S-2. L6 implemented, remote execution NOT_TESTED. M2 (weak tests): the reviewer read the tests; the main agent's mutation checks cover the closure changes.

Also checked by the reviewer: environment validation, CORS, headers, request IDs, error disclosure, lockfile integrity (393 installed entries match), production documentation routes, startup separation, ignore rules, and traversal, encoding, case, and 8.3-name variants against the development server.

## 12. Implemented fixes

| Change | Files |
|---|---|
| Deny the workspace links in Vite | `client/vite.config.ts`, `tests/e2e/smoke.spec.ts` |
| Refuse compressed request bodies (`inflate: false`) | `server/src/app.ts`, tests |
| Log only the pathname | `server/src/middlewares/request-logger.ts` |
| Strict stack-frame filter and stack type check | `server/src/middlewares/error-handler.ts` |
| Wider import boundary selectors | `eslint.config.js` |
| Stronger tests (T-API-01, T-API-02, logging, signal, schema) | server and client tests |
| Playwright and CI | `playwright.config.ts`, `.github/workflows/ci.yml` |

**Decision for the owner:** refusing compressed bodies changes behaviour that no requirement defined. Any request with `Content-Encoding` other than `identity` now gets 400 `MALFORMED_REQUEST`. The client sends none. To reverse it, remove the option and its tests; do so only on an updated runtime. Any later body parser needs the same option.

Mutation checks (file restored byte for byte, confirmed by hash):

| Mutation | Failed tests |
|---|--:|
| Limit raised to `101kb` | 5 |
| Cancellation signal not forwarded | 1 |
| Logging the full URL | 1 |
| Loose stack-line filter (after the test was strengthened; the first version did not detect it) | 1 |
| Stack type check removed | 1 |
| Unknown-route code changed | 15 |

The Vite fix was checked the other way round: the new assertion failed (200) before the deny rule and passed after it. These mutations ran before the compression change.

## 13. Final independent verification — PASS

The security reviewer ran two further passes on the changed code.

- S-1 to S-4 resolved for every realistic case; application files still load.
- `inflate: false`: 285 requests per mode, development and production, with the runtime's decompression functions instrumented and a positive control: no decompression call; all compressed JSON requests got the safe envelope.
- CI review: read-only permission, pinned actions, no secrets; nothing expected to fail on Ubuntu (by reading).
- N-1 and N-3 confirmed by reading.

Not independently verified: execution of tests by the reviewer, GitHub Actions, Linux, the CVE identifier itself, native decompression outside public `zlib` functions, and the final documentation edits.

## 14. Regression test results

Status: **PASS**. Final code, in the workspace:

| Check | Exit | Duration | Result |
|---|:-:|--:|---|
| `npm ls --all` | 0 | 2.9 s | dependency tree consistent |
| `npm run typecheck` | 0 | 10.0 s | |
| `npm run lint` | 0 | 14.1 s | 0 warnings |
| `npm run format:check` | 0 | 2.2 s | Markdown excluded |
| `npm run test` | 0 | 11.5 s | client **30**, server **79** |
| `npm run test:e2e` (`msedge`) | 0 | 13.1 s | **5** |
| `npm run test:e2e` (`CI=1`) | 0 | 13.7 s | 5 |

Before and after:

| Suite | Baseline | Final |
|---|--:|--:|
| Client | 29 | 30 |
| Server | 66 | 79 |
| Browser | 5 | 5 |
| **Total** | **100** | **114** |

No test was removed to make a check pass. Two body-size tests were replaced by stricter T-API-01 tests.

Clean-copy replay on the final code: `npm ci` (26 s), type check, lint, format check, tests (30 + 79), build, audit, and browser tests (5) all exit 0; lockfile unchanged.

| Other check | Result |
|---|---|
| `npm run dev`: health, OpenAPI, Swagger UI, client, unknown route; busy port exits 1 | PASS |
| Compiled server, production mode: missing origin exits 1; HSTS; documentation routes 404; limits; compressed and malformed bodies; foreign origin; no body in logs | PASS |
| Ignore rules: environment files, `.local/`, dependencies, builds, test output, logs, keys ignored; examples and lockfile trackable | PASS |
| Secret scan | PASS (§22) |
| Processes stopped; no listener on used ports | PASS |

No root `.env` was created; runtime checks passed variables to the processes.

## 15. Build results — PASS

Client: 246 modules; JavaScript 421.51 kB (129.43 kB gzip), CSS 5.62 kB; no warning found in the log. Server: TypeScript build succeeded and started in production mode.

## 16. Dependency audit — PASS

`npm audit --audit-level=info`: 0 vulnerabilities, baseline and final. No dependency was added, removed, or upgraded; `package-lock.json` is unchanged by the closure. The audit does not cover the Node.js runtime (§5) and does not show the application is secure.

## 17. Created and modified files

**Created in the closure:** `docs/reports/STAGE_01_CLOSURE_REPORT.md`, `docs/reports/STAGE_02_READINESS.md`.

**Modified in the closure (relative to the Stage 01 working tree):**

| Area | Files |
|---|---|
| CI and tooling | `.github/workflows/ci.yml`, `eslint.config.js`, `playwright.config.ts` |
| Client | `vite.config.ts`, `src/lib/api-client.test.ts` |
| Server | `src/app.ts`, `src/middlewares/error-handler.ts`, `src/middlewares/request-logger.ts`, `src/docs/docs.test.ts`, `src/tests/errors.test.ts` |
| Browser tests | `tests/e2e/smoke.spec.ts` |
| Documents | `README.md`, ADR-011, `PROJECT_STATUS.md`, `NEXT_TASKS.md`, specifications 03, 06, 10, 11, 12, 13 |

Removed: none. `CLAUDE.md`, the design record, and earlier reports are unchanged (hash check).

## 18. Documentation consistency

The register, 10, 11, 12, 13, README, ADR-011, and progress files agree with the implementation. Internal links and anchors were checked by script (§22). The documentation reviewer found no broken link before the closure edits. Contradictions found in Stage 02 material (retry limits, role assignment, missing index, and others) are **not** silently changed; they are listed in the [readiness document](STAGE_02_READINESS.md) for decision.

## 19. UI/UX workflow preservation — PASS

| Item | Location |
|---|---|
| `references/`, `wireframes/`, `high-fidelity/`, `component-catalog/`, `responsive-layouts/` | design record; 07 §1. Not created on disk, by design |
| Premium Hybrid, Midnight Indigo | design record; ADR-012; 04 |
| Visual approval gate | design record "Approval process"; 12 Stage 03 |
| AC-UI-06 | 13 §6 |
| `CLAUDE.md` reference | "Where the rules live" |
| Default shadcn/ui is not the final design | design record; 12; `CLAUDE.md` |

Minor ordering difference for Stage 03: 12 lists the component catalog and responsive layouts before owner approval, while the design record completes them after approving representative designs. No design or final component was produced.

## 20. Remaining risks

1. Exposed legacy credentials (live until remediated).
2. Node.js 24.8.0 advisories; only the Brotli request path is mitigated.
3. GitHub Actions, Linux, managed Chromium, and 24.22.3 never executed. A first CI run may need adjustment.
4. Informational and low items in §11.
5. Signal-based shutdown not verified on Windows.
6. OI-27 account takeover path; OI-04 assignment wording gap.
7. The npm `overrides` entry and TypeScript 6 pin need care when upgrading.
8. Database and concurrency designs are unproven.

## 21. Owner actions required

**Legacy credential checklist** (no values; the local note and [audit §7](../specifications/02_LEGACY_PROJECT_AUDIT.md#7-security-findings-sanitized) give details):

- [ ] Revoke or rotate the legacy database user credential.
- [ ] Review database access logs and the network allowlist.
- [ ] Replace the token-signing secret.
- [ ] Change the same values and the legacy test password wherever reused.
- [ ] Consider making the public repository private.
- [ ] Plan history remediation separately; the new history does not remove the exposure.
- [ ] Confirm completion before any publication.

Nothing was accessed, tested, rotated, or rewritten for this incident.

**Other actions:** approve the commit; decide the Node.js runtime; confirm or reverse the compression refusal; optionally approve the Chromium download; decide the Stage 02 items and MongoDB environment; approve Stage 02.

## 22. Final Git status

Branch `rebuild/v2`, commit `8c26b86755196befa296dbaf2ec78e815b241025`, nothing staged, nothing committed. Relative to that commit:

| Kind | Count |
|---|--:|
| Modified tracked files | 17 (the 16 from Stage 01 and ADR-011) |
| New untracked files | 68 (66 from Stage 01 and two closure documents) |
| Trackable files in total | 104 |

Final scan of all 104 trackable files for private keys, credentialed connection strings, token formats, assigned secrets, personal email addresses, and user-profile paths: no real secret. Expected matches only: synthetic test strings (`example.invalid` and similar) and the repository URL, which contains the account name. The comparison with legacy secret values from Stage 00B was not repeated; the legacy project was not accessed. No `node_modules`, build output, test output, or legacy file would be tracked. Commit metadata will carry the configured Git identity.

## 23. Proposed local commit

Contents: the whole change set (all 17 modified and 68 new files) as one checkpoint on `rebuild/v2`. The Stage 01 and closure changes share files, so splitting them is not practical. Excluded automatically: ignored files.

```text
chore: complete and stabilize BankManager v2 foundation

npm Workspaces with a React/Vite client and Express API, environment
validation, GET /health, OpenAPI and Swagger UI outside production,
ESLint, Prettier, Vitest, Supertest, Playwright, and CI with dependency
audit and browser smoke tests.

Closure: approve the 100 KB JSON body limit and ROUTE_NOT_FOUND, refuse
compressed request bodies, close a Vite file-serving bypass through the
workspace link, harden logging and tests, and document Stage 02
readiness.
```

The commit will be created only after explicit approval, with the attribution lines of the session. No push, merge, or tag.

## 24. Stage 02 readiness assessment

**Not ready to implement; ready for decisions.** Required: commit approval, open-item decisions, specification gaps, MongoDB selection (recommended: local Community Server 8.0 single-node replica set from the ZIP archive), installation approval, and Stage 02 approval. See [STAGE_02_READINESS.md](STAGE_02_READINESS.md).

## 25. Deviations from the approved plan

| Deviation | Reason |
|---|---|
| Compressed request bodies refused without prior approval | Closed a reachable High runtime advisory; reversible; needs confirmation |
| Fixed low and informational findings S-2, S-3, S-4, N-1 | Small, within Stage 01 scope |
| New test and criterion IDs T-API-01, T-API-02, AC-API-01, AC-API-02 | The task required acceptance criteria |
| Added the `upload-artifact` action | Required failure reporting |
| Browser test server no longer uses the file watcher | Finding A-4 |
| Three reviewers instead of four roles, plus a web reader | Documentation and database readiness were combined; architecture and QA were combined |
| Network use | Anonymous reads from Node.js, MongoDB, Docker, npm, and GitHub (including `git ls-remote` on public action repositories, not this project's remote); download sizes from headers only |
| `npm ci` run in temporary copies | CI replay; the workspace installation was not changed |
| A reviewer briefly wrote a temporary file in the repository | Removed at once (§4) |
| `CLAUDE.md` not changed | No change was necessary |

No scope outside the authorization was added: no database, model, authentication, banking feature, or design; no global installation or configuration change; no download of browsers or runtimes.
