# BankManager

An internal bank management system for **bank employees**, being rebuilt from a legacy MERN project as a portfolio software engineering project.

> **Educational disclaimer.** BankManager uses simulated money and synthetic data only. It is not a certified, regulated, or production-ready banking platform and must not be used to handle real funds or real personal data.

## Current status

**Development complete (2026-12-06): Stages 00 to 11 are closed locally. Not production ready, not published.** Stages 08 to 11 were closed with owner acceptance exceptions (manual checks waived and recorded as such). The application covers sign-in and recovery, dashboard, customers, bank accounts, deposits, withdrawals and internal transfers with server-side recovery, employees and dynamic roles, four reports, settings, an audit log viewer, and the employee's own profile. All 55 API operations are implemented. See the [delivery report](docs/reports/FINAL_DELIVERY_REPORT.md) and the [project status](docs/progress/PROJECT_STATUS.md).

| Stage | Name | Status |
|---|---|---|
| 00A–00B | Discovery and repository preparation | Complete |
| 01–03B | Foundation, database, design, design system and shell | Closed |
| 04A–04 | Security readiness; authentication and authorization | Closed |
| 05–07 | Employees and roles; customers; bank accounts | Closed |
| 08 | Financial operations | Closed with owner acceptance exceptions ([closure](docs/reports/STAGE_08_FINAL_CLOSURE_REPORT.md)) |
| 09 | Dashboard and reports | Closed with owner acceptance exceptions ([closure](docs/reports/STAGE_09_FINAL_CLOSURE_REPORT.md)) |
| 10 | Settings and audit logs | Closed with owner acceptance exceptions ([closure](docs/reports/STAGE_10_FINAL_CLOSURE_REPORT.md)) |
| 11 | Final integration and review | Closed with owner acceptance exceptions ([closure](docs/reports/STAGE_11_FINAL_CLOSURE_REPORT.md)) |

