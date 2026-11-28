# 01 — Database Architecture

## Topology

- MongoDB Community Server 8.0.38, one `mongod` per environment, each a single-node replica set `rs0` with authentication and an internal key file.
- Bound to `127.0.0.1` only. Development uses port 27117 and database `bankmanager_dev`; test uses port 27118 and database `bankmanager_test`. The two have separate data directories, administrators, users, and key files.
- Single node: there is no redundancy or failover. It exists to provide transactions, not availability. It is not a production design.

## Code layout (`server/src`)

| Path | Responsibility |
|---|---|
| `modules/<feature>/*.model.ts` | Types, Mongoose schema, `$jsonSchema` validator, and index list of one collection |
| `modules/<feature>/*.coordination.ts` | Conditional atomic writes that make competing operations conflict |
| `modules/roles/permission-catalog.ts`, `default-roles.ts` | Application-owned reference data |
| `database/collections.ts` | The nine collections |
| `database/schema.ts` | Explicit creation and read-only verification |
| `database/startup.ts` | What the server requires before listening |
| `config/database*.ts`, `local-files.ts` | Environment validation, allowed targets, connection lifecycle |
| `seeds/` | Reference-data seed and its target guard |
| `shared/` | Money, identifiers, idempotency, transaction runner, safe error description |

`server/scripts/db/` holds the local tooling. It is type-checked and linted but is not part of the production build.

Models carry no HTTP behaviour. There is no generic repository layer.

## ODM configuration

One Mongoose instance (`shared/odm.ts`) with `strictQuery: 'throw'`, update validators on, `sanitizeFilter` on (code-owned query operators are wrapped in `odm.trusted()`), and `autoIndex`, `autoCreate`, and command buffering off. Schemas use `strict: 'throw'`. Money paths accept only `bigint`; string paths accept only strings. Mongoose's `versionKey` is disabled: version fields are explicit.

## Connection lifecycle

1. The environment is validated; errors name variables, never values.
2. Connect with discrete credentials (no credential-bearing connection string), primary reads, `majority` writes, bounded connect and server-selection timeouts, and `useBigInt64`.
3. Verify replica-set name, writable primary, and sessions, then run a transaction that matches no document and is aborted.
4. The server additionally verifies collections, validators, and indexes. It creates and changes nothing.
5. Only then does it listen. Any failure disconnects and exits with status 1 and a sanitized code (`DATABASE_UNREACHABLE`, `DATABASE_AUTHENTICATION_FAILED`, `DATABASE_NOT_AUTHORIZED`, `DATABASE_TRANSACTIONS_UNAVAILABLE`, `DATABASE_SCHEMA_NOT_INITIALIZED`). There is no non-transactional fallback.
6. On `SIGINT`/`SIGTERM` the HTTP server closes, then the database connection.

Importing the application (`app.ts`) never connects or listens, so unit tests need no database. `GET /health` remains a liveness check that does not query the database; a readiness endpoint is not approved.

## Schema changes

`npm run db:init` creates missing collections and indexes and applies changed validators. It drops nothing: an index that exists with another definition makes it fail so that a person decides. Applying a stricter validator does not re-check existing documents. A versioned migration process is not yet designed; it is required before data that must be preserved changes shape.
