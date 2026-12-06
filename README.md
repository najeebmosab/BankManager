# BankManager

**A full-stack bank back-office application for employees, built as a software engineering portfolio project.** TypeScript end to end: React 19, Express 5, and MongoDB 8 on a replica set, with dynamic role-based access control, transactional money movement, idempotent and recoverable financial operations, an audit trail, and about 4,500 automated test executions.

> **Simulated banking system.** BankManager uses simulated money and synthetic data only. It is not a certified, regulated, or production-ready banking platform and must never handle real funds or real personal data.

| Source code | Live demo |
|---|---|
| This repository | _Not available yet._ A hosted demo is being evaluated; see [Live demo](#live-demo). |

![Overview dashboard](docs/images/dashboard.png)

<table>
<tr>
<td width="50%"><img src="docs/images/transactions.png" alt="Transactions"></td>
<td width="50%"><img src="docs/images/customer-profile.png" alt="Customer profile"></td>
</tr>
<tr>
<td><img src="docs/images/roles.png" alt="Roles and permissions"></td>
<td><img src="docs/images/audit-logs.png" alt="Audit logs"></td>
</tr>
</table>

<p>
<img src="docs/images/mobile-dashboard.png" width="240" alt="Mobile overview">
<img src="docs/images/mobile-customers.png" width="240" alt="Mobile customers">
<img src="docs/images/mobile-transactions.png" width="240" alt="Mobile transactions">
</p>

More captures (login, accounts, account details, employees, reports, settings) are in [`docs/images`](docs/images). Every screenshot shows synthetic data from an isolated test database.

## Purpose

BankManager is a clean rebuild of an earlier MERN prototype, written to demonstrate engineering practice rather than to be sold or operated: specification-first work (requirements, ADRs, API contracts, acceptance criteria), a security-conscious design, and honest, evidence-based reporting (`PASS`, `NOT_TESTED`, `OWNER_WAIVED`). The rebuild has an independent Git history; the legacy project was not modified.

## Features

- **Authentication:** sign-in with rotating refresh sessions, password recovery and activation by single-use links, per-IP and per-account rate limits.
- **Dynamic RBAC:** 26 permission keys, five default roles, custom roles; protected System Administrator role and last-administrator safeguards.
- **Customers and accounts:** customer lifecycle (active, suspended, inactive), current and savings accounts, freeze and close rules.
- **Financial operations:** deposit, withdrawal, and internal transfer with review step, idempotency, and server-side recovery of unresolved operations.
- **Dashboard and reports:** figures and four reports on Asia/Jerusalem business days.
- **Administration:** employees, roles, settings, own profile, and a read-only, redacted audit log.
- **Interface:** the "Midnight Indigo" design system, responsive from 320 to 2560 px, keyboard and axe-checked.

Out of scope by design: customer portal, multiple branches, cards, loans, interest, overdraft, external transfers, currency exchange, payment integrations, KYC, approval or reversal workflows.

## Technology stack

| Area | Technology |
|---|---|
| Client | React 19, TypeScript 6, Vite 8, Tailwind CSS 4, React Router 8 (data router), TanStack Query and Table, React Hook Form with Zod, Radix primitives, Motion, Lucide |
| Server | Node.js 24, Express 5, Mongoose 9, Zod 4, Helmet, bcrypt, jose (JWT), express-rate-limit, OpenAPI with Swagger UI (development only) |
| Database | MongoDB Community 8.0 single-node replica set (transactions), JSON-schema validators |
| Quality | Vitest, React Testing Library, Supertest, Playwright, axe-core, ESLint (zero warnings), Prettier, GitHub Actions |

Exact versions are pinned in the manifests.

## Architecture

A modular monolith in an npm-workspaces monorepo. Each server module follows routes (declared access) → controller → service → model.

```mermaid
flowchart LR
  subgraph Client["client/ (React 19 SPA)"]
    UI["Feature pages and design-system components"]
    Q["TanStack Query, route guards (display only)"]
  end
  subgraph Server["server/ (Express 5)"]
    MW["Middleware: Helmet, CORS, CSRF header, body limit, rate limit, authenticate, permissions"]
    MOD["Modules: auth, employees, roles, customers, accounts, transactions, dashboard, reports, audit-logs, settings, health"]
    TX["runInTransaction + shared/money.ts"]
  end
  DB[("MongoDB 8 replica set<br/>10 collections")]
  UI --> Q -->|"/api/v1, JSON, cookie + bearer"| MW --> MOD --> TX --> DB
```

Authorization is decided by the server only; the client's permission-aware display is presentation. Specifications: [06 architecture](docs/specifications/06_SYSTEM_ARCHITECTURE.md), [07 structure](docs/specifications/07_PROJECT_STRUCTURE.md), [10 API contracts](docs/specifications/10_API_CONTRACTS.md) (55 operations).

## Database architecture

Ten collections: employees, roles, permissions, sessions, customers, accounts, transactions, audit logs, settings, and financial operations. Validators and indexes are defined only in each model's collection definition; initialization never drops anything. Money is stored as int64 minor units through one module (`shared/money.ts`). Details: [database documentation](docs/database/README.md).

```mermaid
erDiagram
    CUSTOMER ||--o{ ACCOUNT : owns
    ROLE ||--o{ EMPLOYEE : "is assigned to"
    ROLE }o--o{ PERMISSION : grants
    EMPLOYEE ||--o{ SESSION : "signs in with"
    EMPLOYEE ||--o{ TRANSACTION : performs
    EMPLOYEE ||--o{ FINANCIAL_OPERATION : registers
    EMPLOYEE |o--o{ AUDIT_LOG : "acts in"
    ACCOUNT |o--o{ TRANSACTION : "source or destination of"
    FINANCIAL_OPERATION |o--o| TRANSACTION : "executes as"
    EMPLOYEE |o--o| SETTINGS : "last updates"
```

## Authentication and dynamic RBAC

- Short-lived signed access tokens and **rotating** refresh tokens in an HttpOnly cookie; only a SHA-256 hash of the refresh token is stored; reuse of a rotated token revokes the session and is audited; absolute session expiry.
- Passwords: bcrypt with enforced cost, constant-time comparison for unknown users, rules-based screening (see [limitations](#known-limitations)).
- **Deny by default.** Every route declares its access (`authenticated` or required permissions); a route-inventory test lists all 54 guarded routes and fails on any undeclared one. No authorization logic uses a role name: roles are data, permissions are the contract.
- Mutations re-check the actor's live permissions **inside the transaction**, so a revoked permission cannot be used by an in-flight request.

## Financial transaction integrity

- Every balance change, ledger entry, audit record, and coordination document commits in **one MongoDB transaction**; business conditions (for example "balance ≥ amount", "account active") are part of the update filter, so concurrent requests cannot overdraw an account.
- No balance is ever written directly outside the ledger service; closed accounts always have a zero balance (database validator).
- Unknown commit results are never retried blindly.

### Idempotency and financial recovery

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  participant D as MongoDB
  C->>S: Register operation (idempotency key, payload)
  S->>D: Insert financialOperations record (status pending)
  C->>S: Execute (same key)
  S->>D: Transaction: conditional balance update + ledger entry + audit + record to executed
  S-->>C: Transaction number
  Note over C,S: Connection lost: the key lives on the server.<br/>The client asks for the record and receives executed, rejected, or cancelled.<br/>Only a terminal answer allows a new operation.
```

The key and payload fingerprint are stored server-side (ADR-014, option B+), so a lost tab, another computer, or an interrupted session never causes a duplicate or a lost payment. The same key with a different payload is refused. See [ADR-007](docs/decisions/ADR-007-financial-idempotency.md) and [ADR-014](docs/decisions/ADR-014-server-side-financial-recovery.md).

## Testing strategy

| Layer | Recorded result |
|---|---|
| Server unit and API (Vitest, Supertest) | 1274 passed, 1 skipped |
| Client unit and component | 1002 passed |
| Database integration on a **real replica set** (transactions, validators, concurrency) | 1376 passed |
| Browser UI with a stubbed API: every route, 320 to 2560 px, axe, keyboard, touch, reduced motion | 769 runs passed |
| End to end against the real server and database | 90 passed |
| Typecheck, lint (zero warnings), format, build | clean |

4,511 is the sum of executions; distinct tests are fewer (about 4,150), because the browser layer repeats tests across viewports. Evidence and gates: [Stage 11 test plan](docs/reports/STAGE_11_TEST_PLAN.md). Database guarantees are proven against the real replica set, not mocks. Heavy suites run in sequential batches (one browser worker).

## Synthetic demo data

The demo data command creates six synthetic customers, eight accounts, and 18 money movements **through the application's own services** (no direct balance writes):

```powershell
# After db:setup and db:seed-admin (see Local setup). Development database needs explicit confirmation.
$env:SEED_DEMO_DATA_CONFIRM = 'add-synthetic-data'
npm run db:seed-demo
Remove-Item Env:SEED_DEMO_DATA_CONFIRM
```

It is additive and repeatable (fixed idempotency keys). The README screenshots were produced on the isolated **test** database with `npm run test:e2e -- -c playwright.showcase.config.ts` (set `PLAYWRIGHT_CHANNEL=msedge` or `chrome` to use an installed browser).

## Live demo

No public demo is running, and no URL is claimed. The application is deliberately **not** deployable to production as-is: production start is refused until a compromised-password source (decision S4-9) and a mail transport exist. A demo strategy is in the [publication preparation report](docs/reports/PUBLICATION_PREPARATION_REPORT.md#11-online-demo-strategy).

## Known limitations

- Educational scope; not a certified or production-ready system; no security certification is claimed.
- **S4-9 deferred:** compromised-password screening is not provided; development and test run in `rules-only` mode, production start is refused.
- No production mail delivery (password recovery writes a file in development only).
- Rate limits are per process and in memory.
- Performance targets (AC-PERF-01 to 03) were not measured; human accessibility audit, screen readers, other browsers, and physical devices were not tested.
- Owner manual acceptance: Stage 08 checks T01 to T14 were performed by hand (with documented limits) and T15 to T25 waived; Stages 09 to 11 manual checks were waived. See the [delivery report](docs/reports/FINAL_DELIVERY_REPORT.md#7-publication-and-deployment-blockers).
- GitHub Actions workflows exist but have never run.
- One low-severity advisory in a development-only dependency (`minimatch`, reached through ESLint); `npm audit --omit=dev` reports none.

## Status

Development complete: Stages 00 to 11 closed locally (Stages 08 to 11 with recorded owner acceptance exceptions). Details: [delivery report](docs/reports/FINAL_DELIVERY_REPORT.md), [project status](docs/progress/PROJECT_STATUS.md), [portfolio summary](docs/reports/PORTFOLIO_SUMMARY.md).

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

A version manager reading `.nvmrc` works as well. On the owner's computer the activation script is `. <dev-root>\tools\use-bankmanager-node.ps1` ([details](docs/reports/STAGE_04A_RUNTIME_VERIFICATION.md#2-activation-and-verification)). The errors `EBADDEVENGINES` and `Unsupported Node.js` mean the terminal is not activated.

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

The legacy repository exposed credentials in the past (see the [legacy audit](docs/specifications/02_LEGACY_PROJECT_AUDIT.md#7-security-findings-sanitized)). Publication is governed by the [publication preparation report](docs/reports/PUBLICATION_PREPARATION_REPORT.md).
