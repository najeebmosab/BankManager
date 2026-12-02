# Stage 04 — implementation design

Working contract between the work packages of the [plan](STAGE_04_PLAN.md). It refines the approved specifications and [decisions](STAGE_04_DECISION_REGISTER.md) and never overrides them: where they differ, stop and report.

## 1. Server layout

| Path | Content | Package |
|---|---|---|
| `server/src/config/auth-env.ts` | `parseAuthEnv(env, nodeEnv)`: secrets, issuer, audience, bcrypt cost, blocklist mode, application URL, mail. Same error type and style as `config/env.ts`; values never appear in messages | 1 |
| `server/src/modules/auth/` | `password-policy.ts`, `blocklist.ts`, `password.service.ts`, `access-token.ts`, `refresh-token.ts`, `refresh-cookie.ts` | 1 |
| `server/src/middlewares/` | `content-type.ts` | 1 |
| `server/scripts/auth/` | Secret generation (S4-2) | 1 |
| `server/src/modules/audit-logs/audit-writer.ts` | Per-action field allowlist, string identifiers, `[REDACTED]`, requires the transaction session for state changes | 2 |
| `server/src/modules/auth/mail.ts`, `file-mail.ts` | Mail interface and the file adapter (07 §4 assigns them to `auth`) | 2 |
| `server/src/seeds/` and `server/scripts/db/` | Development administrator seed | 2 |
| `server/src/modules/auth/` | Services, routes, schemas, DTO | 3, 4 |
| `server/src/middlewares/` | `rate-limit.ts`, `csrf.ts`, `authenticate.ts`, `authorize.ts`, `no-store.ts` | 3 |
| `server/src/shared/` | Route access declaration | 3 |
| `server/src/modules/roles/authority.ts` | Pure authority functions of 11 §8 | 3 |

## 2. Application composition

- `createApp` receives already built authentication dependencies (configuration, password service, token services, mail sender, clock, rate-limit settings). It reads no environment variable and opens no connection. Tests build these from synthetic values.
- The production refusals (empty approved-blocklist list, rules-only, synthetic index, low cost, no mail transport) live in configuration parsing and startup, so tests of the production-mode application need no bypass (plan C2).
- Time is injected (`now: () => Date`) wherever expiry, grace, or cooldown is decided.

## 3. Environment variables

