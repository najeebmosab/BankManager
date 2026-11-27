# Stage 01 Report — Project Foundation

Date: 2026-11-27

## 1. Executive summary

A runnable, quality-gated, empty skeleton now exists: npm Workspaces with a React client and an Express API, `GET /health`, OpenAPI with Swagger UI outside production, test runners, and a CI workflow file. Type check, lint, format check, 95 unit, component, and API tests, 5 browser smoke tests, build, and dependency audit pass **locally**. No database was contacted, no business feature was built, and nothing was committed or pushed.

| Item | Status |
|---|---|
| Stage 01 implementation and local verification | **PASS** |
| GitHub Actions execution | NOT_TESTED (nothing pushed) |
| Git checkpoint (commit) | OWNER_ACTION_REQUIRED |
| Installed Node.js behind security releases | OWNER_ACTION_REQUIRED (§18) |
| Legacy credential remediation | OWNER_ACTION_REQUIRED |
| Publication | BLOCKED |

## 2. Context recovery results

Read before any change: `CLAUDE.md`, both progress files, the Stage 00B report, specifications 03–07 and 10–13, ADR index and ADR-001, 003, 012, 013, and the open-items register. Specification 08 and 09 were searched for the terms relevant to this stage, not read in full; 01 and 02 and the other ADRs were not re-read.

Tensions found, none resolved silently:

| Finding | Handling |
|---|---|
| Stage 01 needs a request body limit, but the value (100 KB) is PROPOSED in OI-24, due Stage 02, while `CLAUDE.md` asks to confirm proposals before implementing them | Used the proposed value; owner confirmation requested |
| No error code is specified for an unknown route | Added `ROUTE_NOT_FOUND`, registered as OI-28 (PROPOSED) |
| The development proxy is PROPOSED (OI-25) | Not configured; the client calls no API yet |
| The middleware order in 06 §3 includes rate limiting (OI-09, Stage 04) | Not implemented |

## 3. Repository verification

| Check (before changes) | Result |
|---|---|
| Root | `C:\Dev\BankManager` |
| Branch | `rebuild/v2` |
| Commit | `8c26b86755196befa296dbaf2ec78e815b241025`, as expected |
| Working tree | Clean; only `.local/` ignored |
| Remote | `origin` = `https://github.com/najeebmosab/BankManeger.git`; no fetch, pull, or push |
| Tracked files | 36 |

After the stage: same commit and branch, one local reference only, no tags. The legacy project was not accessed.

## 4. Approved decisions and resolved open items

| Item | Decision |
|---|---|
| OI-14 | APPROVED: `/api/docs` and `/api/openapi.json`, outside the 50 endpoints; served in development and test, not registered in production |
| OI-19 | APPROVED: `GET /health` is liveness only; database readiness deferred to Stage 02 |
| Node.js | `^24.8.0` (24 LTS line); the installed runtime is used unchanged |
| Design record | Added to Stage 03 ([`docs/design/README.md`](../design/README.md), AC-UI-06) |

## 5. Dependency versions and compatibility evidence

Environment: Windows 11 (10.0.26200), Node.js 24.8.0, npm 11.2.0, Git 2.47.0.

**Selection method.** Registry metadata queried on 2026-11-27: newest stable, non-deprecated release of the chosen major, published by 2026-11-13 (14 days), whose `engines.node` accepts 24.8.0. Peer ranges were checked by installation (`npm ls --all` exit 0). A script over `package-lock.json` found no `engines.node` mismatch with 24.8.0 at the initial resolution; the reviewer confirmed it. Node.js release schedule (`nodejs/Release`): 24 "Krypton" entered LTS on 2025-10-28, maintenance on 2026-10-20, end of life 2028-04-30.

