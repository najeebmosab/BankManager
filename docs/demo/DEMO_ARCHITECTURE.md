# Demo architecture

The live demo is the real application (React 19, Express 5, TypeScript, MongoDB with
transactions), deployed with one explicit configuration, `DEPLOYMENT_PROFILE=demo`. There is no
mock API and no second front end. All data is synthetic and all money is simulated.

## 1. Hosting

| Part | Choice | Cost | Notes |
|---|---|---|---|
| Web service | Render, `free` plan, Node runtime | 0 | One service serves the built client and the API on one origin. 512 MB RAM, 0.1 CPU, spins down after 15 minutes without traffic, wakes in about a minute, 750 instance hours a month, ephemeral disk, outbound ports 25, 465, and 587 blocked (so mail could not be sent anyway). Source: Render docs, read 2026-12-06. |
| Database | MongoDB Atlas Free cluster (replica set), database `bankmanager_demo` | 0 | 0.5 GB, 500 connections, 100 operations per second, paused after 30 days without connections. Source: Atlas docs, read 2026-12-06. |
| Source and deploy | GitHub `main`, Render Blueprint `render.yaml`, `autoDeployTrigger: checksPass` | 0 | |

Two things the vendor documentation does **not** confirm and that the first deployment must
verify on the real services (they are release checks in the deployment guide, not assumptions):
multi-document transactions on the Atlas Free cluster, and the `X-Forwarded-Proto` header from
Render's proxy. The server refuses to start without transactions, and refuses plain http, so a
wrong assumption fails closed.

Cold start: the first request after a quiet period waits about a minute. The entry page says so
when the role list cannot be loaded. The database check at startup and the seed are idempotent.

## 2. Request path

Browser → Render TLS proxy → Express (`TRUSTED_PROXY_HOPS=1`).

1. `requireHttps`: a read over plain http is redirected (308) to the configured `CLIENT_ORIGIN`
   (never to a header value); any other plain-http request is refused. `/health` is exempt.
2. Static client and single-page fallback with their own content policy (`script-src 'self'`).
   `/api/*` and `/health` never receive the page.
3. The API keeps its own policy (`default-src 'none'`), CORS single origin, rate limits, CSRF
   check, JSON-only bodies, and the existing authentication and authorization.
4. In the demo profile only, a deny list (`demo/restrictions.ts`) runs before the router.

## 3. Components added

| File | Purpose |
|---|---|
| `server/src/config/env.ts`, `auth-env.ts`, `database-env.ts`, `database.ts` | The profile, hosted database settings (separate variables, no pasted connection string, name must end `_demo`, host must be an Atlas name), mail `disabled`, rules-only screening only for this profile. |
| `server/src/demo/personas.ts` | One seeded employee per default role. |
| `server/src/demo/demo.routes.ts`, `auth.service.ts#signInDemoPersona` | `GET /demo/config`, `POST /demo/session`. A session for a persona, 2 hours absolute, no password. Not registered, and refused in the service, outside the demo profile. |
| `server/src/demo/restrictions.ts` | What the demo refuses. |
| `server/src/demo/site.ts` | HTTPS enforcement, client hosting. |
| `server/src/demo/bootstrap.ts`, `dataset.ts` | Startup preparation, extended synthetic ledger, bounded reset, maintenance timer. |
| `client/.../DemoSignIn.tsx` | Role chooser, shown only when the build sets `VITE_DEMO_MODE=true`. |

## 4. Visitor model: shared, writable, periodically reset (option B)

Chosen over per-visitor workspaces (option C). C needs ownership fields on every record, scoped
queries in every service, and per-workspace seeding: a rewrite of the data layer that would put
the verified financial guarantees at risk for a portfolio demo. Option A (read-only) would hide
the main skill being shown, transactional correctness.

- All visitors act on one dataset. One visitor can see and change what another created. This is
  stated on the entry screen.
- Writes that remain: customers, accounts, deposits, withdrawals, transfers (all with real
  idempotency, atomicity, and audit). Writes that are refused: employees, roles, settings,
  credentials, profile.
- Growth and corruption are bounded by a reset: the maintenance timer (every 10 minutes while
  the instance is awake, and at startup) empties and reseeds the demo database when the seed is
  older than 6 hours or more than 1,500 transactions exist. Sessions end with the reset.
  Because the service sleeps when idle, the reset is also evaluated on wake-up.
- Role escalation is impossible: personas are fixed employees; role and employee changes are
  refused server-side; the administrator persona holds permissions but not the endpoints that
  change authority.

## 5. Dataset

Built only through the application's services with fixed idempotency keys: 12 customers (active,
suspended, inactive), 17 accounts (active, frozen, closed; current and savings), about
70 ledger operations (deposits, withdrawals, transfers), 5 employees with the 5 default roles,
and the audit entries those operations write. A database test proves that every balance equals
its ledger and that a second seed adds nothing.

History over time (changed 2026-12-06): the services stamp customers, accounts, ledger
transactions, and financial operations with the clock they are given (`createdAt`), which in
production is the real clock. The demo seed gives them a clock that starts 30 days ago and is
moved forward one ledger operation at a time, ending at the real clock
(`createHistoryClock` in `server/src/demo/bootstrap.ts`). History is therefore created
through the same services and guarantees as live activity; no stored timestamp is rewritten.
Customers and accounts exist at the start of their part of the history, so no record predates
what it depends on (a database test proves this, and that each account's balance chain follows
its transactions). The seeding administrator's session is reopened as the clock moves, so it
never expires mid-run.

Known limits: audit entries, employees, and `updatedAt` values keep the real time (the audit
writer has no clock; the audit log shows the seeding time). The age of a seed for the 6-hour
reset is measured by its first employee, which is never back-dated.

## 6. Reset safeguards

`resetDemoDatabase` takes no database name. It runs `assertDemoTarget` first: the configuration
must be the hosted (SRV) demo configuration, the name must end `_demo`, and the live connection
must report exactly that database. Development, test, and production configurations cannot
satisfy these, and the demo configuration cannot name a local host.
