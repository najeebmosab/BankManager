# Stage 04 — decision register

Prepared 2026-11-29. **Final owner decisions recorded on 2026-11-30** (Stage 04A closure instruction). **No authentication feature is implemented.**

| Entries | State |
|---|---|
| OI-02, 03, 08, 09, 13, 18, 20, 23; Q-09, Q-10 | **APPROVED** (final, 2026-11-30) |
| S4-1 to S4-8 | **APPROVED** (final, 2026-11-30); S4-6 as stated below |
| S4-10 to S4-14 | **APPROVED** (2026-11-30, in their final form revised after the security review) |
| S4-9, compromised-password source | **DEFERRED** by the owner on 2026-11-30, with an [approved interim policy](#s4-9--blocklist-source-and-format). Blocks production deployment; does not block local development |

These are explicit final owner decisions, the highest level of [instruction precedence](../../CLAUDE.md#instruction-precedence). Approval records a decision; it does not mean that the behaviour is implemented or tested.

## Differences from approved specification texts

| Decision | Earlier specification text | Resolution on 2026-11-30 |
|---|---|---|
| S4-6: refuse a non-empty body that is not JSON | 11 §12: "Other content types are not parsed" (not refused) | Settled by the owner's final decision; 11 §12 and 10 §1 updated |
| S4-13: a cost below 12 only when `NODE_ENV=test` | 11 §6: "no lower than cost 12" | Settled by the owner's approval; 11 §6 updated |
| S4-9 deferred | 11 §6 and BR-AUTH-06 require a common-password list | Exception recorded in 11 §6, BR-AUTH-06, OI-13, and ADR-010: the requirement stays and is **not met** yet |

Abbreviations: FE frontend, BE backend, DB database. In every entry, "Current" and "Recommendation" are the texts as they stood before approval; the recommendation is the approved decision, except S4-9. Approved variable names are not yet read by any code.

## Owner's additional requirements (2026-11-29)

| Requirement | Where it is defined |
|---|---|
| A replayed refresh token never receives credentials; concurrency, replay, revocation, and session isolation are tested | [OI-08](#oi-08--refresh-grace-window-and-token-format) |
| No default password and no production backdoor for the first administrator | [OI-18](#oi-18--first-administrator), [S4-14](#s4-14--administrator-seed-record) |
| Hashing cost at least 12 outside isolated tests, enforced and regression-tested | [S4-13](#s4-13--bcrypt-cost) |
| A legally usable, documented blocklist with meaningful coverage; no unresolved licensing; hashing does not resolve licensing | [S4-9](#s4-9--blocklist-source-and-format) |
| No user password is sent to an external service | [S4-9](#s4-9--blocklist-source-and-format) |
| No silent change of approved business rules | [Reconciliation](#specification-reconciliation) |

## Summary

| ID | Subject | Decision or recommendation | State |
|---|---|---|---|
| OI-02 | Activation link lifetime | 24 hours; reissue through forgot-password | APPROVED |
| OI-03 | Self-targeted admin changes | Reject; deactivation clears tokens | APPROVED |
| OI-08 | Refresh grace and token format | 10 s, nothing issued; HMAC-protected token | APPROVED |
| OI-09 | Rate limits and cooldown | Table of 11 §11; cooldown 5 minutes | APPROVED |
| OI-13 | Compromised-password blocking | Local screening only; source and matching are S4-9, S4-10 | APPROVED |
| OI-18 | First administrator | Development seed, environment-provided password | APPROVED |
| OI-20 | Permission changes | Next request, no session revocation | APPROVED |
| OI-23 | Authentication parameters | As written | APPROVED |
| Q-09 | Audit `changes` shape | Per-field `{from, to}` or `[REDACTED]`; `null` if none | APPROVED |
| Q-10 | Copy relying on open items | Confirmed by approving OI-02, 09, 13, 23 | APPROVED |
| S4-1 | Browser to API | Same origin through the Vite proxy | APPROVED |
| S4-2 | Local auth secrets | Generated outside the repository | APPROVED |
| S4-3 | Activation wording | Neutral AUTH-03 wording | APPROVED |
| S4-4 | Destination after sign-in | Safe intended route, else first permitted page | APPROVED |
| S4-5 | Failed sign-in audit | Separate write; never changes the response | APPROVED |
| S4-6 | Non-JSON request bodies | Refuse a non-empty non-JSON body with 400 `MALFORMED_REQUEST` | APPROVED |
| S4-7 | Client-bug error reporting | Report three codes | APPROVED |
| S4-8 | Browser tests without a database | Network stubs in `tests/ui`; real flows in `test:e2e` | APPROVED |
| S4-9 | Blocklist source and format | Source deferred; rules-only in development and test; production fails closed | DEFERRED |
| S4-10 | Context words and repetitions | Whole-password matching | APPROVED |
| S4-11 | Rate-limit counting | Count 400 and 401 as sign-in failures | APPROVED |
| S4-12 | Cookie name and JWT validation | Fixed names and checks | APPROVED |
| S4-13 | bcrypt cost in tests | Floor 12 enforced; lower only when `NODE_ENV=test` | APPROVED |
| S4-14 | Administrator seed record | Synthetic profile, one audit entry, application database user | APPROVED |

## Specification reconciliation

Applied on 2026-11-30 as part of the Stage 04A closure. Documentation only.

| Document | Edit | From |
|---|---|---|
| [03 open items](../specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register) | OI-02, 03, 08, 09, 13, 18, 20, 23 APPROVED; development proxy part of OI-25 | Approval |
| [06](../specifications/06_SYSTEM_ARCHITECTURE.md) | Development proxy approved | S4-1 |
| [09](../specifications/09_BUSINESS_RULES.md) | BR-AUTH-06: password list deferred | S4-9 |
| [11 §3, §5](../specifications/11_SECURITY_ARCHITECTURE.md#3-authentication-lifecycle) | Token and cookie checks | S4-12 |
| [11 §6](../specifications/11_SECURITY_ARCHITECTURE.md#6-password-security-and-employee-activation) | Context rules; interim blocklist policy; test-only cost exception | S4-9, S4-10, S4-13 |
| [11 §11](../specifications/11_SECURITY_ARCHITECTURE.md#11-rate-limiting) | "PROPOSED" removed; counting rules | OI-09, S4-11 |
| [11 §12](../specifications/11_SECURITY_ARCHITECTURE.md#12-injection-and-input-handling), [10 §1](../specifications/10_API_CONTRACTS.md#1-conventions) | Non-JSON bodies refused | S4-6 |
| [ADR-008](../decisions/ADR-008-dynamic-rbac.md), [ADR-009](../decisions/ADR-009-authentication-and-sessions.md), [ADR-010](../decisions/ADR-010-password-and-activation-policy.md) | Status lines (OI-26 stays PROPOSED) | Approval |
| [Design approval status](../design/DESIGN_APPROVAL_STATUS.md) | Q-09 and Q-10 resolved | Approval |
| `.env.example` | Approved Stage 04 variable names; no default secret or password | S4-2, S4-9, S4-12, OI-18 |

## Open items

### OI-02 — Activation link lifetime and reissue

- **Current:** 24 hours; an expired link is reissued by the employee through forgot-password; no new endpoint ([03](../specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register), [11 §6](../specifications/11_SECURITY_ARCHITECTURE.md#6-password-security-and-employee-activation)).
- **Recommendation:** approve as written.
- **Security:** limits the life of a mailed secret. The token is 256-bit, stored hashed, purpose-bound, single-use. No administrator ever sees it. Reissue reveals nothing because forgot-password always answers the same.
- **Alternatives:** 72 hours (fewer expiries, longer exposure); 1 hour (frequent expiry for a new employee); an administrator "resend" endpoint (new endpoint outside the approved 50, and a new abuse surface).
- **Impact:** FE copy only. BE: constant, issuance, consumption. DB: existing `credentialToken`. Tests: T-SEC-19, T-CON-07. Employee creation itself is Stage 05; Stage 04 tests use fixtures.

### OI-03 — Self-targeted administration and deactivation

- **Current:** administrative endpoints reject self-targeted role and status changes; deactivation clears tokens; the email part is superseded by OI-27.
- **Recommendation:** approve as written.
- **Security:** blocks self-escalation and accidental self-lockout; removes pending credentials of a deactivated employee.
- **Alternatives:** allow self-deactivation (can remove the last administrator, adds cases); allow self role change within own permissions (harder to audit).
- **Impact:** Stage 04 builds the pure authority functions and refuses token consumption for inactive employees; endpoints and pages are Stage 05. DB: none. Tests: T-SEC-24 (authority functions), T-SEC-02.
- **Not covered:** Q-03 (own name and phone through the administrative API) stays due in Stage 05.

### OI-08 — Refresh grace window and token format

- **Current:** 10-second window that issues nothing; token `sessionId.random(256 bit).MAC`; later reuse revokes the session ([11 §4](../specifications/11_SECURITY_ARCHITECTURE.md#4-session-lifecycle-and-refresh-rotation)).
- **Recommendation:** approve, fixing these details: HMAC-SHA-256 with a dedicated secret over `sessionId.random`; base64url encoding; constant-time comparison (`crypto.timingSafeEqual`) before any database read; stored value is SHA-256 of the whole token. An authentic token that matches neither the current nor the previous hash is "older" and revokes the session.
- **Security:** a forged token cannot revoke a session. Inside the window a replay is not treated as theft, so detection waits for the next later use; no credential is ever issued to it. A lost rotation response forces a new sign-in (accepted limitation).
- **Alternatives:** no window (legitimate multi-tab races revoke sessions); return the new token inside the window (**rejected in ADR-009**: gives a replayer credentials); longer window (later detection); store a history of hashes (unnecessary because the MAC proves issuance).
- **Impact:** FE: one in-flight refresh per tab, Web Locks across tabs, at most two conflict retries. BE: one conditional rotation. DB: existing `sessions` fields. Tests: T-SEC-05, 06, 07.
- **Invariant:** only the request that wins the conditional rotation receives credentials. Every other response carries no access token and sets no refresh cookie.

Required cases, against the real replica set with truly parallel requests (extensions of T-SEC-05 to 07 and T-CON-07):

| Case | Expected |
|---|---|
| R1 Many simultaneous refreshes with one token | Exactly one 200 with credentials; all others 409 with none; one rotation |
| R2 Previous token inside the window | 409; nothing issued; session stays usable with the current token |
| R3 Previous token after the window | Session revoked; 401 `REFRESH_REUSE_DETECTED`; audited; current refresh and access tokens then refused |
| R4 Token two or more rotations old, even inside the window | As R3 |
| R5 Refresh racing logout, password change, reset, or deactivation | After the revocation commits, no credential works, including one issued moments before |
| R6 Isolation | Reuse or logout of one session leaves the employee's other sessions and other employees untouched; password change revokes all sessions of that employee only |
| R7 Forged or altered token, or another session's identifier | 401; no database write; nothing revoked |
| R8 Any token of a revoked or expired session | 401; nothing issued |

### OI-09 — Rate limits and reissue cooldown

- **Current:** limits and two-stage order in [11 §11](../specifications/11_SECURITY_ARCHITECTURE.md#11-rate-limiting); 5-minute cooldown for recovery and activation links.
- **Recommendation:** approve the table unchanged, with the counting rules of S4-11. The cooldown is enforced from the stored `credentialToken.issuedAt`, so it survives a restart. Development does not trust proxy headers.
- **Security:** no permanent lockout, so an attacker cannot disable an account. **Limits:** a distributed attacker is bounded per address, not per account; counters reset on restart; one server instance only. The 15-character minimum and blocklist reduce guessing risk.
- **Alternatives:** per-account lockout (enables denial of service); a global per-email limit (same, softer); persistent counters in MongoDB (new collection, not approved).
- **Impact:** FE: `rate-limited` states without countdown. BE: middleware and keys. DB: none. Tests: T-SEC-16, T-SEC-21.

### OI-13 — Compromised-password blocking

- **Current:** local versioned list, context words, trivial repetitions; no external service ([11 §6](../specifications/11_SECURITY_ARCHITECTURE.md#6-password-security-and-employee-activation)).
- **Recommendation:** local screening only: no password, hash, or prefix leaves the server; details in S4-9 and S4-10.
- **Security:** no password or derivative leaves the server; coverage of compromised passwords is limited and must be stated as such.
- **Alternatives:** an external k-anonymity breach service (much wider coverage; adds an outbound dependency, availability and privacy questions, and contradicts "local only").
- **Impact:** FE: policy refusal copy. BE: list loader and rules. DB: none. Tests: T-SEC-20.

### OI-18 — First administrator

- **Current:** development seed with an environment-provided password; explicit development or test mode only; public bootstrap deferred.
- **Recommendation:** approve. The owner sets `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in the owner's own terminal and removes them afterwards. The seed validates the password policy, never prints it, creates an activated employee holding the protected role, is repeatable, never resets an existing password or changes an existing employee, and fails if the email belongs to another role.
- **Security:** no known or default credential. The value is briefly in the process environment. Synthetic email only.
- **No backdoor:** no default value exists in code, example files, or CI (CI generates a random one); no HTTP route, flag, or startup path creates or elevates an administrator; the seed refuses an unset or production `NODE_ENV` and a non-loopback database. Tests cover each refusal and the route inventory.
- **Alternatives:** activation link written to the outbox (no password in the environment, but the first run depends on the mail adapter); interactive prompt (not usable in CI).
- **Impact:** BE: seed command. DB: one employee and one audit entry (S4-14). Tests: T-SEC-25.

### OI-20 — Permission changes

- **Current:** apply on the next request; no session revocation ([ADR-008](../decisions/ADR-008-dynamic-rbac.md)).
- **Recommendation:** approve as written.
- **Security:** the server loads permissions per request, so a removal is effective at once. The client's copy can be stale; it is presentation only. On a 403 the client reloads `/auth/me`.
- **Alternatives:** revoke sessions on change (disruptive, no added server protection); permissions in the token (stale for up to 15 minutes).
- **Impact:** FE: reload identity on 403. BE: per-request load. DB: reads per request. Tests: T-SEC-09.

### OI-23 — Authentication parameters

- **Current:** HS256; browser-session cookie without Remember Me; `__Secure-` production prefix; header `X-BankManager-CSRF`; bcrypt cost floor 12 with a target of about 250 ms; one sign-in failure response.
- **Recommendation:** approve. Benchmark bcrypt on this computer in the first work package and record the chosen cost.
- **Security:** `__Secure-` fits the narrow `Path=/api/v1/auth`; `__Host-` would require `Path=/`. Browsers with session restore may keep a browser-session cookie, so the server's 24-hour absolute expiry is the real limit; the AUTH-01 hint "ends when the browser session ends, after 24 hours at most" should be read with that. HS256 is adequate while one service both signs and verifies.
- **Alternatives:** EdDSA or RS256 (useful only with separate verifiers); persistent cookie without Remember Me (longer exposure); a synchronizer CSRF token (more state, little gain beside Origin, custom header, and `SameSite=Strict`).
- **Impact:** FE: header and credentials on auth calls, copy. BE: configuration and cookies. DB: none. Tests: T-SEC-01, 04, 05, 12, 20.

## Design questions

### Q-09 — Shape of audit `changes`

- **Current:** `object | null`, allowlisted and redacted ([08 §4.8](../specifications/08_DATABASE_DESIGN.md#48-auditlogs), BR-AUD-03); the prototype assumes `{ field: { from, to } }`, redacted fields as the string `[REDACTED]`, and `{}` for no changes.
- **Recommendation:** `{ <field>: { from?, to } }`; personal fields are exactly `"[REDACTED]"`; events with no field change store `null`. The existing guard (`audit-changes.ts`) already accepts this shape; the viewer already treats `null` as no changes. Each action has its own field allowlist.
- **Security:** prevents free-form objects from carrying secrets or personal data.
- **Alternatives:** array of `{field, from, to}` (needs another UI shape); `{}` instead of `null` (two spellings of "nothing").
- **Impact:** BE: writer. FE: none until Stage 10. DB: none. Tests: T-SEC-26.

### Q-10 — Page copy that relies on open items

- **Current:** AUTH-01 hint (OI-23), AUTH-02 confirmation note "wait at least 5 minutes" (OI-09), password refusal wording (OI-13), employee dialogs naming 24 hours and 5 minutes (OI-02, OI-09; Stage 05).
- **Recommendation:** confirm the copy by approving those items. If a value changes, the copy changes with it and the owner is told.
- **Impact:** FE only. Tests: component tests assert the approved text.
- **Open point (review of 2026-11-30):** the approved password pages say that common passwords are refused (AUTH-03, AUTH-04, PRF-02). While S4-9 is deferred that statement would be false. Interim wording needs the owner's approval before Stage 04 package 6; it is a change to the approved design.

## Implementation choices

### S4-1 — Browser to API

- **Current:** client base URL `/api/v1`; no proxy; API on `127.0.0.1:3000`, client on `localhost:5173`. OI-25 lists the development proxy as still proposed.
- **Recommendation:** Vite `server.proxy` (also used by preview) for `/api` to `http://127.0.0.1:3000`, target configurable by a non-`VITE_` variable for the end-to-end ports, `changeOrigin` off. Keep the server's Origin allowlist `http://localhost:5173`.
- **Security:** same origin keeps the `SameSite=Strict` cookie working and needs no CORS in development. Browsers send `Origin` on same-origin POST, so the CSRF check still applies. The server sees `127.0.0.1` for every request, so development rate limits share one address.
- **Alternatives:** direct cross-origin calls to `localhost:3000` (same-site but cross-origin: CORS preflights, IPv6 resolution pitfalls, API binds `127.0.0.1`); calls to `127.0.0.1` from a `localhost` page (cross-site: the cookie is lost).
- **Impact:** FE: `vite.config.ts`. BE: none. DB: none. Tests: restoration test in a real browser. Production stays "same-origin preferred" (11 §10).

### S4-2 — Local authentication secrets

- **Current:** variable names provisional in `.env.example`; startup must refuse placeholders, short, or identical secrets.
- **Recommendation:** a project command generates `JWT_ACCESS_SECRET` and `REFRESH_TOKEN_HMAC_SECRET` (32 random bytes each) into a new file per environment in the protected folder outside the repository, never printing them; it never overwrites without an explicit rotate argument. The server loads it as it loads database credentials. Production reads the environment only. CI and unit tests generate values in memory. Token lifetimes are code constants, not variables.
- **Security:** nothing to copy or paste; agents never open the files. Rotating these secrets ends all sessions. `db:rotate` does not rotate them.
- **Alternatives:** owner writes them into the root `.env` (easy to leak or reuse); ephemeral secrets per start (every restart signs everyone out).
- **Impact:** BE: configuration and tooling, one new npm script. DB: none. Tests: configuration refusal.

### S4-3 — Activation wording

- **Current:** AUTH-04 needs a purpose hint in the link (a proposed feature, not in scope); otherwise AUTH-03 wording ([AUTH-04](../design/page-specifications/AUTH-04-account-activation.md)).
- **Recommendation:** neutral AUTH-03 wording; no hint.
- **Security:** the link carries only the token.
- **Alternatives:** `&purpose=activation` in the fragment (friendlier first-time wording; user-editable, so presentation only; adds scope).
- **Impact:** FE only. Visual: AUTH-04 activation wording is not shown; report as a deviation.

### S4-4 — Destination after sign-in

- **Current:** intended route, otherwise first permitted page; internal paths only.
- **Recommendation:** confirm. Accept only a path beginning with one `/`, without `//`, backslash, or control characters, that matches an application route the employee may open. Placeholder pages remain.
- **Security:** prevents open redirects.
- **Alternatives:** always the dashboard (fails for roles without `dashboard.view`).
- **Impact:** FE routing. Tests: T-UI-11, redirect cases.

### S4-5 — Recording failed sign-ins

- **Current:** `auth.login.failed` is recorded separately and its failure must reveal nothing (BR-AUD-01); no attempted email is stored (BR-AUD-03).
- **Recommendation:** one write outside any transaction for every credential failure, performed the same way for every cause before the response is sent; a write error is logged safely and ignored. `employeeId` null; `entityType` `Employee`; `entityId` the matched employee or null. Rate-limited requests are not audited.
- **Security:** equal work avoids a timing difference between causes; the rate limit bounds audit growth.
- **Alternatives:** write after responding (slightly faster; harder to test; lost on shutdown); never record the matched ID (weaker investigation).
- **Impact:** BE. DB: existing collection. Tests: T-SEC-01, 26.

### S4-6 — Content types other than JSON

- **Current:** other types are not parsed and not refused (11 §12); deferred decision S-5.
- **Recommendation:** refuse any request that has a non-empty body whose type is not `application/json` with 400 **`MALFORMED_REQUEST`**. This differs from the earlier plan, which proposed `VALIDATION_ERROR`: `MALFORMED_REQUEST` is the code the approved contract already uses for a refused body encoding ([10 §1](../specifications/10_API_CONTRACTS.md#1-conventions)), and nothing has been validated at that point. No new code, no 415.
- **Security:** form-encoded cross-site submissions are rejected explicitly, in addition to the CSRF controls.
- **Alternatives:** `VALIDATION_ERROR`; 415 (new status and code); keep ignoring (a body silently disappears).
- **Impact:** BE middleware before routing; 11 §12 and 10 text. Tests: new cases under T-API-01 or T-SEC-14.

### S4-7 — Reporting client-bug errors

- **Recommendation:** report `ROUTE_NOT_FOUND`, `MALFORMED_REQUEST`, and `CSRF_REJECTED` through the allowlisted reporter; do not report expected outcomes (`INVALID_CREDENTIALS`, `UNAUTHENTICATED`, `TOKEN_EXPIRED`, `REFRESH_CONFLICT_RETRY`, `RATE_LIMITED`). Add the Stage 04 codes to the allowlist.
- **Security:** reports carry allowlisted values only, never bodies, tokens, or emails.
- **Alternatives:** report nothing (client defects go unnoticed); report everything (noise).
- **Impact:** FE. Tests: reporter tests.

### S4-8 — Browser tests without a database

- **Recommendation:** `tests/ui` stubs the session responses with Playwright routing and synthetic data; real flows run in `test:e2e` against the test database. The fixture stays only in the development preview and showcase and leaves the production bundle, asserted by the production specification. No assertion is weakened.
- **Security:** no authentication bypass exists in production code.
- **Alternatives:** a build flag that skips authentication (a bypass that could ship); running the database for every browser test (memory and time on 8 GB).
- **Impact:** test harness. Tests: all existing browser tests must still pass.

## New decisions found during readiness

### S4-9 — Blocklist source and format

**State: DEFERRED** (owner, 2026-11-30). The interim policy below is APPROVED. Nothing was downloaded or acquired.

| Point | Decision |
|---|---|
| Full breached-password corpus | Download deferred. No other password list is approved either, so none is used and the source stays open ([research](../reports/STAGE_04A_BLOCKLIST_RESEARCH.md) is input only; its recommendation was not adopted) |
| Development and test | `PASSWORD_BLOCKLIST_MODE=rules-only` may be selected explicitly: S4-10 rules only. No silent fallback. Logged; refused when `NODE_ENV=production` |
| Automated tests | A small synthetic test index of invented values, to prove loading, lookup, and failure behaviour. Refused in production; proves no coverage |
| Production | Fails closed: startup is refused without a verified, approved blocklist source. None exists |
| Claims | Protection against breached passwords is **not** provided and is never claimed. Compromised-password screening is **NOT_TESTED** and the common-password part of BR-AUTH-06 is not met |
| Release effect | **Blocks approval of any production deployment.** Does not block local development of authentication and authorization |
| Reopen | Must be decided before any production deployment can be approved: choose a source with verified terms, approve its download, and pass a verification gate |

- **Lookup, once a source exists:** only when a password is set, reset, or changed; nothing is sent out; a read failure answers 503 `SERVICE_UNAVAILABLE`.
- **Impact:** BE configuration, rules, synthetic index and its reader interface; DB none; tests T-SEC-20 (rules, configuration refusals, synthetic index).

### S4-10 — Context words and trivial repetitions

Applied to the NFC, lower-cased password **as a whole**; no substring, composition, or sequence rules (NIST SP 800-63B-4 §3.1.1.2 compares the entire password).

1. Context tokens: `BankManager`, the configured bank name and each of its words, the email local part and each of its parts split at non-letters. Reduce each to letters; keep tokens of four or more letters.
2. Refuse when the password reduced to letters is non-empty and can be written entirely as a sequence of context tokens.
3. Refuse when one unit of one to four code points repeats through the whole password, a partial last unit included.

- **Security:** refuses `BankManager2026!!!!`, accepts a long sentence that mentions the bank. In rules-only mode other predictable passwords, such as keyboard walks, pass.
- **Alternatives:** substring rejection (refuses good passphrases); exact words only (trivially bypassed).
- **Impact:** BE pure functions; FE one refusal message; tests T-SEC-20.

### S4-11 — Rate-limit counting

- **Recommendation:** limits and 15-minute windows of 11 §11. A failed sign-in is a 400 or 401 response; successes and 5xx do not count; requests in flight count until they succeed. Change-password counts every attempt. The email key is the SHA-256 of the normalized email, combined with the address; IPv6 addresses are grouped with the library's `ipKeyGenerator`. A refusal is 429 `RATE_LIMITED` in the standard envelope. Proxy headers are not trusted unless configured.
- **Security:** malformed spam is limited; an outage does not lock employees out. Limits are per instance and reset on restart.
- **Alternatives:** count 401 only (invalid bodies unlimited); count every response (successful sign-ins consume the budget).
- **Impact:** BE; tests T-SEC-21.

### S4-12 — Cookie and access token checks

| Item | Definition |
|---|---|
| Cookie name | `bm_refresh`; production `__Secure-bm_refresh` |
| Attributes | `HttpOnly`, `SameSite=Strict`, `Path=/api/v1/auth`, no `Domain`; `Secure` except explicit loopback HTTP in development or test |
| Lifetime | Remember Me: `Max-Age` equal to the remaining absolute lifetime; otherwise a browser-session cookie |
| Reading | `cookie` 2.x `parseCookie`; the token's MAC is verified before use |
| Access token | `algorithms: ['HS256']`; `iss` and `aud` checked (development defaults `bankmanager-api`, `bankmanager-client`; required in production); required claims `sub sid iss aud iat exp jti`; clock tolerance 0 |
| Secrets | At least 32 bytes each; signing and MAC secrets differ; placeholders refused |

- **Security:** pins algorithm, issuer, and audience; fails closed.
- **Alternatives:** a clock tolerance (needed only with several machines). **Tests:** T-SEC-04, 05.

### S4-13 — bcrypt cost

| `NODE_ENV` | `BCRYPT_COST` accepted | Default |
|---|---|---|
| `production`, `development` | 12 to 15 | 12 |
| `test` | 4 to 15 | 12 |
| Unset or other | Startup already fails | — |

- Enforced twice: configuration validation fails startup, and the password service refuses to be built with a lower cost outside `test`. The dummy hash and the seed use the same cost. The library silently raises values below 4, so the check never relies on it.
- Regression tests: production and development refuse 11 and 4; test accepts 4; one test hashes and verifies at 12 (already present). Benchmark in work package 0; the dependency probe measured 268 ms once at cost 12.
- **Security:** a lower cost cannot exist outside tests while these checks pass. **Alternative:** 12 everywhere (slow suites on this computer).
- **Limit:** the dummy hash follows the configured cost, but stored hashes keep their old one. After a cost change, sign-in timing can differ between unknown and known emails. No rehash-on-sign-in rule exists, so any cost change after accounts exist needs an owner decision on it.
- **Approval:** explicit, including the test-only exception to 11 §6 (2026-11-30).

### S4-14 — Administrator seed record

- Email and password come from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`; the password passes the full policy. Fixed synthetic values: first name `Development`, last name `Administrator`, a synthetic phone accepted by the validator. Status active, `activatedAt` and `passwordChangedAt` set, the role found by its protected flag.
- One `runInTransaction`, following 08 §7 for employee creation: first the protected role's `guardVersion`+1 (administration guard), then that role's `version`+1, the employee, and one `employee.created` audit entry (`employeeId` null). The role is found by `systemKey` `SYSTEM_ADMINISTRATOR`, the only identifier for protection decisions (08 §4.5). A repeat changes nothing; an existing employee is never modified; a conflicting email fails.
- **Database user (revised after review, approved 2026-11-30):** the transaction runs as the **application** user. In development the maintenance user cannot write `employees` or `auditLogs` (`server/scripts/db/lib/roles.ts`). The seed guard of OI-18 keeps its environment, loopback, database, and replica-set checks and, for this step only, proves from the server that the connection holds the application role of the target. No database role is changed.
- **Security:** keeps BR-AUD-01 for a state change made outside the API; the restricted maintenance role stays restricted.
- **Alternatives:** widen the development maintenance role to write `employees` and `auditLogs` (weakens a deliberately restricted account); no audit entry. **Tests:** T-SEC-25, 26, in the development role configuration as well as the test one, because the test maintenance user has broader rights.

## Owner decisions D1 to D4

**APPROVED** by the owner on 2026-11-30 with the Stage 04 start instruction, as recommended in the [plan](STAGE_04_PLAN.md#open-owner-decisions). Approval records a decision; the test matrix records whether it is implemented and tested.

| ID | Decision | Affected text |
|---|---|---|
| D1 | The IP rate limit runs before the content-type check and body parsing | 06 §3 |
| D2 | Forgot-password answers 202 even on a write conflict or mail failure. Implementation: the work runs after the response (allowed by plan C3), so an unavailable database also answers 202 | 10 §1.3 |
| D3 | The development seed refuses a second protected-role holder under another email | 11 §9 |
| D4 | While S4-9 is deferred the password pages describe only the length and context rules | Design approval status (Q-10); AUTH-03, AUTH-04 production copy |

## Visual differences and interface copy (2026-12-01)

**APPROVED by delegation:** on 2026-12-01 the owner authorized the agent to decide differences G-1 to G-4 and V-1 to V-3 and the new interface copy, keeping the approved design and the quality of the user experience. Corrected: G-3 (footer on bare pages) and V-3 (busy label "Trying again…"). Accepted: G-1, G-2, G-4, V-1, V-2, V-4, and the copy. Reasons and the affected screens: [visual comparison §2 and §4](../reports/STAGE_04_VISUAL_COMPARISON.md#2-decisions-on-the-differences). No specification text changes.

## Finding M-1 — requests of other websites (2026-12-01)

**APPROVED** by the owner on 2026-12-01: resolve M-1 with the proposed security solution, respecting legitimate requests and the Origin, CSRF, and rate-limit policies. It changes D1 and S4-11.

| Rule | Effect |
|---|---|
| The proposal: forgot and reset password join sign-in, renewal, and sign-out in requiring the client `Origin`, checked before every limit | A request with a missing or foreign `Origin` answers 403 `CSRF_REJECTED` and is not counted |
| Added by the agent under the same decision: a request marked `Sec-Fetch-Site` `cross-site` or `same-site` without the client `Origin` is refused on every path | Needed because sign-out and expired-token requests use the "other" limit, which images or links on a foreign page could use up |
| Unchanged | Limits, windows, counting of the client's own requests, CSRF header, CORS |
| Effects on other callers | A non-browser client of the two recovery routes must send the client `Origin`; "Try it out" in the API documentation is refused for the five routes |
| Limitation | Recorded in [11 §11](../specifications/11_SECURITY_ARCHITECTURE.md#11-rate-limiting) |

## Decisions on the WP8 review findings (2026-12-01)

**APPROVED by delegation:** the owner's instruction of 2026-12-01 authorizes the technical decisions needed to finish Stage 04 inside its scope.

| Finding | Decision | Affected text |
|---|---|---|
| R1-1 | Sign-out gets its own address limit (300); genuine expired access tokens get their own (1000) instead of using "other" | 11 §11 (changes OI-09 and S4-11) |
| R1-2 | A foreign `Origin` without fetch metadata is refused before counting | 11 §10, §11 |
| R3-2 | The reset and activation page opens also where an employee is signed in, as "Public with token" says | None (05 §3 now met) |
| R2-1 | Startup is refused when `APP_BASE_URL` has another origin than `CLIENT_ORIGIN` | `.env.example` comment |
| R3-3 | A "Signing out…" banner while sign-out runs (new interface text) | Shell |
| npm audit | `cross-spawn` 7.0.6 to 7.1.2 (lockfile only, development dependency of ESLint) for the critical advisory GHSA-ghv9-86vm-4v8m; the release was a few days old, with a verified registry signature | `package-lock.json` |

## Decisions on the remaining findings (2026-12-01, evening)

**APPROVED by delegation:** the owner's resume instruction of 2026-12-01 asks to treat the remaining findings inside the stage scope, R3-13 included, by security and user-experience practice. The owner has not tried the result yet.

| Finding | Decision | Affected text |
|---|---|---|
| R3-13 | Leaving the reset or activation page for sign-in or forgot-password, where an employee is signed in, shows who is signed in and offers sign-out or the application. Nothing of that session opens unasked. A direct visit by a signed-in employee still redirects, as before. Rejected: silent redirect (the finding); automatic sign-out (ends a colleague's session without consent) | Design approval status (new screen) |
| R3-10 | A revealed password is hidden again around every submission | None |
| R3-8 | The sign-in notice is also read with the heading; a failed restore retry is announced. Screen readers remain NOT_TESTED | None |
| R2-4 | An unreadable password index is reported as `BLOCKLIST_UNAVAILABLE` with a fixed message | Database 08 |
| R1-5 | `/health` documents 403 and 429 | OpenAPI |
| R4-2 | No change: BR-AUD-02 has no action for a session replaced at sign-in; adding one changes approved behaviour. Listed for the owner | None |
| R4-3, R4-4, R5-5, R5-8 to R5-11 | No change: no harmful path found, or cause unproven; recorded in the [closure report](../reports/STAGE_04_FINAL_CLOSURE_REPORT.md) | None |

## Remaining open decisions

S4-9 (source, before any deployment). The owner gave the Stage 04 start instruction on 2026-11-30.

## Raised during implementation (not approved)

The points of the [session checkpoint §8](STAGE_04_SESSION_CHECKPOINT.md#8-open-points-for-the-owner-none-approved) are listed there. M-1 was decided on 2026-12-01 (above); the others are resolved or listed for the owner in the [closure report](../reports/STAGE_04_FINAL_CLOSURE_REPORT.md).
