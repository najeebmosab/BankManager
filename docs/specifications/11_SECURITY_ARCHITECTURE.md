# 11 — Security Architecture

Status: **APPROVED** controls; a parameter is **PROPOSED** only where it cites an item still PROPOSED in the [register](03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register). Stage 01 implements only HTTP headers, CORS, the body limit, startup validation of its own variables, safe error handling, and development file-serving restrictions ([report](../reports/STAGE_01_REPORT.md#15-security-and-dependency-audit-results)). Stage 02 adds the database controls described in [database 07](../database/07_DATABASE_SECURITY.md). Stage 04 implements the authentication, session, password, recovery, CSRF, rate-limit, and audit controls of the authentication endpoints; what was and was not verified is in the [Stage 04 security review](../reports/STAGE_04_SECURITY_REVIEW.md) and [test matrix](../reports/STAGE_04_TEST_MATRIX.md). Compromised-password screening is not provided (S4-9 **DEFERRED**). Controls of later stages are not implemented and **NOT_TESTED**.

## 1. Threat model

Assets: money integrity (simulated), customer and employee personal data (synthetic), credentials and sessions, authority configuration, audit trail, repository secrets.

| Threat | Examples | Primary controls |
|---|---|---|
| Unauthenticated attacker | Credential stuffing, enumeration, injection | Rate limits, generic errors, validation, no public data routes |
| Low-privilege insider | Escalation, account takeover, unauthorized transfers | RBAC, authority policy, self-operation limits, audit |
| Token theft | XSS, replayed refresh token | CSP, memory-only access token, HttpOnly cookie, rotation, revocation |
| Cross-site attacker | CSRF, login CSRF | SameSite, Origin check, custom header, Bearer for business APIs |
| Concurrency abuse | Double spending, duplicate submission, admin races | Transactions, conditional updates, idempotency, guard writes |
| Tampering | Mass assignment, balance edits | Strict schemas, allowlists, no mutation routes |
| Information disclosure | Hashes, internal errors, logs | DTOs, redaction, central errors |
| Supply chain and secrets | Committed env files, vulnerable packages | Ignore rules, scanning, lockfile, dependency review |

Out of scope for this version: multi-factor authentication, hardware keys, WAF, SIEM, and database-level encryption management. These are limitations, not claims of safety. A database administrator can alter audit records; tamper-evident storage is not provided.

## 2. Trust boundaries

```mermaid
flowchart LR
  subgraph U["Untrusted"]
    B[Browser and client code]
    X[Other origins]
  end
  subgraph T["Trusted server boundary"]
    API[Express API: validate, authenticate, authorize]
    SVC[Services]
    MAIL[Dev mail outbox, local only]
  end
  subgraph D["Data boundary"]
    DB[(MongoDB)]
  end
  B -- "HTTPS: Bearer / HttpOnly cookie" --> API
  X -. "blocked: CORS, Origin, SameSite" .-> API
  API --> SVC --> DB
  SVC --> MAIL
```

## 3. Authentication lifecycle

Login → access token + session → renewal through refresh → logout or revocation. Restoration after reload calls refresh once. Forgot, reset, activation, and change-password follow §6–7. `GET /auth/me` supplies current permissions. No infinite refresh loop: auth endpoints are never auto-retried through the refresh interceptor, and a definitive 401 ends the session once.

### Access tokens
JWT, 15 minutes, algorithm pinned (HS256, OI-23), secret of at least 32 random bytes. Claims `sub`, `sid`, `iss`, `aud`, `iat`, `exp`, `jti`; no permissions inside. Held only in memory. Verification pins the algorithm list to HS256, checks `iss` and `aud` (development defaults `bankmanager-api` and `bankmanager-client`; required in production), requires every listed claim, and allows no clock tolerance (S4-12). Each request validates the token, then loads the session (not revoked, not expired), the employee (active and activated), and the role's permissions.

## 4. Session lifecycle and refresh rotation

- Absolute expiry: 24 hours, or 7 days with Remember Me; rotation never extends it. Without Remember Me the cookie is a browser-session cookie (OI-23).
- Token format (OI-08): `sessionId.random(256 bit).MAC`, MAC with a dedicated secret. Forged or altered tokens are rejected without touching sessions, so knowing a session ID cannot revoke it. Only a hash of the token is stored.
- Rotation is a single conditional update: match session ID, current hash, not revoked, not expired; set new hash, keep previous hash and rotation time.

| Presented token (valid MAC) | Result |
|---|---|
| Current | Rotate; new credentials |
| Immediately previous, ≤10 s after rotation | 409 `REFRESH_CONFLICT_RETRY`; **nothing issued**, nothing revoked |
| Immediately previous, later; or any older | Revoke session, 401 `REFRESH_REUSE_DETECTED`, audit |
| Session revoked or expired | 401 |

**Client coordination** (Web Locks, with BroadcastChannel where useful) lets one tab refresh while others wait, and one in-flight promise per tab deduplicates requests. This is an availability measure only; the server table above is the security boundary and holds without it.

**Security implication of the grace window:** within 10 seconds a replay of the immediately previous token is not treated as theft, so detection is delayed to the next later use. It never yields a credential. If a thief rotated first, the victim's later attempt revokes the family.

**Network interruption:** if the rotation response is lost, the client still holds the previous token; it receives no credentials and, after at most two short retries or once the window passes, must sign in again. This fail-closed behavior is accepted. Re-issuing the lost token is deliberately not offered, because it would give a replayed token valid credentials.

Revocation triggers: logout, replacement at sign-in, password change or reset, deactivation, reuse detection. Logout accepts any authentic token, current or superseded, so a victim whose token was rotated by someone else still ends that session. Sign-in is ordered against revocation through the employee document (BR-CON-08).

## 5. Cookie security

`HttpOnly`; `Secure` in HTTPS environments (required in any deployment; omitted only for explicit loopback HTTP in development or test); `SameSite=Strict`; `Path=/api/v1/auth`; no `Domain`. The name is `bm_refresh`, in production `__Secure-bm_refresh` (OI-23, S4-12). With Remember Me, `Max-Age` equals the remaining absolute lifetime. Cleared with identical attributes. Local development over `http://localhost` is verified in Stage 04.

## 6. Password security and employee activation

- Policy: BR-AUTH-06. bcrypt reads at most 72 bytes, so the limit is enforced explicitly after NFC normalization: about 72 Latin characters, about 36 Arabic or Hebrew characters, 24 three-byte or 18 four-byte characters. Support for all 64-character Unicode passwords is **not** claimed. Broadening it requires an ADR and approval.
- Login with an over-long password fails generically; it is never truncated.
- Blocking (OI-13): a local versioned list of common passwords plus context words and trivial repetitions. No password, hash, or prefix leaves the server; no external breach service; coverage of compromised passwords is therefore limited.
- Context and repetition rules (S4-10), applied to the NFC, lower-cased password **as a whole**, with no substring, composition, or sequence rules. Context tokens are `BankManager`, the configured bank name and each of its words, and the email local part and each of its parts split at non-letters; each is reduced to letters and kept when it has four or more. A password is refused when its letters are non-empty and consist entirely of a sequence of tokens, or when one unit of one to four code points repeats through all of it (a partial last unit included).
- Compromised-password source (S4-9): **DEFERRED** by the owner on 2026-11-30. No list is approved or acquired, so protection against breached passwords is **not** provided and must not be claimed. Until a source is approved:
  - Production fails closed: startup is refused without a verified, approved blocklist source. None exists: the list of approved sources, fixed in code by digest, is empty, so no variable or file can satisfy the check (`PASSWORD_BLOCKLIST_PATH` alone never does). A production start is impossible by design, and **no production deployment may be approved** while this is open.
  - Development and test may select `PASSWORD_BLOCKLIST_MODE=rules-only` explicitly (the context and repetition rules only). There is no silent fallback: without that explicit mode or a configured index, startup fails. The mode is logged and refused when `NODE_ENV=production`.
  - Automated tests of list screening use a small synthetic index of invented values. It proves behaviour, not coverage, and is refused in production.
  - A read failure of a configured source refuses the password operation with 503 `SERVICE_UNAVAILABLE`.
- Work factor: benchmark in Stage 04 on the target machine; target about 250 ms and no lower than cost 12 (OI-23). The one exception: `BCRYPT_COST` accepts 4 to 15 only when `NODE_ENV=test`, and 12 to 15 in development and production, enforced by configuration validation and again by the password service (S4-13). A cost change after accounts exist needs an owner decision, because stored hashes keep their old cost.
- A dummy hash comparison equalizes timing for unknown emails.

**Activation:** employee creation stores a hashed 256-bit token with purpose `activation` and expiry (24 h, OI-02). The link opens the reset page. No default or emailed password; no sign-in before completion.

## 7. Password recovery

Forgot-password always answers 202 identically and does comparable work. For an active, activated employee it issues a `password_reset` token (15 minutes); for a pending one, a new `activation` token; for inactive or unknown, nothing. A new token replaces the old, but none is issued within 5 minutes of the previous one, which limits suppression of delivered links (OI-09). Issuance and password change follow [08 §7](08_DATABASE_DESIGN.md#7-concurrency-coordination); password change also removes any pending token. Consumption is atomic and single-use (BR-AUTH-08) and revokes all sessions. Links carry the token in the URL fragment so it is not sent in server logs or referrers; the client posts it in the body. Reset URLs are never logged.

**Development mail:** file adapter writing to `.local/mail-outbox` (Git-ignored, not served over HTTP, user-only access where the OS permits), enabled only by explicit configuration. It starts only when `NODE_ENV` is explicitly `development` or `test`, the application URL is loopback, and the outbox resolves inside `.local/`; anything else fails startup. No real email is sent.

## 8. Dynamic RBAC and escalation prevention

Deny by default; every route declares its requirement ([10 §14](10_API_CONTRACTS.md#14-endpoint-to-permission-matrix)); a test fails for any undeclared route. No role-name checks.

Let `A` be the actor's permission set.

| Operation | Must hold |
|---|---|
| Create employee | `role ⊆ A`; protected role only by a holder |
| Edit, activate, deactivate employee | `target ⊆ A`; protected target only by a holder; not self for status; email never |
| Assign role | `target current ⊆ A`, `new ⊆ A`, not self |
| Create role | `new ⊆ A` |
| Edit role | `current ⊆ A`, `new ⊆ A`, not protected |
| Delete role | `current ⊆ A`, unassigned, not protected |

All are evaluated inside the transaction after taking the administration guard ([08 §7](08_DATABASE_DESIGN.md#7-concurrency-coordination)). Peers with equal permissions may administer each other (OI-26, approved 2026-12-03); every other restriction still applies. Identity and recovery protection (OI-27): no application API changes a sign-in email. Self-service accepts name and phone only.

This closes, by design, the takeover path in which an actor redirects another employee's email and then uses password recovery. It is **not verified at runtime** until the employee and authentication endpoints exist (T-SEC-27). The database does not enforce it: a direct database writer with update privileges could change an email, so no endpoint may accept the field. A verified email-change process needs separate approval.

## 9. Last administrator protection

BR-RBAC-06. Enforced server-side under the guard, counting only active, activated holders of the protected role, so two simultaneous deactivations cannot both succeed. Bootstrap: OI-18. The development seed refuses to create a protected-role holder when one with another email already exists (owner decision D3, Stage 04).

## 10. CSRF, CORS, and headers

- Cookie-authenticated and session-creating routes (login, refresh, logout) require an allowlisted `Origin` (reject missing or foreign) and a custom header `X-BankManager-CSRF: 1` (OI-23), in addition to `SameSite=Strict`.
- The other unauthenticated routes that change state (forgot password, reset password) require the same `Origin`, without the custom header (finding M-1, owner decision of 2026-12-01).
- A request that the browser marks as coming from another site (`Sec-Fetch-Site` `cross-site` or `same-site`), or that has a foreign `Origin` and no such header, is refused on every path unless its `Origin` is the client origin (M-1). Both refusals answer 403 `CSRF_REJECTED`, before any body is read.
- Business APIs authenticate only by Bearer header.
- CORS: explicit origin allowlist, credentials only for it, never wildcard or reflected origins. Same-origin deployment preferred.
- Helmet; Content Security Policy without inline script or third-party origins (Swagger UI exceptions scoped to its route); HSTS in HTTPS deployments; `Cache-Control: no-store` on authenticated and auth responses; `Referrer-Policy: no-referrer`.

### Development servers

The Vite development server serves files only from the client workspace and the shared `node_modules`, and denies environment files, key material, `.git/`, `.local/`, and the workspace links under `node_modules/@bankmanager/`, which would otherwise expose server files. This protects the future mail outbox (§7). Both development servers listen on local addresses by default.

## 11. Rate limiting

**APPROVED** (OI-09), in memory, single instance, so counters reset on restart:

| Target | Limit per 15 minutes |
|---|---|
| Failed login per IP + email | 5 |
| Failed login per IP | 100 |
| Forgot password per email and IP / per IP | 3 / 30 |
| Reset password per IP | 50 |
| Change password per employee | 5 |
| Refresh per session / per IP | 60 / 1000 |
| Logout per IP | 300 |
| Expired access token (genuine signature) per IP | 1000 |
| Authenticated API per employee | 1000 |
| Other unauthenticated requests per IP (routes without their own row) | 300 |

The branch may share one network address, so authenticated traffic is limited per employee, not per IP. Limits run in two stages: per-IP limits before authentication for the public and cookie routes, then per-employee or per-session limits only after the access token or refresh-token MAC is verified; unverified claims are never used as keys. Requests with a missing or invalid token count against the "other unauthenticated" IP limit. A genuine access token that has only expired counts against its own limit, so that other refusals cannot block the renewal it leads to; sign-out also has its own limit (review findings R1-1, 2026-12-01).

Counting (S4-11): a failed sign-in is a 400 or 401 response; successes and 5xx responses do not count, and a request in flight counts until it succeeds. Change-password counts every attempt. The email key is the SHA-256 of the normalized email combined with the address; IPv6 addresses are grouped. A refusal is 429 `RATE_LIMITED` in the standard envelope.

Requests of other websites (M-1): the two refusals of §10 happen before every limit and are not counted, so a page opened in a branch cannot use up the limits of its shared address. Where a browser sends no fetch metadata (an old browser, or plain HTTP to a host other than the local machine), a request with a foreign `Origin` is refused the same way; such a browser can still be made to send requests without an `Origin` (for example an image `GET`) that count against the "other" limit, which sign-in, renewal, sign-out, and recovery do not use. Accepted effect: following a link on another site to the API documentation or the health route is refused; opening the address directly works. A client that is not a browser can set both headers and is counted like any other.

Per-email limits answer without revealing existence. Proxy trust is configured explicitly. No permanent account lockout.

## 12. Injection and input handling

In development and test the API server accepts only a loopback `HOST` (`127.0.0.1`, `::1`, `localhost`).

JSON request bodies are limited to 100 KB (102,400 bytes) on every route (OI-24). Compressed request bodies are refused, so request data never reaches a decompressor. On the JSON API, a request with a non-empty body whose content type is not `application/json` is refused with 400 `MALFORMED_REQUEST` (S4-6): it is neither parsed nor silently ignored. A request without a body needs no content type. No file upload exists.

Zod validation of body, query, params, and headers; strict objects; ObjectId and enum checks; reject non-string values where strings are expected (blocks operator objects); Mongoose `sanitizeFilter` and `strictQuery`, with server-built query operators (for example conditional balance and expiry filters) explicitly marked through `mongoose.trusted()` and covered by tests, never by disabling the protection; no `$where`; escaped search input; allowlisted sort fields; services build update documents from named fields only.

## 13. Sensitive data handling

Explicit response DTOs; sensitive schema fields excluded by default; logs redact authorization headers, cookies, passwords, tokens, idempotency keys, and personal data; request bodies and query strings are not logged; central error handler returns stable codes with a request ID. Environment variables are validated at startup: `NODE_ENV` is required with no default; unreplaced `<...>` placeholders, short secrets, and identical signing and MAC secrets are rejected. Secrets live only in untracked files or deployment secret stores.

## 14. Financial security

Permission per operation; integer limits; atomic transactions with conditional updates; idempotency; immutable ledger; no balance-edit route; startup refuses financial operation without transaction support; reconciliation tests.

## 15. Audit requirements

BR-AUD-01 to 06. Security events are auditable without secrets.

## 16. Security testing

T-SEC-01 to T-SEC-26 and the concurrency suite, including T-CON-06 and T-CON-07, ([13 §2](13_ACCEPTANCE_CRITERIA.md#2-test-catalog)), independent security review in Stages 04, 05, 08, and 11, dependency audit from Stage 01, secret scanning before every publication.

## 17. Deployment security requirements (later phase)

HTTPS only; same-origin preferred; fresh secrets unique per environment; least-privilege database user and network allowlist; no development seed, mail adapter, or known administrator credentials; API docs disabled or protected; log retention and access controlled; publication blocked until legacy remediation is confirmed.

## 18. Legacy credential incident

Historical credentials are treated as compromised; remediation is **OWNER_ACTION_REQUIRED** and unresolved. See [02 §7](02_LEGACY_PROJECT_AUDIT.md#7-security-findings-sanitized).
