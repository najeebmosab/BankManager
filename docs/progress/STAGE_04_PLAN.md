# Stage 04 — Authentication and authorization: implementation plan

Status: **CLOSED on 2026-12-02** with the owner's approval after manual acceptance ([owner acceptance](../reports/STAGE_04_OWNER_ACCEPTANCE_REPORT.md)). Packages 0 to 8 are complete with the exceptions in the [closure report](../reports/STAGE_04_FINAL_CLOSURE_REPORT.md). D1 to D4 are [approved](STAGE_04_DECISION_REGISTER.md#owner-decisions-d1-to-d4). The [decisions](STAGE_04_DECISION_REGISTER.md) are approved except S4-9 (compromised-password source), which is deferred with an approved interim policy and blocks production deployment only. Where this plan and an approved specification differ, the specification wins and the difference goes to the owner.

## 1. Objective, scope, and sources

Secure identity, sessions, dynamic RBAC, and audit writing ([development plan](../specifications/12_DEVELOPMENT_PLAN.md#stage-04--authentication-and-authorization)).

| In scope | Out of scope |
|---|---|
| API-01 to API-08; session rotation; recovery; activation consumption and reissue; permission middleware; authority policy; audit writer; development mail adapter; development administrator seed; sign-in, forgot, and reset or activation pages; protected routes and permission gates; replacing the session fixture | Employee and role administration, including employee creation (05); business pages and data; profile and password **pages** (10; their APIs are built here); audit viewer (10); a session-list screen or endpoint (not among the 50 endpoints); financial behaviour; deployment; real email; multi-factor authentication |

Sources: [requirements](../specifications/03_REQUIREMENTS_AND_SCOPE.md) FR-AUTH-01 to 07, FR-RBAC-03; [business rules](../specifications/09_BUSINESS_RULES.md) BR-AUTH-01 to 10, BR-RBAC, BR-AUD, BR-CON-08, BR-EMP-08; [API contracts](../specifications/10_API_CONTRACTS.md#3-authentication); [security architecture](../specifications/11_SECURITY_ARCHITECTURE.md); [database design](../specifications/08_DATABASE_DESIGN.md#7-concurrency-coordination); [project structure](../specifications/07_PROJECT_STRUCTURE.md); [ADR-008](../decisions/ADR-008-dynamic-rbac.md), [ADR-009](../decisions/ADR-009-authentication-and-sessions.md), [ADR-010](../decisions/ADR-010-password-and-activation-policy.md); screens [AUTH-01](../design/page-specifications/AUTH-01-sign-in.md) to [AUTH-05](../design/page-specifications/AUTH-05-session-expired.md).

## 2. Prerequisites

| # | Prerequisite | State on 2026-11-30 |
|---|---|---|
| P1 | Isolated Node.js 24.22.3, enforced ([runtime report](../reports/STAGE_04A_RUNTIME_VERIFICATION.md)) | PASS |
| P2 | Local database credential rotation, development and test ([closure report](../reports/STAGE_04A_FINAL_CLOSURE_REPORT.md)) | PASS |
| P3 | Database suites on the new runtime: `npm run test:db`, `npm run test:e2e` | PASS |
| P4 | [Decisions](STAGE_04_DECISION_REGISTER.md) and their specification edits | PASS; S4-9 DEFERRED |
| P5 | [Dependencies](../reports/STAGE_04A_DEPENDENCY_PROPOSAL.md) installed; `npm ls` fixed | PASS |
| P6 | Check for a newer Node.js 24.x security release and dependency advisories on the start day | At start |
| P7 | This plan approved and a start instruction | OWNER_ACTION_REQUIRED |

Gate G0: P6 and P7 before any authentication code. S4-9 does not block local work: compromised-password screening is reported **NOT_TESTED** and the common-password part of BR-AUTH-06 **not met** in every Stage 04 report. Legacy credential remediation does not block local work; it blocks any push or publication.

## 3. Design basis

The design follows the [register](STAGE_04_DECISION_REGISTER.md). Browser and API share one origin through the Vite proxy (S4-1). No new endpoint, collection, or permission is planned.

## 4. Architecture

Access token: JWT, HS256, 15 minutes, secret of at least 32 random bytes, claims `sub sid iss aud iat exp jti`, no permissions, **memory only** in the browser. Refresh token: `sessionId.random256.MAC` in an `HttpOnly; SameSite=Strict; Path=/api/v1/auth` cookie (`Secure` over HTTPS; no `Domain`), stored as a hash only.

Each Bearer request: verify token → load session (not revoked, not expired) → load employee (active, activated) → load role permissions → authorize. Failures: `TOKEN_EXPIRED`, `UNAUTHENTICATED`, `SESSION_REVOKED`, `FORBIDDEN`.

### 4.1 Flows

| Flow | Behaviour | Transaction (08 §7) and audit |
|---|---|---|
| Employee activation | Hashed, single-use `activation` token (24 h) sets the first password; reissued through forgot-password; no automatic sign-in | As reset; `auth.account.activated` |
| Login (API-01) | Origin and CSRF header; NFC and 72-byte check; dummy hash for unknown email or no password; every failure is `INVALID_CREDENTIALS` | Employee conditional on status and the `version` read; `lastLoginAt`; revoke a presented session; insert session; `auth.login.succeeded` (`failed` recorded separately) |
| Remember Me | Absolute expiry 7 days, otherwise 24 hours with a browser-session cookie; never extended by rotation | `rememberMe` on the session |
| Refresh (API-03) | One conditional rotation. Previous token within 10 s: 409 `REFRESH_CONFLICT_RETRY`, nothing issued. Older or later reuse: revoke, 401 | Rotation atomic; reuse revocation audited in its transaction |
| Logout (API-02) | Any authentic token, current or superseded; idempotent; cookie cleared | Revoke that session; `auth.logout` |
| Me (API-04, 05) | Identity and permissions; own name and phone only; email and privileged fields rejected | `profile.updated` |
| Forgot (API-06) | Always the same 202 and comparable work; reset token (15 min), activation token, or nothing; 5-minute cooldown; token in the URL fragment | Employee conditional on email, status, `version`; `auth.password.reset_requested`; send after commit |
| Reset and activation (API-07) | Hashed, purpose-bound, single-use token; token checked, then policy; policy failure keeps the token | Consume, set password (an activation token also sets `activatedAt`, 08 §4.4), revoke all sessions; `auth.password.reset` or `auth.account.activated` |
| Change password (API-08) | Verify current; revoke all sessions; clear cookie | Conditional on `version`; remove pending token; `auth.password.changed` |

Password policy (BR-AUTH-06): at least 15 code points, at most 72 UTF-8 bytes after NFC, no NUL, no truncation, blocklist and context words, no composition rules.

### 4.2 Sessions and revocation

One document per sign-in. Revocation: logout, replacement at sign-in, password change or reset, deactivation (primitive here, endpoint in 05), reuse detection. Every use checks `revokedAt` and `expiresAt` independently of TTL removal.

### 4.3 RBAC and authorization

- Middleware: `authenticate`, then `requirePermissions(...)`; every route declares public, cookie, authenticated, or permission keys. A test fails on any undeclared route (T-SEC-08).
- Deny by default; permission keys only, never role names; permissions loaded per request (T-SEC-09).
- Authority policy (11 §8) as pure, tested functions ready for Stage 05; the protected-role and last-administrator rules are enforced in Stage 05.
- OI-27: no schema accepts `email` in self-service; credential fields never appear in responses or logs (T-SEC-27).

### 4.4 Web defenses

CSRF: Origin allowlist and `X-BankManager-CSRF: 1` on login, refresh, logout, plus `SameSite=Strict`. CORS single explicit origin. Existing Helmet policy; `Cache-Control: no-store` on auth and authenticated responses; HSTS only over HTTPS. Rate limits in two stages (per IP before authentication; per employee or session after verification), explicit proxy trust. Strict Zod objects; reject operator objects; `sanitizeFilter` stays on. Non-JSON bodies refused (S4-6). Logs redact authorization, cookies, passwords, tokens, and personal data.

## 5. Backend work

| Area | Content |
|---|---|
| Configuration | Validate Stage 04 variables at startup (finalize the provisional names in `.env.example`); refuse placeholders, short or identical secrets |
| Secrets tooling | Generate the two auth secrets outside the repository (S4-2) |
| `modules/auth` | Routes, schemas, service, password, token, session, and cookie units around the existing session model |
| Middleware | Authentication, authorization, CSRF, rate limits, content type |
| `modules/audit-logs` | Writer with per-action field allowlist (Q-09), string identifiers, `[REDACTED]` personal data; takes the transaction session |
| Mail | File adapter in `.local/mail-outbox`; starts only in explicit development or test, loopback URL, path inside `.local/`; tests use their own subfolder and never touch other `.local/` content |
| Seed | Development administrator (OI-18, S4-14); refused outside development and test |
| OpenAPI | API-01 to 08 from the validation schemas |

**Database:** the existing `employees`, `sessions` (TTL on `expiresAt`), `auditLogs`, and `roles` definitions are expected to suffice: **no schema or index change planned**. Any change goes through the collection definition, tests, and `docs/database/`, with approval. Every multi-document change uses `runInTransaction`, passes the session everywhere, and puts conditions in the update filter. Writes during development go only to the `127.0.0.1` project instances; destructive steps only on `bankmanager_test`.

## 6. Frontend work

Reuse the approved components and tokens; compare AUTH-01 to 05 at 390×844 and 1440×900; report every deviation. No new client dependency.

| Area | Content |
|---|---|
| New shared components | `AuthLayout`, `PasswordInput` with reveal |
| Pages | `/login`, `/forgot-password`, `/reset-password` (token read from the fragment, removed at once, sent in the body), all specified states |
| Session state | Provider holding the token in memory; states: restoring, signed in, signed out; one refresh on load; one in-flight refresh per tab; Web Locks and BroadcastChannel across tabs; at most two conflict retries; auth calls never auto-retried; one redirect on a definitive 401 (AUTH-05) |
| API client | Bearer header; credentials and CSRF header on auth routes; one retry after `TOKEN_EXPIRED` |
| Routing | Protected routes, permission gates, 403 and first permitted page; safe return paths (S4-4); clear user caches on session end |
| Shell | Replace `app/session-fixture.ts` with `/auth/me` in production code; real sign-out in the user menu; the fixture remains only in development preview and showcase (S4-8) |
| Bank name | The shell shows `bankName`; API-48 is Stage 10. Keep the product name until then and report it, unless the owner moves that read into this stage |
| Development proxy | Vite `/api` proxy (S4-1) |
| Error reporting | New codes (S4-7); no personal data in query keys; never report credentials or tokens |

## 7. Work packages

Sequential on this computer. Every package ends with type check, lint, format check, and its tests.

| # | Package | Depends on | Acceptance (exit) |
|---|---|---|---|
| 0 | Baseline: full regression including database suites, `bcrypt` cost benchmark, newer security releases and advisories | G0 | All suites pass; cost recorded |
| 1 | Configuration, secrets tooling, password policy and context rules (S4-10), blocklist source interface with rules-only mode and synthetic test index (S4-9 interim), cost enforcement (S4-13), token and cookie units (S4-12), content-type refusal (S4-6), proxy | 0 | T-SEC-04, 20 (unit); T-API-01 with the S4-6 cases; production refuses a low cost, rules-only mode, the synthetic index, and a missing source; development and test refuse a silent fallback; no secret printed |
| 2 | Audit writer, mail adapter, administrator seed | 1 | T-SEC-25, 26; seed repeatable; outbox only under `.local/` |
| 3 | Login, logout, refresh, sessions, authentication and authorization middleware, CSRF, rate limits | 2 | T-SEC-01, 02, 03, 05 to 09, 12, 21; T-CON-06 for deactivation; cases [R1 to R8](STAGE_04_DECISION_REGISTER.md#oi-08--refresh-grace-window-and-token-format) that apply (R5 and T-CON-06 complete in package 4) |
| 4 | Me, forgot, reset, activation, change password; OpenAPI | 3 | T-SEC-13 to 17, 19, 24, 27; T-CON-04, 06, 07; T-DOM-12 |
| 5 | **Gate G1: independent security review of the server**, fixes, re-test | 4 | No unresolved Critical or High finding |
| 6 | Client session, components, pages, protected routes, fixture replacement | 5 | Component tests; T-UI-04, 06 to 08, 11; existing client and browser tests pass |
| 7 | **Gate G2:** real integration end to end, multi-tab, visual comparison, accessibility checks | 6 | `test:e2e`; browser batches; T-SEC-07, 19; T-UI-01 to 03 |
| 8 | **Gate G3:** independent code, security, and QA reviews; fixes; documentation; test matrix; report | 7 | T-SEC-18, T-API-02; all §8 evidence recorded; **stop for owner approval** |

## 8. Testing and acceptance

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
- Acceptance criteria: AC-SEC-01, 07, 12; AC-SEC-03, 04 (Stage 04 share only); AC-SEC-02 and AC-FUN-01 PARTIAL while S4-9 is deferred; AC-FUN-03, 10, 12 and AC-UI-05 partial.

## 9. Independent review gates

Reviewers are read-only and do not edit files; the main agent verifies their claims.

| Gate | When | Focus | Pass condition |
|---|---|---|---|
| G0 | Before package 0 | Prerequisites | P6 done; P7 (approval and start instruction) recorded |
| G1 | Package 5 | Threat model, replay, enumeration and timing, CSRF, secrets, logs, mass assignment, transactions | No unresolved Critical or High |
| G2 | Package 7 | Real flows, design comparison, accessibility | Evidence recorded; deviations listed |
| G3 | Package 8 | Code, security, QA | No unresolved Critical or High; owner approval |

## 10. Risks

| Risk | Mitigation |
|---|---|
| Cookie lost through origin or host mismatch | S4-1; a browser test of restoration |
| Refresh races revoke valid sessions | Server table tests first; client coordination second |
| Timing reveals account existence | Dummy hash, comparable work; measured, with limits stated |
| Native `bcrypt` fails to load on Linux | Windows load verified; the CI binary is untested; fall back only with approval |
| No compromised-password source (S4-9): predictable long passwords pass in rules-only mode | Fail closed in production; no coverage claim; throttling limits online guessing; decide before any deployment |
| Existing browser tests depend on the open shell | S4-8; assertions are not weakened |
| 8 GB memory | One database, browser, or test process at a time |
| In-memory rate limits and single instance | Recorded limitation |
| One unexplained server test failure in Stage 03B | Capture the output of every run |

## 11. Constraints from the Stage 04A closure review

Binding for Stage 04; from the [authentication security review](../reports/STAGE_04A_FINAL_CLOSURE_REPORT.md#6-independent-review). None is implemented.

| ID | Package | Constraint |
|---|---|---|
| C1 | 6 | Ask the owner for interim password hint and refusal wording: the approved pages claim that common passwords are refused (AUTH-03, AUTH-04, PRF-02), which is false while S4-9 is deferred. Report the criterion as not met |
| C2 | 1 | Production refuses startup unconditionally while the approved-source list is empty. Setting both the mode and a path fails startup. Test production with a synthetic path, an empty file, rules-only, and nothing. Place the check so that existing production-app tests need no bypass |
| C3 | 4 | Forgot-password answers 202 identically (11 §7), with equalized timing (response floor or work after the response, with defined shutdown and test behaviour). Handling write conflicts and mail failure as 202 (logged safely) needs a stated exception in 10 §1.3: **owner decision D2**. Test it and record the remaining timing limit |
| C4 | 1, 3 | The approved order of [06 §3](../specifications/06_SYSTEM_ARCHITECTURE.md) (body parsing, then IP rate limit) applies. Under it, malformed, oversized, compressed, and non-JSON requests are refused before any limiter, so they are neither limited nor counted. Changing the order is **owner decision D1**; until then record this as a limit. State where the per-IP-and-email limiter and the CSRF check sit |
| C5 | 1 | Define the S4-6 scope: unmatched paths, `/health`, documentation routes, `application/json` parameters, and how a non-empty chunked body is detected |
| C6 | 3 | The sign-in limiter counts only 400 and 401, as S4-11 defines a failure (custom `requestWasSuccessful`; the library default counts every status from 400). Probe the default |
| C7 | 2 | Whether the seed refuses a further protected-role holder when one with another email exists is **owner decision D3** (recommended: refuse). Test the development role definition on the test database only |
| C8 | 1, 3 | Add probes for IPv6 grouping, zero clock tolerance, all required claims, and NUL bytes; check that the loaded session belongs to `sub` |
| C9 | 1 | T-SEC-20 proves rules and loader only; record compromised-password screening as NOT_TESTED. Add S4-6 cases under T-API-01 or T-SEC-14 |

Further limits to record in the Stage 04 report for the owner to accept: a user of the shared branch address can block a colleague's sign-in for 15 minutes, renewably; `__Secure-` does not stop a sibling subdomain or another localhost port setting a same-named cookie, so a dedicated host is required before deployment, or duplicate names must be refused (decided with deployment).

### Open owner decisions

All four were **approved** by the owner on 2026-11-30, as recommended.

| ID | Decision | Recommendation | Due |
|---|---|---|---|
| D1 | Move the IP rate limit before content-type check and body parsing (changes 06 §3) | Approve: otherwise refused bodies are never limited | Package 1 |
| D2 | Forgot-password answers 202 even on write conflict or mail failure (adds an exception to 10 §1.3) | Approve: keeps 11 §7 | Package 4 |
| D3 | Seed refuses a second protected-role holder under another email | Approve | Package 2 |
| D4 | Interim password wording while S4-9 is deferred (C1; changes approved design copy) | Describe only the length and context rules | Package 6 |

## 12. Owner actions

Before the start: approve this plan and give the start instruction; decide D1 to D4 when due. During: set the seed administrator variables in your own terminal. At the end: review the report; commit only on instruction. Before any deployment: decide S4-9 and complete the legacy credential remediation. Stage 05 does not start automatically.