| Package | Version | Published | Note |
|---|---|---|---|
| react, react-dom | 19.3.1 | 2026-10-14 | |
| react-router | 8.5.1 | 2026-10-27 | Node ≥22.22.0; React ≥19.2.7 |
| @tanstack/react-query | 5.107.1 | 2026-11-06 | |
| zod | 4.6.7 | 2026-10-12 | Client and server |
| clsx / tailwind-merge | 2.1.1 / 3.7.0 | | shadcn/ui `cn` helper |
| vite | 8.3.8 | 2026-11-11 | Node ^20.19 or ≥22.12 |
| @vitejs/plugin-react | 6.3.0 | 2026-11-09 | Vite 8 |
| tailwindcss, @tailwindcss/vite | 4.3.5 | 2026-11-06 | |
| express | 5.3.0 | 2026-10-09 | |
| helmet / cors | 8.3.0 / 2.8.6 | | |
| swagger-ui-express | 5.0.1 | 2024-05-31 | Latest release |
| typescript | 6.0.3 | 2026-04-16 | 7.0.2 rejected: `typescript-eslint` requires <6.1 |
| eslint / @eslint/js | 10.15.0 / 10.0.1 | | |
| typescript-eslint | 8.73.0 | 2026-11-16 | 11 days old: fixes an audit finding (§15) |
| eslint-plugin-react-hooks / react-refresh | 7.1.1 / 0.5.7 | | |
| eslint-config-prettier / prettier / globals | 10.1.8 / 3.10.1 / 17.14.0 | | |
| vitest | 5.1.0 | 2026-11-02 | Node ^24 |
| jsdom | 29.1.1 | 2026-04-30 | 31 requires Node ≥24.15 on the 24 line |
| @testing-library/react, dom, user-event | 16.3.3, 10.4.2, 14.6.10 | | |
| @testing-library/jest-dom | 6.9.1 | | 6.10.0 is deprecated; majors 7 and 8 not evaluated |
| @playwright/test | 1.65.1 | 2026-11-13 | |
| supertest / tsx / concurrently | 7.3.2 / 4.23.15 / 10.0.7 | | |
| @types/node | 24.19.2 | | Matches the runtime major |
| @types/react, react-dom, express, cors, supertest, swagger-ui-express | 19.3.0, 19.3.0, 5.0.6, 2.8.19, 7.2.1, 4.1.8 | | |
| actions/checkout, actions/setup-node | v7.0.1, v7.1.0 | | Pinned by commit SHA |

Trade-offs:

- **`overrides.vitest = 5.1.0`.** The first install crashed inside npm 11.2.0 (`Cannot read properties of null (reading 'edgesOut')`) while resolving peer dependencies. The override avoids it without `--legacy-peer-deps` or changing global npm. It must be changed together with the workspace versions.
- **TypeScript 6** postpones the native TypeScript 7 compiler.
- **Not installed** until needed: Radix, class-variance-authority, Lucide, Motion, Recharts, React Hook Form, TanStack Table, Mongoose, JWT, bcrypt, rate limiting.
- **No logger or dotenv library:** a small structured logger and Node's `process.loadEnvFile`.

## 6. Created and modified files

**Modified (14 before progress files and this report):** `.env.example`, `CLAUDE.md`, `README.md`, ADR-001, ADR-012, specifications 03, 04, 05, 06, 07, 10, 11, 12, 13. Also `docs/progress/PROJECT_STATUS.md` and `NEXT_TASKS.md`.

**Created:**

| Area | Files |
|---|---|
| Root | `package.json`, `package-lock.json`, `.editorconfig`, `.nvmrc`, `.prettierrc.json`, `.prettierignore`, `eslint.config.js`, `tsconfig.json`, `tsconfig.base.json`, `playwright.config.ts`, `.github/workflows/ci.yml` |
| Client | `package.json`, `.env.example`, `components.json`, `index.html`, `tsconfig.json`, `tsconfig.node.json`, `vite.config.ts`, `src/main.tsx`, `src/vite-env.d.ts`, `src/styles/globals.css`, `src/test/setup.ts`, `src/app/` (7 source, 2 test), `src/lib/` (3 source, 2 test) |
| Server | `package.json`, `tsconfig.json`, `tsconfig.build.json`, `vitest.config.ts`, `src/app.ts`, `src/server.ts`, `src/api-v1.router.ts`, `src/config/`, `src/middlewares/`, `src/shared/`, `src/docs/`, `src/modules/health/`, `src/types/`, `src/tests/` |
| Tests | `tests/e2e/smoke.spec.ts` |
| Documents | `docs/design/README.md`, this report |

