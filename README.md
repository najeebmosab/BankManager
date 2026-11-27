# BankManager

An internal bank management system for **bank employees**, being rebuilt from a legacy MERN project as a portfolio software engineering project.

> **Educational disclaimer.** BankManager uses simulated money and synthetic data only. It is not a certified, regulated, or production-ready banking platform and must not be used to handle real funds or real personal data.

## Current status

**Documentation stage.** No application code exists yet. There is nothing to install or run.

| Stage | Name | Status |
|---|---|---|
| 00A | Read-only legacy discovery | Complete (static analysis only) |
| 00B | Repository preparation and engineering documentation | Complete; see [project status](docs/progress/PROJECT_STATUS.md) |
| 01–11 | Implementation | Not started; each requires explicit owner approval |

## Approved product scope

Single-branch, employee-only application with: authentication, dashboard, customers and customer profiles, bank accounts, financial transactions (deposit, withdrawal, internal transfer), employees, dynamic roles and permissions, reports, audit logs, bank settings, and an employee profile.

Explicitly out of scope: customer portal, multiple branches, cards, loans, overdraft, interest, advanced accounting, external transfers, currency exchange, payment integrations, KYC document processing, HR and payroll, approval or reversal workflows. See [requirements and scope](docs/specifications/03_REQUIREMENTS_AND_SCOPE.md).

## Planned technology stack

Not yet installed. Package versions are selected and recorded in Stage 01.

- **Client:** React, TypeScript (strict), Vite, Tailwind CSS, shadcn/ui, Radix, React Router, TanStack Query and Table, React Hook Form, Zod, Motion, Lucide, Recharts
- **Server:** Node.js, Express, TypeScript (strict), MongoDB, Mongoose, Zod, JWT access tokens with rotating refresh tokens, bcrypt, Helmet, CORS, rate limiting, OpenAPI/Swagger
- **Engineering:** npm Workspaces, Vitest, React Testing Library, Supertest, Playwright, ESLint, Prettier, GitHub Actions

## Documentation

| Document | Content |
|---|---|
| [01 Project overview](docs/specifications/01_PROJECT_OVERVIEW.md) | Purpose, users, boundaries |
| [02 Legacy project audit](docs/specifications/02_LEGACY_PROJECT_AUDIT.md) | Verified findings on the original project |
| [03 Requirements and scope](docs/specifications/03_REQUIREMENTS_AND_SCOPE.md) | Requirements, roles, decisions, open items |
| [04 Design system](docs/specifications/04_DESIGN_SYSTEM.md) | Midnight Indigo |
| [05 UI/UX specification](docs/specifications/05_UI_UX_SPECIFICATION.md) | Shell, pages, interactions |
| [06 System architecture](docs/specifications/06_SYSTEM_ARCHITECTURE.md) | Modular monolith |
| [07 Project structure](docs/specifications/07_PROJECT_STRUCTURE.md) | Planned layout and conventions |
| [08 Database design](docs/specifications/08_DATABASE_DESIGN.md) | Nine collections |
| [09 Business rules](docs/specifications/09_BUSINESS_RULES.md) | Identified rules |
| [10 API contracts](docs/specifications/10_API_CONTRACTS.md) | Endpoints and permissions |
| [11 Security architecture](docs/specifications/11_SECURITY_ARCHITECTURE.md) | Threats and controls |
| [12 Development plan](docs/specifications/12_DEVELOPMENT_PLAN.md) | Stages 00–11 |
| [13 Acceptance criteria](docs/specifications/13_ACCEPTANCE_CRITERIA.md) | Traceability |
| [Decisions](docs/decisions/README.md) | Architecture decision records |

## Publication notice

Do not push or publish this repository until the owner actions described in the [legacy audit](docs/specifications/02_LEGACY_PROJECT_AUDIT.md#7-security-findings-sanitized) have been completed.
