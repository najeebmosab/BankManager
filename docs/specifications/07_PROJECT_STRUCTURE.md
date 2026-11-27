# 07 — Project Structure

Status: **APPROVED** target layout. Only documentation and repository configuration exist today. Folders are created when they receive real files, never merely to match this diagram.

## 1. npm Workspaces (Stage 01)

```text
BankManager/
├── client/                workspace: React application
├── server/                workspace: Express API
├── tests/
│   └── e2e/               Playwright
├── docs/
│   ├── specifications/
│   ├── decisions/
│   ├── reports/
│   └── progress/
├── .github/workflows/     CI
├── .env.example
├── .gitattributes
├── .gitignore
├── package.json           root workspace manifest (Stage 01)
├── package-lock.json      single lockfile (Stage 01)
├── CLAUDE.md
└── README.md
```

## 2. Frontend

```text
client/src/
├── app/          providers, router
├── assets/
├── layouts/
├── components/   ui/ · data-table/ · forms/ · feedback/
├── features/     auth/ · dashboard/ · customers/ · accounts/ · transactions/
│                 employees/ · roles/ · reports/ · audit-logs/ · settings/
├── hooks/        cross-feature hooks
├── lib/          API client, money formatting, dates
├── styles/       design tokens, global styles
├── types/        cross-feature types
└── main.tsx
```

A feature may contain pages, components, hooks, API functions, Zod schemas, types, and tests. The employee profile page lives in `features/auth` (self-service).

## 3. Backend

```text
server/src/
├── config/       environment validation, database connection
├── modules/      auth/ · customers/ · accounts/ · transactions/ · employees/
│                 roles/ · dashboard/ · reports/ · audit-logs/ · settings/
├── middlewares/
├── shared/       errors, envelopes, money, identifiers, transaction runner, pagination
├── docs/         OpenAPI assembly
├── seeds/
├── tests/        integration helpers and cross-module tests
├── app.ts        builds the Express application
└── server.ts     connects and listens
```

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

Unit and component tests sit beside the code. Server integration tests sit in the owning module; cross-module and concurrency suites in `server/src/tests`. End-to-end tests in `tests/e2e`. Test data is synthetic.