Removed files: none. No starter template was used, so there are no starter assets.

## 7. Architecture and project structure

Matches [07](../specifications/07_PROJECT_STRUCTURE.md), with these additions now documented there: `modules/health`, `api-v1.router.ts`, `types/`, `client/src/test`. Only folders with files exist. ESLint blocks static and dynamic imports across client and server, and from server `shared` into modules; both were exercised with sample input.

## 8. Frontend foundation

Entry point with configuration check, providers, router with temporary landing, not-found, and error pages, query client (one query retry except on 4xx; no mutation retry), Zod-validated environment (also enforced at build and dev-server start), API client (envelope validation, stable errors, cancellation, no retry, no authentication), Tailwind CSS, and shadcn/ui preparation (`components.json`, `@/` alias, `cn`). The shadcn CLI was not run: NOT_TESTED. The pages are not the approved design.

## 9. Backend foundation

`createApp` builds the application without listening; `server.ts` validates configuration, listens, and shuts down on signals. Order: request ID, request log, Helmet, CORS, JSON body limit (100 KB), health, documentation (not in production), empty `/api/v1` router, 404, error handler. Responses use the specified envelopes. The OpenAPI document is assembled from the Zod schemas and describes only `/health`.

## 10. Environment configuration

| Variable | File | Rule |
|---|---|---|
| `NODE_ENV` | `.env` | Required, no default |
| `HOST` | `.env` | Default `127.0.0.1` (new variable) |
| `PORT` | `.env` | Default 3000 |
| `LOG_LEVEL` | `.env` | Default `info` |
| `CLIENT_ORIGIN` | `.env` | Exact origin; required in production |
| `VITE_API_BASE_URL` | `client/.env` | Optional; default `/api/v1`; public |

Placeholders and invalid values stop startup, naming the variable without its value. Later-stage variables remain in `.env.example`, commented and marked provisional. Client and server read separate files, so Vite never loads the server file. No real secret exists in any file.

## 11. Design documentation enhancement

`docs/design/README.md` defines purpose, planned directories, expected contents, ownership, approval process, and rules. Updated: 04, 05, 07, 12 (Stage 03 workflow), 13 (AC-UI-06), ADR-012, `CLAUDE.md`. No design was generated and no empty directory was created. The identity is unchanged.

## 12. Agents

| Agent | Role | Access |
|---|---|---|
| Main | Architecture, compatibility, frontend, backend, QA, tooling, documentation, integration | Read and write |
| Reviewer | Independent security, architecture, compatibility, test-quality, and scope review | Read-only by instruction |

Separate frontend, backend, and QA agents were not launched: the code is small and shares root configuration, so one writer avoided lockfile and file conflicts. One independent reviewer was used. Fixes made after the review were verified by tests and mutation checks, **not re-reviewed independently**.

## 13. Commands and test results

Final state of the code:

| Command | Exit | Result |
|---|---|---|
| `npm run typecheck` | 0 | Client, server, end-to-end |
| `npm run lint` | 0 | 0 warnings allowed |
| `npm run format:check` | 0 | Markdown excluded |
| `npm run test` | 0 | Client 4 files, **29** tests; server 6 files, **66** tests |
| `npm run build` | 0 | No warning found in the log |
| `npm run test:e2e` (`PLAYWRIGHT_CHANNEL=msedge`) | 0 | **5** passed |
| `npm audit` | 0 | 0 vulnerabilities |

Clean-copy replay of the CI steps (`ci`, type check, lint, format check, test, build, audit) passed on the code before one later change: a test fixture string and an import extension with its compiler option. The commands above were then rerun in the workspace.

`npm ci` also passed with npm 11.6.0 (bundled with Node 24.8.0) and 11.19.1 (bundled with 24.22.3), run from a temporary cache. A repeated `npm install` left the lockfile unchanged.

