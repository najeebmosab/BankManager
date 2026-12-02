# 07 — Project Structure

Status: **APPROVED** target layout. The Stage 01 foundation exists; feature folders hold only the Stage 02 data models and coordination writes. Folders are created when they receive real files, never merely to match this diagram.

## 1. npm Workspaces (Stage 01)

```text
BankManager/
├── client/                workspace: React application
├── server/                workspace: Express API
├── tests/
│   ├── e2e/               Playwright
│   └── ui/                client browser verification (playwright.ui.config.ts)
├── docs/
│   ├── specifications/
│   ├── decisions/
│   ├── design/            design record; subfolders added in Stage 03
│   ├── reports/
│   └── progress/
├── .github/workflows/     CI
├── .env.example           server settings; client settings in client/.env.example
├── .gitattributes
├── .gitignore
├── .editorconfig, .nvmrc, .prettierrc.json, .prettierignore
├── eslint.config.js       one flat configuration for all workspaces
├── playwright.config.ts
├── runtime-guard.mjs      refuses an unsupported Node.js release (Stage 04A)
├── tsconfig.base.json     shared strict compiler options
├── tsconfig.json          root-level TypeScript (end-to-end tests)
├── package.json           root workspace manifest
├── package-lock.json      single lockfile
├── CLAUDE.md
└── README.md
```

Planned design folders: `docs/design/references/`, `wireframes/`, `high-fidelity/`, `component-catalog/`, `responsive-layouts/` ([design record](../design/README.md)).

## 2. Frontend

```text
client/src/
├── app/          providers, router
├── assets/
├── layouts/
├── components/   ui/ · data-table/ · data-display/ · forms/ · dialogs/ · feedback/
├── showcase/     development-only component showcase, excluded from builds
├── features/     auth/ · dashboard/ · customers/ · accounts/ · transactions/
│                 employees/ · roles/ · reports/ · audit-logs/ · settings/
├── hooks/        cross-feature hooks
├── lib/          API client, money formatting, dates
├── styles/       design tokens, global styles
├── types/        cross-feature types
├── test/         shared test setup
└── main.tsx
```

shadcn-style components are owned source in `components/ui`, built on Radix; the shadcn command-line tool and `components.json` are not used (Stage 03B). The `@/` alias points to `client/src`.

Stage 03B also added `features/system/` (403, 404, route error, placeholder pages) and `app/dev/` (development-only permission preview). Stage 04 replaced the synthetic session fixture with the real session in `features/auth/`; the fixture remains at `app/dev/session-fixture.ts` for the development preview only. Files in `components/ui` are `kebab-case`. `lib/error-reporting.ts` is the only module in `client/src` that writes to the console (ESLint forbids other console use); it reports allowlisted values only. `lib/api-error.ts` holds `ApiError`.

A feature may contain pages, components, hooks, API functions, Zod schemas, types, and tests. The employee profile page lives in `features/auth` (self-service).

## 3. Backend

```text
server/src/
├── config/       environment validation, database targets and connection
├── database/     collection list, initialization and verification, startup checks
├── modules/      health/ · auth/ · customers/ · accounts/ · transactions/ · employees/
│                 roles/ · dashboard/ · reports/ · audit-logs/ · settings/
├── middlewares/
├── shared/       errors, envelopes, logger, money, identifiers, transaction runner, pagination
├── docs/         OpenAPI assembly and documentation routes
├── seeds/
├── types/        type declarations
├── tests/        integration helpers and cross-module tests
├── api-v1.router.ts   mounts versioned module routers under /api/v1
├── app.ts        builds the Express application
└── server.ts     validates configuration, connects (from Stage 02), and listens
```

`server/scripts/db/` holds the local database tooling; it is checked with the server but not built. `.github/scripts/` holds CI helpers.

`health` serves the unversioned liveness route and owns no collection.

Typical module: `customer.model.ts`, `customer.routes.ts`, `customer.controller.ts`, `customer.service.ts`, `customer.schema.ts`, `customer.types.ts`.

## 4. Feature ownership

| Collection or concern | Owning module |
|---|---|
| customers | customers |
| accounts | accounts |
| transactions | transactions |
| employees | employees |
| roles, permissions, authority policy | roles |
| sessions, credentials, mail adapter | auth |
| auditLogs and audit writer | audit-logs |
| settings | settings |
| Read-only aggregates | dashboard, reports |

Only the owning module's service changes its collection. A cross-collection transaction is orchestrated by the service that owns the use case and calls owner functions with the shared database session.

## 5. Naming conventions

| Item | Convention |
|---|---|
| Server files | `kebab-case` singular entity prefix: `audit-log.service.ts` |
| React components | `PascalCase.tsx` |
| Other client files and folders | `kebab-case` |
| Types and classes | `PascalCase`; variables and functions `camelCase`; constants `UPPER_SNAKE_CASE` |
| Collections | plural camelCase as in [08](08_DATABASE_DESIGN.md) |
| Permission keys | `module.action` |
| Error codes | `UPPER_SNAKE_CASE` |
| Tests | `*.test.ts(x)`; Playwright `*.spec.ts`; test names cite the test ID from [13](13_ACCEPTANCE_CRITERIA.md) |

## 6. Import boundaries

- `client` and `server` never import from each other.
- A client feature may import `components`, `hooks`, `lib`, `types`, and its own files; it does not reach into another feature's internals. Shared needs are promoted to a shared folder.
- Server routes → controllers → services → models; never the reverse.
- `shared` imports no feature module.
- Boundaries are enforced with ESLint where practical.

## 7. Shared components

A component moves to `components/` when at least two features need it, or when it is part of the approved component list in [04 §6](04_DESIGN_SYSTEM.md#6-components-and-variants).

## 8. Test organization

Unit and component tests sit beside the code. Server integration tests sit in the owning module; cross-module and concurrency suites in `server/src/tests`. Tests that need the database are named `*.db.test.ts` and run separately (`npm run test:db`). End-to-end tests in `tests/e2e`. Test data is synthetic.