`APP_BASE_URL`, `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_HMAC_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, `BCRYPT_COST`, `PASSWORD_BLOCKLIST_MODE`, `PASSWORD_BLOCKLIST_PATH`, `MAIL_TRANSPORT`, `MAIL_OUTBOX_DIR`. No other new variable without a recorded reason.

- Development and test load the two secrets from `<database home>/secrets/<environment>.auth.env`, as the database credentials are loaded; variables already set win. Production reads the environment only.
- `MAIL_TRANSPORT=file` and the blocklist mode are explicit. No silent default.
- Token lifetimes are code constants.

## 4. Request order and limits (D1)

`request ID → logger → Helmet → CORS → no-store → IP rate limits (by path, before any body) → content-type check → JSON parsing → router: [CSRF and Origin] → [IP+email limit] → authentication → employee or session limit → authorization → validation → controller`.

- A route with its own row in 11 §11 uses its own IP limit. Every other unauthenticated outcome counts against the "other" IP limit: unmatched paths, `/health`, documentation, logout, and any request to a Bearer route that does not end with a verified token.
- Sign-in limits count only 400 and 401 responses (custom `requestWasSuccessful`; plan C6). Change-password counts every attempt.
- A signed token that ends without a verified usable session counts as "other" when the answer is a refusal (4xx), never on a server failure. Permanently ended sessions are remembered per instance (15 minutes, at most 10,000) so that repeats read nothing; only refusals come from this memory (added at gate G1).
- Keys use only verified identity (after the token or MAC check). IPv6 through `ipKeyGenerator`. Proxy headers are not trusted.
- Each application instance has its own stores.

## 5. Behaviour fixed here

| Topic | Rule |
|---|---|
| Route declaration | Every route is registered with its access (`public`, `cookie`, `authenticated`, or permission keys). A test walks the Express router and fails on an undeclared route |
| CSRF | Login, refresh, logout: `Origin` equal to the client origin **and** `X-BankManager-CSRF: 1`; else 403 `CSRF_REJECTED` |
| Sign-in | Same work for every credential failure: one bcrypt comparison (dummy hash when needed) and one audit write whose error is ignored (S4-5). Success is one transaction conditional on the employee `version` and status; a lost version claim re-reads and re-verifies a bounded number of times, then 409 `CONCURRENT_MODIFICATION` |
| Refresh | MAC verified before any database read; per-session limit after it. Exactly one conditional rotation wins. Failures never set or clear the cookie (OI-08 invariant). Reuse revocation and its audit entry are one transaction. An employee who is inactive or not activated receives nothing |
| Logout | Any authentic token; idempotent; `auth.logout` only when a session was revoked by this request; cookie always cleared |
| Access token errors | Expired but otherwise valid: `TOKEN_EXPIRED`. Missing or invalid: `UNAUTHENTICATED`. Session missing, revoked, expired, not belonging to `sub`, or employee not active and activated: `SESSION_REVOKED` |
| Forgot password (D2) | Answer 202 after validation; do the work afterwards, tracked so that shutdown waits (bounded) and tests can await it. Errors are logged without request data |
| Reset and activation | Unknown, expired, used, or wrong-purpose token and inactive employee: `INVALID_OR_EXPIRED_TOKEN`. The token is checked before the policy; a policy failure keeps it |
| Profile update | Strict schema; unchanged values write nothing and audit nothing; names recorded `{from, to}`, phone `[REDACTED]` |
| Policy refusal | 400 `PASSWORD_POLICY_VIOLATION` with one `details` entry for `newPassword` and a fixed message per reason; never the submitted value |
| Audit | One allowlist per action; identifiers as strings; `changes` is `null` when no field changed. Logout and reuse detection use entity `Session` with the session owner as actor, which keeps the link to the employee after TTL removal |
| Errors | `TransactionError` maps to 409 / 503; an unavailable database maps to 503 `SERVICE_UNAVAILABLE` |

## 6. Interim password wording (D4)

| Place | Text |
|---|---|
| Hint (AUTH-03, AUTH-04) | At least 15 characters and at most 72 bytes: about 72 Latin characters, or about 36 Arabic or Hebrew characters. Do not build the password only from the bank name or your email address, or by repeating a short pattern. No symbols or digits are required. |
| Refusal: context words | This password is built only from the bank name or your email address. Choose a different one. |
| Refusal: repetition | This password repeats a short pattern. Choose a different one. |
| Refusal: too short | Use at least 15 characters. |
| Refusal: too long | This password is too long: the limit is 72 bytes, and non-Latin characters use more than one. |

No text claims that common or breached passwords are refused.

D4 gives no wording for two further refusal reasons. Interim technical messages, to be reported to the owner as a deviation: NUL character "This password contains a character that is not allowed."; synthetic-index match (reachable only in tests) "Choose a different password."

## 7. Client

- Session provider holds the access token in memory only: states `restoring`, `signed-in`, `signed-out`, plus an unavailable restoration result that offers retry and never signs the user out falsely.
- One refresh on load; one in-flight refresh per tab; Web Locks across tabs; BroadcastChannel announces sign-in and sign-out (no tokens); at most two retries after `REFRESH_CONFLICT_RETRY`; auth calls are never auto-retried; one redirect on a definitive 401.
- One retry of a business request after `TOKEN_EXPIRED`. On 403, reload `/auth/me` (OI-20).
- Return paths: one leading `/`, no `//`, backslash, or control character, a known application route the employee may open (S4-4).
- User caches are cleared when a session ends or another employee signs in.
- `app/session-fixture.ts` leaves production code; it stays only for the development preview and showcase (S4-8).
- Shared components `AuthLayout` and `PasswordInput`; no new dependency.

## 8. Limits recorded for the report

In-memory limits and one instance; timing differences are reduced, not eliminated; a shared branch address can block a colleague's sign-in; no compromised-password screening (S4-9); no production mail transport.