Mutation checks: removing the route error element, the query retry policy, the exposed CORS header, or the Vite deny list, and adding a field to the health response, each made tests fail; files were restored byte for byte.

Failures met and fixed during the stage:

| Failure | Resolution |
|---|---|
| Two file-generation shell commands exceeded Windows or quoting limits and wrote nothing | Files written individually |
| npm resolver crash | `overrides` (§5) |
| Lint: `vite.config.ts` outside the TypeScript project | Explicit parser project |
| Format check: 4 files | Formatted |
| Playwright web server timeout: nested npm script dropped `--port` | Workspace command |
| Review fix introduced a Vite config-loader warning | Import extension added |
| One correction script stopped on a text mismatch and wrote nothing | Corrected and rerun |

## 14. Build and runtime verification

| Check | Result |
|---|---|
| `npm run dev` with `.env` copied from the example (temporary file, removed) | PASS: health 200, OpenAPI 200, docs 301 then 200, unknown route 404, client 200. Run before the review fixes; the development servers were exercised again by the final end-to-end run |
| Second server on a busy port | PASS: exit 1 with a clear log |
| Start without `NODE_ENV` | PASS: exit 1 naming the variable |
| Compiled server, production mode (final build) | PASS: health 200; docs, OpenAPI, unknown route 404; HSTS observed before the review fixes and covered by tests |
| `vite preview` of the built client | PASS: HTTP 200 (before review fixes); the built client was not opened in a browser |
| Client rendering, not-found navigation, Swagger UI under its content security policy, no browser console errors | PASS in installed Microsoft Edge |
| Invalid client variable at build | PASS: build fails |
| Processes stopped | PASS: no listener left on the ports used |
| Bundle | JavaScript 421.51 kB (129.43 kB gzip) |

Observed: from PowerShell, readiness polling of `http://localhost:3000` did not succeed within its retries while the server listens on IPv4 only; `curl` worked. The README therefore gives `127.0.0.1` for the API.

## 15. Security and dependency audit results

**Dependency audit.** The first install reported 7 moderate findings, all one chain: `minimatch` 10.2.6 ([GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), denial of service) under `typescript-eslint` 8.72.2, a development-only linter; production dependencies had 0. Fixed by selecting 8.73.0 explicitly. Final: 0. No `audit fix` or forced upgrade. A clean audit does not show the application is secure.

**Supply chain.** All lockfile entries resolve from the npm registry. Install scripts: `esbuild`, optional `fsevents`, and `@scarf/scarf` (telemetry pulled by `swagger-ui-dist`), disabled by `scarfSettings.enabled: false`, which its script reads. npm 11.19.1 warns that install scripts are not yet listed in `allowScripts`.

| Check | Result |
|---|---|
| Vite development server exposed the whole workspace, including `.local/` and server source (found by the main agent: HTTP 200) | **Fixed**: narrow allow list and deny list; end-to-end test expects 403 |
| Security headers: deny-all CSP, no-referrer, nosniff, frame denial; HSTS in production only; no `x-powered-by` | PASS |
| CORS: one configured origin, no wildcard or reflection | PASS |
| Error responses and logs omit messages, stacks, query strings, authorization headers | PASS after fixes (§16) |
| Environment validation | PASS |
| Documentation routes absent in production | PASS, including path variants probed by the reviewer |
| Ignore rules for `.env` files, `.local/`, `dist/`, test output | PASS |
| CI permissions `contents: read`, no persisted credentials, SHA-pinned actions | PASS by inspection |
| T-SEC-18 pattern scan of all 102 trackable files | PASS: 0 hits. One synthetic URL fixture matched an earlier run and was simplified. The legacy-value comparison of Stage 00B was not repeated; the legacy project was not accessed |
| Rate limiting, authentication, client content security policy | NOT_TESTED, not in this stage |

The legacy credential incident remains **OWNER_ACTION_REQUIRED**. Publication stays **BLOCKED**.

## 16. Independent review findings

