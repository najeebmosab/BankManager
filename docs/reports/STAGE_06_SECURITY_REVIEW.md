# Stage 06 — security review

## 1. Gate G1 (WP4): independent server review, 2026-12-03

Reviewer: independent read-only sub-agent (no file edited, nothing executed). Scope: `git diff 9af1191 -- server` and the new server files (customer schemas, DTO, service, controller, routes, OpenAPI, audit rules, `confirmLiveActor`, business-date helpers, error codes, tests). Context: the Stage 06 plan and decision register, 03 §9, 08 §4.1 and §7, 09, 10 §1 to §4, 11, and the request middleware.

**Verdict: no Critical or High.** 1 Medium, 4 Low, 7 Info. Items marked PLAUSIBLE were reasoned, not executed.

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| G1-F1 | Medium | The in-transaction re-check of session and permissions (`confirmLiveActor`, I-03) was not proven by any test: the "live" tests changed the role or session between requests, so the route guards refused them. The test header and service comment cited I-04 instead of I-03 | Fixed: database tests call each mutation of the service with a requester loaded before the session was revoked or the key removed, and assert `SESSION_REVOKED` / `FORBIDDEN` with no write and no audit; labels corrected |
| G1-F2 | Low | Mutation answers in the list form still carry names, email, phone, masked national ID, and status to a holder of a mutation key without `customers.view` (custom roles only; default roles unaffected); a no-op edit is not audited | Contract question: **owner decision P6-04** (accept, minimal shape, or require `customers.view`). **Resolved 2026-12-03:** the owner chose the minimal shape; without `customers.view` the answer is `{id, customerNumber, status, updatedAt}` (I-13, T-SEC-28) |
| G1-F3 | Low | A NUL character in `search` would make MongoDB refuse the expression and answer 500 (PLAUSIBLE); no data logged | Fixed: control characters (`U+0000`–`U+001F`, `U+007F`) in `search` answer `VALIDATION_ERROR` in the shared `listQueryShape` (all lists); tests added |
| G1-F4 | Low | `from`/`to` before 1918 (Jerusalem Mean Time, offset with seconds) would make the offset parser throw, 500 (PLAUSIBLE) | Fixed: the parser accepts an offset with seconds; unit tests for 1900-01-01 and 9999-12-31 |
| G1-F5 | Low | Test gaps: concurrent duplicate national ID on edit; national ID search term in logs; control characters; customer-specific unknown outcome; status race decided by the conditional filter | (a), (c), (d) added; (b) and (e) rely on the generic transaction-runner and coordination tests (`transactions.db.test.ts`, `concurrency.db.test.ts`), recorded |
| G1-F6 | Info | Role permission change or role reassignment does not conflict with a customer mutation (read-only on the role); serializable as "mutation before role change" (OI-20); the response form was chosen from the request-start permissions | Recorded (I-03). Fixed the inconsistency: the response form now follows the permissions re-read in the transaction |
| G1-F7 | Info | The answer is read after the commit, outside the transaction: an outage then gives 503 for a committed change; retries are safe (duplicate, invalid transition, idempotent edit) | Recorded; no change |
| G1-F8 | Info | I-02 equivalence holds for ASCII terms; JavaScript case mapping differs from PCRE caseless matching for a few non-ASCII characters | Fixed: a term with any non-ASCII character uses the case-insensitive expression on every field |
| G1-F9 | Info | `DUPLICATE_NATIONAL_ID` is a membership oracle for create and update holders (inherent in BR-CUS-02 and API-11, 12); no partial-ID inference through search, sort, or counts | Recorded; per-employee limit 1,000 per 15 minutes |
| G1-F10 | Info | Names accept line breaks, control, and bidirectional characters (as Stage 05 employee names; 08 §4.1 sets length only) | Recorded as optional hardening for the owner |
| G1-F11 | Info | The exact national-ID search travels in the GET query string: not logged by the application (path only; `no-store`), but proxies and browser tools may record it | Recorded; deployment note: proxies must not log query strings |
| G1-F12 | Info | Malformed IDs answer 400 (as Stage 05 I-10); the path parameter is labelled `query` in details; the last-name sort is binary | Recorded; no change |

Verified correct by the reviewer (with file references in the review transcript): one permission key per route enforced by the route registry; no role-name checks; static before parameterized routes; strict bodies and query allowlist, no mass assignment, operator injection refused; escaped, anchored, bounded search without ReDoS; DTO allowlists, list masking and projection; fixed error wording, duplicate-key messages never forwarded or logged; audit allowlists and redaction, written in the transaction; identifier retry separate from duplicate national ID; conditional status write with the coordination field and the open-account check in the same transaction; unknown commit outcomes never rerun the body; BR-CUS-04 transitions and codes; business-day bounds; request logging of the path only.

## 2. Corrections P6-02 to P6-04 (2026-12-03, after resumption)

The independent backend and security review of the owner-approved corrections is recorded in the [code review §4](STAGE_06_CODE_REVIEW.md#4-review-of-the-owner-approved-corrections-p6-02-to-p6-04-2026-12-03-after-resumption). Security-relevant results:

- **P6-04:** no personal information in any mutation answer to an actor without `customers.view`, judged on the permissions read in the transaction; tested for create, edit, and status, and for `customers.view` removed and restored during a session (server) and for a client that still believes it holds the permission.
- **P6-03:** authorization (403) and existence (404) are decided before the version (409), so an unauthorized actor learns nothing about versions; a refused edit writes and audits nothing; `activityVersion` is still never returned (10 §2).
- **Accepted (Low, R-B3):** an update-only custom role can tell whether a submitted value equals the stored one; every wrong guess is a recorded change.
- **T-SEC-18:** the scan of 966 text files found the same 45 matches at the same locations as before; none is in a file changed by the corrections. All 45 are classified without printing any value (see the [stage report §3](STAGE_06_REPORT.md#3-final-regression)).