**Publication and deployment are not authorized.** Blockers: legacy credential remediation (owner action), the compromised-password source (S4-9, deferred), no production mail, no shared rate-limit store, no load measurement (AC-PERF-01 to 03), GitHub Actions never run. Details: [delivery report §7](docs/reports/FINAL_DELIVERY_REPORT.md#7-publication-and-deployment-blockers).

## Requirements

- Node.js **24.22.3 or a later 24.x release** with npm 11.19.1 or later; older releases are refused ([project runtime](#project-runtime))
- MongoDB Community 8.0.38 extracted locally, without a service or system change ([local database setup](docs/database/09_LOCAL_DATABASE_SETUP.md))

## Project runtime

| Check | Where | Covers |
|---|---|---|
| `devEngines` in `package.json` | npm itself | `npm install`, `npm ci`, every `npm run` script, `npx` |
| [`runtime-guard.mjs`](runtime-guard.mjs) | Imported by the Vite, Vitest, and Playwright configurations and the database tooling | The same tools started without npm, for example from an editor |

Not covered: ESLint, Prettier, TypeScript, or `node` started directly. The required version is `engines.node`; `.nvmrc` and the CI matrix must match it (tested).

Any Node.js installation that satisfies the version works; no global change is needed. To keep another Node.js for other projects, extract the [official Windows archive](https://nodejs.org/en/download) to a folder of its own, verify its checksum, and add it to `Path` **for the current terminal only**:

```powershell
$env:Path = "C:\path\to\node-v24.22.3-win-x64;$env:Path"
# An empty folder of your choice. Without it, the bundled npm can hand over to an older global npm.
$env:npm_config_prefix = "C:\path\to\npm-prefix-bankmanager"
node -v; npm -v     # v24.22.3 or later 24.x; 11.19.1 or later
```

A version manager reading `.nvmrc` works as well. On the owner's computer the activation script is `. C:\Dev\tools\use-bankmanager-node.ps1` ([details](docs/reports/STAGE_04A_RUNTIME_VERIFICATION.md#2-activation-and-verification)). The errors `EBADDEVENGINES` and `Unsupported Node.js` mean the terminal is not activated.

## Local setup

From the repository root (PowerShell), with the project runtime active:

```powershell
npm ci
Copy-Item .env.example .env            # no secrets
```

In `.env`, set (uncomment) these values; the server refuses to start without them:

```text
APP_BASE_URL=http://localhost:5173
PASSWORD_BLOCKLIST_MODE=rules-only
MAIL_TRANSPORT=file
MAIL_OUTBOX_DIR=.local/mail-outbox
```

`rules-only` screens for **no** breached password (see [S4-9](docs/progress/STAGE_04_DECISION_REGISTER.md#s4-9--blocklist-source-and-format)); production start is refused.

```powershell
npm run db:setup                        # starts, initializes, and seeds the development database
npm run auth:secrets -- development     # once; secrets are written outside the repository

# Once, in your own terminal; synthetic values only
$env:SEED_ADMIN_EMAIL = 'admin@bank.example'
$env:SEED_ADMIN_PASSWORD = Read-Host -MaskInput 'Administrator password (15 characters or more)'
npm run db:seed-admin
Remove-Item Env:SEED_ADMIN_EMAIL, Env:SEED_ADMIN_PASSWORD

npm run dev                             # API and client together
npm run db:stop                         # when finished
```

On macOS or Linux use `cp .env.example .env`. Details: [administrator seed](docs/database/08_SEED_DATA_AND_BOOTSTRAP.md#development-administrator).

| Address | Content |
|---|---|
| http://localhost:5173 | Client application (opens sign-in) |
| http://localhost:5173/showcase | Component showcase (development only) |
| http://127.0.0.1:3000/health | Liveness check |
| http://127.0.0.1:3000/api/docs | Swagger UI (not available in production) |
| http://127.0.0.1:3000/api/openapi.json | OpenAPI document (not available in production) |

Open the client as `localhost:5173`: its origin must equal `CLIENT_ORIGIN`. The development server forwards `/api` to the API. Recovery and activation messages are not sent: each is a JSON file in `.local/mail-outbox` containing a single-use link. Do not share those files.

The API listens on `127.0.0.1` by default. Use that address rather than `localhost`, which some tools resolve to IPv6 first. The API needs the database: without it, it exits with a sanitized error. `npm run dev` does not start the database.

Start the applications separately with `npm run dev:server` and `npm run dev:client`.

## Configuration

| File | Read by | Content |
|---|---|---|
| `.env` (from `.env.example`) | Server and database tooling | `NODE_ENV` (required), `HOST`, `PORT`, `LOG_LEVEL`, `CLIENT_ORIGIN`, authentication settings; optional database overrides |
| Generated credential and secret files outside the repository | Server and tooling | Database credentials and token secrets; never commit or share |
| `client/.env` (optional, from `client/.env.example`) | Client build | `VITE_API_BASE_URL`; every `VITE_` value is public |

Variables already set in the environment take precedence over `.env`. The server refuses to start with invalid configuration and names the variable without printing its value.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` / `dev:client` / `dev:server` | Development servers |
| `npm run build` | Build both workspaces |
| `npm run typecheck` | Strict TypeScript checks |
| `npm run lint` | ESLint |
| `npm run format` / `format:check` | Prettier (Markdown excluded) |
| `npm run test` | Unit, component, and API tests (no database) |
| `npm run test:db` | Database integration tests on the isolated test instance |
| `npm run db:setup` / `db:start` / `db:stop` / `db:status` / `db:verify` | Local database ([all commands](docs/database/09_LOCAL_DATABASE_SETUP.md#everyday-commands)) |
| `npm run test:ui` | Client browser verification in installed Microsoft Edge (no API or database); on low memory, pass spec names to run batches |
| `npm run test:e2e` | End-to-end tests against the real API (starts the test database and its own servers on ports 5174 and 3100) |
| `npm run auth:secrets -- <environment>`, `npm run db:seed-admin` | Authentication secrets and the development administrator |

After `npm run build`, `npm run start --workspace server` runs the compiled API.

### Browser for end-to-end tests

CI uses Playwright's own Chromium build. Installing it locally (`npx --no-install playwright install chromium`) downloads about 349 MB. To use an installed browser instead:

```powershell
$env:PLAYWRIGHT_CHANNEL = 'msedge'   # or 'chrome'
npm run test:e2e
```

## Continuous integration

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on pushes to `rebuild/v2` and on pull requests. **It has not run on GitHub yet** (nothing has been pushed).

| Job | Runs |
|---|---|
| Quality gate (Node 24.22.3 and latest 24.x) | `npm ci`, type check, lint, format check, tests, build |
| Dependency audit | `npm audit --audit-level=info` |
| Database integration tests | Starts an isolated, pinned MongoDB container with throwaway credentials, runs `npm run test:db` and the seed |
| Browser smoke tests | `npm ci`, Playwright Chromium installation, the isolated database, `npm run test:e2e`; uploads the report for 7 days after a failure |

The workflow has read-only repository permission, keeps no checkout credentials, uses no repository secrets (database credentials are generated per run), pins actions by commit, and limits every job's duration.

**Dependency audit policy.** Any advisory, in any production or development dependency, at any severity, fails the audit job. Findings are not suppressed, and `--force` upgrades are not used. A fix is a reviewed dependency change with its reason recorded. If no fix exists, the job stays failed until the owner records an explicit, time-limited acceptance of that advisory in the repository and approves the way it is excluded. The audit covers known advisories only; it does not cover the Node.js runtime.

## Technology stack

Installed in Stage 01 (exact versions are pinned in the manifests):

| Area | Packages |
|---|---|
| Client | React 19.3, TypeScript 6.0, Vite 8.3, Tailwind CSS 4.3, React Router 8.5, TanStack Query 5.107, Zod 4.6 |
| Server | Express 5.3, Zod 4.6, Helmet 8.3, CORS 2.8, Swagger UI Express 5.0 |
| Database (Stage 02) | MongoDB Community 8.0.38, Mongoose 9.13.1 |
| Client components (Stage 03B) | Radix 1.8, Lucide 1.73, Motion 14.14, React Hook Form 7.92, TanStack Table 9.3, Inter (self-hosted) |
| Quality | Vitest 5.1, React Testing Library 16.3, Supertest 7.3, Playwright 1.65, ESLint 10.15, Prettier 3.10, GitHub Actions |

Authentication (installed in Stage 04A, used since Stage 04): bcrypt 6.0, jose 6.2, express-rate-limit 8.7, cookie 2.0. Planned for later stages: Recharts. shadcn-style components are owned source in `client/src/components/ui`.

## Approved product scope

Single-branch, employee-only application with: authentication, dashboard, customers and customer profiles, bank accounts, financial transactions (deposit, withdrawal, internal transfer), employees, dynamic roles and permissions, reports, audit logs, bank settings, and an employee profile.

Explicitly out of scope: customer portal, multiple branches, cards, loans, overdraft, interest, advanced accounting, external transfers, currency exchange, payment integrations, KYC document processing, HR and payroll, approval or reversal workflows. See [requirements and scope](docs/specifications/03_REQUIREMENTS_AND_SCOPE.md).

## Documentation

| Document | Content |
|---|---|
| [01 Project overview](docs/specifications/01_PROJECT_OVERVIEW.md) | Purpose, users, boundaries |
| [02 Legacy project audit](docs/specifications/02_LEGACY_PROJECT_AUDIT.md) | Verified findings on the original project |
| [03 Requirements and scope](docs/specifications/03_REQUIREMENTS_AND_SCOPE.md) | Requirements, roles, decisions, open items |
| [04 Design system](docs/specifications/04_DESIGN_SYSTEM.md) | Midnight Indigo |
| [05 UI/UX specification](docs/specifications/05_UI_UX_SPECIFICATION.md) | Shell, pages, interactions |
| [06 System architecture](docs/specifications/06_SYSTEM_ARCHITECTURE.md) | Modular monolith |
| [07 Project structure](docs/specifications/07_PROJECT_STRUCTURE.md) | Layout and conventions |
| [08 Database design](docs/specifications/08_DATABASE_DESIGN.md) | Ten collections |
| [09 Business rules](docs/specifications/09_BUSINESS_RULES.md) | Identified rules |
| [10 API contracts](docs/specifications/10_API_CONTRACTS.md) | Endpoints and permissions |
| [11 Security architecture](docs/specifications/11_SECURITY_ARCHITECTURE.md) | Threats and controls |
| [12 Development plan](docs/specifications/12_DEVELOPMENT_PLAN.md) | Stages 00–11 |
| [13 Acceptance criteria](docs/specifications/13_ACCEPTANCE_CRITERIA.md) | Traceability |
| [Database documentation](docs/database/README.md) | As-built data layer, setup, and testing |
| [Design record](docs/design/README.md) | Visual references and approval process (Stage 03) |
| [Decisions](docs/decisions/README.md) | Architecture decision records |
| [Final delivery report](docs/reports/FINAL_DELIVERY_REPORT.md) | Architecture, API inventory, permission matrix, database inventory, test summary, security and financial review, visual report, blockers |
| [Portfolio summary](docs/reports/PORTFOLIO_SUMMARY.md) | Short summary for readers |

## Publication notice

Do not push or publish this repository until the owner actions described in the [legacy audit](docs/specifications/02_LEGACY_PROJECT_AUDIT.md#7-security-findings-sanitized) have been completed.
