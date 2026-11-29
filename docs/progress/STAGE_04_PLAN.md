# Stage 04 — Authentication and authorization: implementation plan

Status: **PROPOSED. Not approved; nothing is implemented.** Prepared 2026-11-29. Approval of this plan, the [decisions](#3-decisions-needed-before-implementation), and a start instruction are required. Where this plan and an approved specification differ, the specification wins and the difference goes to the owner.

## 1. Objective, scope, and sources

Secure identity, sessions, dynamic RBAC, and audit writing ([development plan](../specifications/12_DEVELOPMENT_PLAN.md#stage-04--authentication-and-authorization)).

| In scope | Out of scope |
|---|---|
| API-01 to API-08; session rotation; recovery; activation consumption; permission middleware; authority policy; audit writer; development mail adapter; development administrator seed; sign-in, forgot, and reset or activation pages; protected routes and permission gates | Employee and role administration (05); business pages and data; profile and password pages (10; their APIs are built here); audit viewer (10); financial behaviour; deployment; real email; multi-factor authentication |

Sources: [requirements](../specifications/03_REQUIREMENTS_AND_SCOPE.md) FR-AUTH-01 to 07, FR-RBAC-03; [business rules](../specifications/09_BUSINESS_RULES.md) BR-AUTH-01 to 10, BR-RBAC, BR-AUD, BR-CON-08, BR-EMP-08; [API contracts](../specifications/10_API_CONTRACTS.md#3-authentication); [security architecture](../specifications/11_SECURITY_ARCHITECTURE.md); [database design](../specifications/08_DATABASE_DESIGN.md#7-concurrency-coordination); [project structure](../specifications/07_PROJECT_STRUCTURE.md); [ADR-008](../decisions/ADR-008-dynamic-rbac.md), [ADR-009](../decisions/ADR-009-authentication-and-sessions.md), [ADR-010](../decisions/ADR-010-password-and-activation-policy.md); screens [AUTH-01](../design/page-specifications/AUTH-01-sign-in.md) to [AUTH-05](../design/page-specifications/AUTH-05-session-expired.md).

## 2. Prerequisites

None of these was performed while preparing this plan.

### 2.1 Isolated, security-patched Node.js (owner approval to download)

Checked on 2026-11-29 against the official release index and security announcements: **v24.22.3** (2026-11-10, npm 11.19.1) is the newest 24.x release and a security release; no later 24.x release or announcement was listed. Windows archive `node-v24.22.3-win-x64.zip`, SHA-256 `e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f`, equal to the earlier record.

1. Check again for a newer 24.x security release on the start day.
2. Follow the [isolated runtime procedure](../reports/STAGE_01_CLOSURE_REPORT.md#6-project-isolated-runtime-recommendation): extract outside the repository, activate per terminal with a separate npm prefix; no global or PATH change.
3. Verify the checksum, `node -v`, `npm -v`, `where.exe node`, then `npm ci` and the full regression (type check, lint, format, tests, database tests, build, browser tests, audit).
4. Record versions. Gate: all pass before any authentication code.

### 2.2 Local database credential rotation (owner executes)

Run the [commands of the security checkpoint](../reports/FINAL_SECURITY_CHECKPOINT.md#2-secrets-folder-violation-and-rotation) in your own terminal with the server and tests stopped, then confirm "rotated and verified". Agents never open the secrets folder or a `.env` file. Gate: confirmation before `test:db`, `test:e2e`, seeding, or running the server against the database.

### 2.3 Other

Legacy credential remediation does not block local work; it blocks any push or publication.

## 3. Decisions needed before implementation

### 3.1 Open items due at Stage 04 (all PROPOSED)

Recommendation: approve each as written in the [register](../specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register).

| ID | Subject |
|---|---|
| OI-02 | Activation link lives 24 hours; reissue through forgot-password |
| OI-03 | Self-targeted role and status changes rejected; deactivation clears tokens |
| OI-08 | 10-second refresh grace window issuing nothing; MAC-protected refresh token |
| OI-09 | Rate limits and 5-minute link reissue cooldown |
| OI-13 | Local compromised-password list only |
| OI-18 | First administrator from a development seed with an environment-provided password |
| OI-20 | Role permission changes apply on the next request without revoking sessions |
| OI-23 | HS256; browser-session cookie without Remember Me; `__Secure-` production prefix; header `X-BankManager-CSRF`; bcrypt cost at least 12, about 250 ms; one sign-in failure response |

Also confirm for this stage: Q-09 (shape of audit `changes`) and Q-10 (page copy relying on OI-02, 09, 13, 23).

### 3.2 New dependencies (exact versions, licences, and audit proposed before installation)

| Need | Recommendation | Alternative | Note |
|---|---|---|---|
| Password hashing | `bcrypt` (native, off the event loop) | `bcryptjs` | bcrypt is fixed by ADR-010; verify the Windows prebuilt binary and review any install script |
| JWT | `jose` | `jsonwebtoken` | Algorithm, issuer, and audience pinned |
| Rate limiting | `express-rate-limit`, in memory | Small in-project limiter | Needs custom keys and two stages (11 §11); counters reset on restart |
| Cookie parsing | `cookie` | `cookie-parser` | Setting cookies uses Express |
| Common-password list | A versioned file in the repository | — | Source, size, and licence need approval |
| Mail, client | None | — | File adapter; React Hook Form, Zod, TanStack Query already installed |

### 3.3 Design choices the specifications leave open

| # | Question | Recommendation |
|---|---|---|
| S4-1 | How the browser reaches the API. The client defaults to `/api/v1`; a `localhost` page calling `127.0.0.1` would be cross-site and lose the `SameSite=Strict` cookie | Vite development proxy for `/api` to `127.0.0.1:3000` (same origin, preferred by 11 §10); keep the Origin allowlist `http://localhost:5173` |
| S4-2 | Where the JWT and refresh MAC secrets live locally | Generated by project tooling outside the repository, never printed, loaded like database credentials; production uses the environment only |
| S4-3 | Activation wording (AUTH-04 needs a purpose hint in the link, a proposed feature) | Use the neutral AUTH-03 wording |
| S4-4 | Destination after sign-in while business pages are placeholders | Intended internal route, else first permitted page, as specified; placeholders stay |
| S4-5 | Recording failed sign-ins (no state change, recorded separately, BR-AUD-01) | Separate write after the response decision; failure logged safely and never changes the response; no attempted email stored |
| S4-6 | Content types other than JSON on body routes (carried from Stage 02) | Refuse with 400 `VALIDATION_ERROR`; confirm the code against 10 §1.3 |
| S4-7 | Client-bug 4xx codes in error reporting | Report `ROUTE_NOT_FOUND`, `MALFORMED_REQUEST`, `CSRF_REJECTED` |
| S4-8 | Browser tests without a database. The current suite opens the shell without sign-in | Playwright network stubs for session responses in `tests/ui`; real flows in `test:e2e` against the test database |

A new endpoint, collection, or permission is not planned and would need separate approval.

## 4. Architecture

Access token: JWT, HS256, 15 minutes, secret of at least 32 random bytes, claims `sub sid iss aud iat exp jti`, no permissions, **memory only** in the browser. Refresh token: `sessionId.random256.MAC` in an `HttpOnly; SameSite=Strict; Path=/api/v1/auth` cookie (`Secure` over HTTPS; no `Domain`), stored as a hash only.

Each Bearer request: verify token → load session (not revoked, not expired) → load employee (active, activated) → load role permissions → authorize.

### 4.1 Flows

| Flow | Behaviour | Transaction (08 §7) and audit |
|---|---|---|
| Login (API-01) | Origin and CSRF header; NFC and 72-byte check; dummy hash for unknown email; every failure is `INVALID_CREDENTIALS` | Employee conditional on status and the `version` read; `lastLoginAt`; revoke a presented session; insert session; `auth.login.succeeded` (`failed` recorded separately) |
| Remember Me | Absolute expiry 7 days, otherwise 24 hours with a browser-session cookie; never extended by rotation | `rememberMe` on the session |
| Refresh (API-03) | One conditional rotation. Previous token within 10 s: 409 `REFRESH_CONFLICT_RETRY`, nothing issued. Older or later reuse: revoke, 401 | Rotation atomic; reuse revocation audited in its transaction |
| Logout (API-02) | Any authentic token, current or superseded; idempotent; cookie cleared | Revoke that session; `auth.logout` |
| Me (API-04, 05) | Identity and permissions; own name and phone only; email and privileged fields rejected | `profile.updated` |
| Forgot (API-06) | Always the same 202 and comparable work; reset token (15 min) or activation token (24 h) or nothing; 5-minute cooldown; token in the URL fragment | Employee conditional on email, status, `version`; audit; send after commit |
| Reset and activation (API-07) | Hashed, purpose-bound, single-use token; policy failure keeps the token; no automatic sign-in | Consume, set password, `activatedAt`, revoke all sessions; audit |
| Change password (API-08) | Verify current; revoke all sessions; clear cookie | Conditional on `version`; remove pending token; audit |

Password policy (BR-AUTH-06): at least 15 code points, at most 72 UTF-8 bytes after NFC, no NUL, no truncation, blocklist and context words, no composition rules.

### 4.2 RBAC and authorization

- Middleware: `authenticate`, then `requirePermissions(...)`; every route declares public, cookie, authenticated, or permission keys. A test fails on any undeclared route (T-SEC-08).
- Deny by default; permission keys only, never role names; permissions loaded per request (T-SEC-09).
- Authority policy (11 §8) as pure, tested functions ready for Stage 05; the protected role and last-administrator rules are enforced in Stage 05.
- OI-27: no schema accepts `email` in self-service; credential fields never appear in responses or logs (T-SEC-27).

### 4.3 Web defenses

CSRF: Origin allowlist and custom header on login, refresh, logout. CORS single explicit origin. Existing Helmet policy; `Cache-Control: no-store` on auth and authenticated responses; HSTS only over HTTPS. Rate limits in two stages (per IP before authentication; per employee or session after verification), with explicit proxy trust. Strict Zod objects; reject operator objects; `sanitizeFilter` stays on. Logs redact authorization, cookies, passwords, tokens, and personal data.

## 5. Backend work

| Area | Content |
|---|---|
| Configuration | Validate Stage 04 variables at startup (finalize the provisional names in `.env.example`); refuse placeholders, short or identical secrets |
| `modules/auth` | Routes, schemas, service, password, token, session, and cookie units around the existing session model |
| Middleware | Authentication, authorization, CSRF, rate limits |
| `modules/audit-logs` | Writer with field allowlist, string identifiers, `[REDACTED]` personal data; takes the transaction session |
| Mail | File adapter in `.local/mail-outbox`; starts only in explicit development or test, loopback URL, path inside `.local/`; tests use their own subfolder and never touch other `.local/` content |
| Seed | Development administrator only with `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` set by the owner and passing the policy; repeatable; refused outside development and test |
| OpenAPI | API-01 to 08 from the validation schemas |

### Database integration

Existing `employees`, `sessions` (with TTL on `expiresAt`), `auditLogs`, and `roles` definitions are expected to suffice: **no schema or index change planned**. Any change goes through the collection definition, tests, and `docs/database/`. Every multi-document change uses `runInTransaction`, passes the session everywhere, and puts conditions in the update filter. Writes during development go only to the `127.0.0.1` project instances; destructive steps only on `bankmanager_test`.

## 6. Frontend work

Reuse the approved components and tokens; compare AUTH-01 to 05 at 390×844 and 1440×900; report every deviation.

| Area | Content |
|---|---|
| New components | `AuthLayout`, `PasswordInput` with reveal |
| Pages | `/login`, `/forgot-password`, `/reset-password` (token read from the fragment, removed at once, sent in the body), all specified states |
| Session | Provider holding the token in memory; one refresh on load; one in-flight refresh per tab; Web Locks and BroadcastChannel across tabs; at most two conflict retries; auth calls never auto-retried; one redirect on a definitive 401 (AUTH-05) |
| API client | Bearer header; credentials for auth routes and the CSRF header; one retry after `TOKEN_EXPIRED` |
| Routing | Protected routes, permission gates, 403 and first permitted page; internal return paths only; clear user caches on session end |
| Shell | Replace `app/session-fixture.ts` with `/auth/me`; real sign-out in the user menu |
| Error reporting | New codes in the allowlist; no personal data in query keys; never report credentials or tokens |

## 7. Work packages

One at a time on this computer; each ends with type check, lint, format, and its tests.

| # | Package | Depends on | Exit |
|---|---|---|---|
| 0 | Runtime, rotation confirmation, dependency approval and installation, regression | §2, §3 | Baseline passes |
| 1 | Configuration, secrets tooling, password and token units | 0 | T-SEC-04, 20 units |
| 2 | Audit writer, mail adapter, administrator seed | 1 | T-SEC-25, 26 |
| 3 | Login, logout, refresh, sessions, middleware, CSRF, rate limits | 2 | Session tests |
| 4 | Me, forgot, reset, activation, change password | 3 | Recovery tests |
| 5 | **Independent security review of the server**, fixes, re-test | 4 | No Critical or High |
| 6 | Client session, pages, protected routes | 5 | Component and UI tests |
| 7 | End-to-end tests, visual comparison, accessibility checks | 6 | `test:e2e`, UI batches |
| 8 | Independent code, security, and QA reviews; fixes; documentation; report | 7 | Gate |

## 8. Testing

Evidence is recorded per test ID in a Stage 04 test matrix; anything not run is `NOT_TESTED`.

| Level | Coverage |
|---|---|
| Unit | Password policy and byte limits, token and MAC, JWT validation, cookie attributes, authority functions, environment refusal, redaction |
| Integration (real replica set) | T-SEC-01 to 09, 12 to 17, 19 to 21, 24 to 27; T-CON-04, 06, 07; T-DOM-12; T-API-01, 02 |
| Component | Auth forms and states, session provider, refresh coordination, gates; T-UI-04, 06 to 08, 11 |
| End to end and browser | Sign-in, reload restoration, multi-tab refresh, sign-out, recovery and activation through the file outbox, session expiry; T-SEC-07, 19; T-UI-01 to 03, 11 |
| Scan and audit | T-SEC-18, dependency audit and signatures |

- Stage 05 shares: T-SEC-02, 09, 19, 24, 27 and T-CON-07 are tested here for surfaces that exist (fixtures where administration endpoints do not) and completed in Stage 05. T-SEC-10, 11 are Stage 05; T-SEC-22 is Stages 07 and 08.
- The development plan's Stage 04 list omits T-SEC-27 while the catalog assigns it to Stage 04; the catalog rule applies.
- Time is injected for expiry tests; concurrency tests run real parallel requests.
- Acceptance: AC-SEC-01 to 04, 07, 12; AC-FUN-01; AC-FUN-03, 10, 12 and AC-UI-05 partial.

## 9. Reviews

| Review | When | Focus |
|---|---|---|
| Security (independent, read-only) | Packages 5 and 8 | Threat model §1, replay, enumeration and timing, CSRF, secrets, logs, mass assignment |
| Code (independent, read-only) | Package 8 | Transactions, conditions in filters, error handling, scope |
| QA and accessibility | Package 8 | Test evidence against IDs, pages against the design |

No unresolved Critical or High finding at the gate.

## 10. Risks

| Risk | Mitigation |
|---|---|
| Cookie lost through origin or host mismatch | S4-1; a browser test of restoration |
| Refresh races revoke valid sessions | Server table tests first; client coordination second |
| Timing reveals account existence | Dummy hash, comparable work; measured, with limits stated |
| Native bcrypt fails to install | Check in package 0; fall back only with approval |
| Existing 472 browser tests depend on the open shell | S4-8 in package 6; assertions are not weakened |
| 8 GB memory | One database, browser, or test process at a time |
| In-memory rate limits and single instance | Recorded limitation |

## 11. Gate and owner actions

Before the start: approve this plan; §3 decisions; runtime download (§2.1); rotate credentials (§2.2). During: set the seed administrator variables yourself. At the end: report, stop, and wait for approval; commit only when instructed. Stage 05 does not start automatically.
