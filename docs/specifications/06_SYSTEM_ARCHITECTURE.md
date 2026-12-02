# 06 — System Architecture

Status: **APPROVED** architecture. The Stage 01 foundation implements the request ID, security headers, CORS, body limit, health route, documentation routes, versioned mount point, and error handling. Stage 02 implements the database layer (models, connection lifecycle, transaction runner). Stage 04 implements authentication, authorization middleware, rate limiting, the audit writer, and the development mail adapter ([report](../reports/STAGE_04_REPORT.md)). Business services and endpoints are not implemented.

## 1. Overview

Professional MERN **modular monolith**: two independent applications (client, server) in one repository, communicating through a versioned REST API.

```mermaid
flowchart LR
  B["Browser: React SPA"] -->|HTTPS /api/v1| M[Express middleware]
  M --> C[Controllers]
  C --> S[Business services]
  S --> O[Mongoose models]
  O --> D[("MongoDB replica set")]
  S --> A[Audit writer]
  A --> O
  S --> E[Mail adapter: local file in development]
```

Same-origin deployment of client and API is preferred. In development the Vite dev server proxies `/api` (**APPROVED**, OI-25 and S4-1; configured in Stage 04, loopback targets only), so the browser sees one origin.

## 2. Boundaries

| Concern | Client | Server |
|---|---|---|
| Validation | Immediate feedback | Authoritative |
| Authorization | Hides unavailable actions | Enforces every rule |
| Money | Parses and formats | Validates, computes, persists |
| Business rules | None duplicated beyond UX hints | Services only |
| Data shape | Consumes DTOs | Never returns raw documents |

Client and server do not import each other's source. A shared package is not created unless duplication of contracts proves costly and the owner approves it.

## 3. Request lifecycle

```mermaid
sequenceDiagram
  participant C as Client
  participant M as Middleware
  participant K as Controller
  participant S as Service
  participant D as MongoDB
  C->>M: request (Bearer access token)
  M->>M: request ID, security headers, CORS, IP rate limit, content type, body limit
  M->>D: load session, employee, role (authentication)
  M->>M: permission check (deny by default), Zod validation
  M->>K: typed input and actor context
  K->>S: call use case
  S->>D: reads and writes (transaction when required)
  S-->>K: result
  K-->>C: DTO in the standard envelope
  M-->>C: central error handler maps failures to stable codes
```

Order: request ID → Helmet → CORS → IP rate limit → content-type check → body parsing with size limit → authentication → employee or session rate limit → authorization → validation → controller → error handler. The IP limit comes first so that refused bodies are limited too (owner decision D1, Stage 04). In the same step, before any counter, requests of other websites are refused (owner decision on finding M-1, [11 §10](11_SECURITY_ARCHITECTURE.md#10-csrf-cors-and-headers)). Cookie-authenticated routes add the CSRF and Origin check before processing; the sign-in and recovery limits keyed by email run after body parsing and that check, because they read the body.

## 4. Layer responsibilities

| Layer | Owns | Must not |
|---|---|---|
| Routes | Paths, middleware composition, declared permissions | Contain logic |
| Controllers | Translate HTTP to service calls and results to DTOs | Decide business rules |
| Services | Business rules, authority checks, transactions, audit writes | Depend on `req` or `res` |
| Models | Schema, constraints, indexes | Call services |
| Shared | Errors, envelopes, money, identifiers, transaction runner, pagination | Hold feature rules |

No repository layer, dependency-injection container, factories, or interfaces without a demonstrated need.

## 5. Cross-cutting services

- **Transaction runner (implemented, Stage 02):** runs a unit of work in a MongoDB transaction with separate, bounded body and commit retries (BR-CON-06, [database 06](../database/06_TRANSACTION_AND_CONCURRENCY.md)). To be used by every operation listed in [08 §7](08_DATABASE_DESIGN.md#7-concurrency-coordination).
- **Authority policy:** one module implements the permission-subset and protected-role rules, used by employee, role, and auth services.
- **Money module:** one definition of limits and integer arithmetic.
- **Audit writer:** built in Stage 04, accepts a transaction session, applies redaction.
- **Mail adapter:** one narrow function; the development file adapter is the only implementation.

**Database lifecycle (Stage 02).** The server validates its database configuration, connects with authentication, proves transaction support, and verifies collections, validators, and indexes before it listens; otherwise it exits with a sanitized error. Importing the application never connects. `/health` remains liveness only; a readiness endpoint is deferred and not approved.

## 6. Client architecture and state

| State | Tool |
|---|---|
| Server data, caching, mutations, invalidation | TanStack Query |
| Authentication and session (access token in memory) | React Context |
| Permission checks | Custom hooks |
| Forms and validation | React Hook Form with Zod |
| Search, filters, sort, page | URL search parameters |
| Component interaction | Local state |

No Redux or Zustand. Server data is not copied into global state. A single API client attaches the token, performs one deduplicated refresh on expiry, retries a request at most once, and never changes an `Idempotency-Key`. User-specific caches are cleared when the session changes.

## 7. Dependency strategy

Use only the approved stack. Versions are stable, mutually compatible, pinned with a committed lockfile, and recorded with reasons (selected in Stage 01). Any additional library (for example a logger, date and timezone helper, or rate-limit package) is listed with a justification in the stage plan and approved with it. No global installations without approval.

## 8. Testing architecture

| Level | Tool | Target |
|---|---|---|
| Unit | Vitest | Money, policies, schemas, utilities |
| Component | React Testing Library | Forms, gates, dialogs, states |
| API integration | Supertest + isolated MongoDB with transactions | Routes, services, concurrency |
| End to end | Playwright | Critical user journeys, responsive and keyboard checks |

Concurrency tests run against a real replica set, never mocks. Tests never touch legacy or production databases; test startup refuses a database not explicitly marked for tests.

## 9. Security boundaries

The browser is untrusted. The API is the only path to data. The database is reachable only by the server. Details and the trust-boundary diagram are in [11 §2](11_SECURITY_ARCHITECTURE.md#2-trust-boundaries).

## 10. Operational baseline

Environment variables are validated at startup and the process fails fast. Structured logs carry the request ID and redact secrets. `GET /health` reports liveness only. The server never starts financial features against a MongoDB deployment without transaction support.
