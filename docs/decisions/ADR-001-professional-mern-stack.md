# ADR-001 — Professional MERN Stack

- **Status:** APPROVED
- **Related requirements:** NFR-ARC-01, NFR-ARC-02, NFR-QA-01, NFR-API-02

## Context
The legacy project is an untyped MERN application with undeclared core dependencies. The rebuild is a portfolio project.

## Decision
React, strict TypeScript, Vite, Tailwind CSS, shadcn/ui, Radix, React Router, TanStack Query and Table, React Hook Form, Zod, Motion, Lucide, Recharts; Node.js, Express, strict TypeScript, MongoDB, Mongoose, Zod, JWT, bcrypt, Helmet, CORS, rate limiting, OpenAPI/Swagger; Vitest, React Testing Library, Supertest, Playwright, ESLint, Prettier, Git, GitHub, GitHub Actions, npm Workspaces. Versions are selected in Stage 01 for stability and compatibility and recorded with reasons.

## Alternatives considered
Full-stack meta-framework; relational database with an ORM; Redux or Zustand for client state.

## Rationale
Keeps continuity with the original MERN project while demonstrating current typed practice. The approved list covers the requirements without extra infrastructure.

## Consequences
MongoDB must run with transaction support. Additional libraries require justification and approval. Redux and Zustand are not introduced.

## Stage 01 version selection
Exact versions are pinned in the workspace manifests and `package-lock.json`; evidence is in the [Stage 01 report](../reports/STAGE_01_REPORT.md#5-dependency-versions-and-compatibility-evidence). Constraints that shaped the selection:

- Node.js `^24.8.0` (24 LTS line), matching the installed runtime. Superseded in Stage 04A: `^24.22.3` is required.
- TypeScript 6.0, because the selected `typescript-eslint` supports versions below 6.1.
- jsdom 29, because the current jsdom major requires a newer Node.js than 24.8.0.
- Libraries of later stages (React Hook Form, TanStack Table, Radix, Lucide, Motion, Recharts, Mongoose, JWT, bcrypt, rate limiting) are not installed yet.