No Critical or High finding. 2 Medium, 7 Low.

| ID | Finding | Outcome |
|---|---|---|
| M1 | An error after headers were sent reached Express's final handler, which prints the raw message | Reproduced, fixed (response destroyed, redacted log), tested |
| M2 | Several tests would pass with broken behaviour | Fixed; mutation checks in §13 |
| L1 | Client API URL check could be bypassed to another origin | Fixed, tested |
| L2 | Cancellation during body reading reported as server error | Fixed, tested |
| L3 | Swagger mount answered any method and served stock pages | Fixed with a file allow list, tested |
| L4 | Aborted requests not logged | Fixed, tested |
| L5 | Import boundary missed dynamic imports | Fixed, checked |
| L6 | CI runs neither end-to-end tests nor dependency audit | **Open, owner decision**: the authorized CI step list does not include them |
| L7 | Error handler trusted any 4xx `status`; multi-line messages could reach logs | Fixed, tested |

## 17. Acceptance criteria results

| Item | Status | Evidence |
|---|---|---|
| T-DOM-13 minimal health response | PASS | API and end-to-end tests |
| T-SEC-18 no secrets in tracked files | PASS | §15 scan |
| AC-FUN-13 (API-50) | PASS | T-DOM-13 |
| AC-REPO-01 | PASS | No dependency, build, environment, or legacy file would be tracked |
| AC-REPO-04 no push or merge | PASS | None performed |
| AC-DOC-03 resumable status files | PASS | Progress files updated |
| AC-DOC-04 versions, OpenAPI, documents match | PARTIAL | Verified locally; CI NOT_TESTED |
| Build, type check, lint; one smoke test per runner; dependency audit | PASS | §13 |
| Required coverage: render, router, providers, health, unknown routes, error format, invalid environment, no disclosure, import without listener or connection | PASS | Unit, component, and API tests |

The import check observes `listen` and socket `connect`; no database driver is installed.

## 18. Remaining blockers and risks

1. **Node.js 24.8.0 predates security releases** 24.13.0, 24.14.1, 24.17.0, 24.18.1, 24.22.1, and 24.22.3 (latest, 2026-11-10). Individual advisories were not assessed. Recommended: update to the latest 24.x; not done without approval.
2. Legacy credential remediation unresolved.
3. GitHub Actions, Linux, and Node 24.22.x runtime: NOT_TESTED. Workflow syntax was checked only by Prettier; no workflow linter is installed.
4. Playwright's own Chromium build for 1.65.1 is not installed (an older revision exists); smoke tests ran in installed Edge. Installing it needs approval.
5. Signal-based shutdown not verified on Windows.
6. OI-24 body limit and OI-28 await confirmation; OI-27 remains open before Stage 05.
7. The npm override and the TypeScript 6 pin need revisiting when upgrading.

## 19. Deviations from the approved plan

| Deviation | Reason |
|---|---|
| `typescript-eslint` newer than the 14-day selection rule | Audit fix |
| New `HOST` variable; client variables in `client/.env.example` | Safe local default; explicit boundary |
| New code `ROUTE_NOT_FOUND` (OI-28) | Unspecified case |
| Vite file-serving restriction added | Security defect found during verification |
| Separate frontend, backend, QA agents not used | §12 |
| Smoke tests in Edge | No browser download without approval |

No scope was added beyond the authorization, and no business module, database, or final design was built.

## 20. Stage 02 readiness

**Ready, pending owner actions.** Before Stage 02: approve it; select the MongoDB environment (ADR-011) and approve any installation; confirm OI-01, 04, 10, 12, 21, 22, 24, 28; approve the Stage 01 commit. Updating Node.js is recommended first. Credential remediation does not block local work but blocks publication.

Proposed commit message:

```text
chore: add Stage 01 project foundation

npm Workspaces with React/Vite client and Express API, environment
validation, GET /health, OpenAPI and Swagger UI outside production,
ESLint, Prettier, Vitest, Supertest, Playwright, and CI workflow.
Adds the Stage 03 design record process.
```
