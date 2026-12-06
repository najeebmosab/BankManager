# Stage 11 security review

2026-12-06. OWASP-informed, project-wide. Independent read-only reviewer plus my own checks. No secrets folder was opened.

## Result

No Critical, High or Medium finding.

| Area | Evidence | Status |
|---|---|---|
| A01 Broken access control | Only one route-registration path; every route carries `access`; guards run CSRF, authenticate, limit, permissions in order; empty requirements refused; route inventory test (54); live check in transactions; no role-name logic | PASS |
| A02 Cryptography | bcrypt with cost bounds and constant-time dummy comparison; refresh token HMAC with a dedicated key, `timingSafeEqual`, only SHA-256 stored; production requires a Secure cookie | PASS |
| A03 Injection | `strictObject` schemas; 24-hex lowercase IDs; `strictQuery: 'throw'`, `sanitizeFilter: true`; operators only through `odm.trusted` with server values; escaped search | PASS |
| A04/A05 Design, configuration | Helmet (`default-src 'none'`, frame-ancestors none), exact-origin CORS and CSRF, 100 KB body limit, compressed bodies refused, docs router off in production | PASS |
| A07 Authentication | Rotation by one conditional update, grace window, reuse revokes the session with audit, absolute expiry, reset revokes all sessions, per-IP and per-account limits, no permanent lockout (spec) | PASS |
| A08/A09 Integrity, logging | Audit written in the business transaction; redaction allowlist; fixed 500 body; logs carry no bodies, headers or query | PASS |
| A06 Components | `npm audit --omit=dev`: 0 vulnerabilities. Full audit: 1 low (`minimatch` 11.0.6–11.0.9 cache-key weighting, reached only through ESLint, dev only). Not changed: a dependency change needs approval | PASS with note |
| Secrets | Tracked-file scan: only `.env.example` placeholders and synthetic redaction fixtures; `.env` is ignored | PASS |

## Low observations

1. Rate-limit counters are per process, in memory; reset on restart and not shared across instances (accepted by OI-09; needs a shared store before scaling out).
2. Failed sign-ins for unknown emails are audited with a null entity; bounded by the IP limit.
3. `auth.routes.ts` comment says every unauthenticated state-changing route requires the client origin while forgot and reset password declare `csrf: false`; the origin check is enforced by the IP limiter. No hole; comment/declaration mismatch recorded.

Known and unchanged: S4-9 compromised-password source `DEFERRED` (production fails closed); legacy credential remediation `OWNER_ACTION_REQUIRED`.
