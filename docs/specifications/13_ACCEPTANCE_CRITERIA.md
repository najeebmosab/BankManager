# 13 — Acceptance Criteria and Traceability

Status: criteria **APPROVED** as targets. A test or criterion is **NOT_TESTED** unless listed in §10. A row becomes `PASS` only with recorded evidence in a stage report.

## 1. Conventions

`FR`/`NFR` → [03](03_REQUIREMENTS_AND_SCOPE.md); `BR` → [09](09_BUSINESS_RULES.md); `API` → [10](10_API_CONTRACTS.md); stages → [12](12_DEVELOPMENT_PLAN.md).

## 2. Test catalog

Levels: U unit, C component, I integration, E end-to-end.

### Financial

| ID | Scenario and expected result | Level | Stage |
|---|---|---|---|
| T-FIN-01 | Valid deposit raises balance exactly and records snapshot | I | 08 |
| T-FIN-02 | Zero and negative amounts rejected, nothing changes | U, I | 08 |
| T-FIN-03 | Valid withdrawal | I | 08 |
| T-FIN-04 | Insufficient balance rejected, balance never negative | I | 08 |
| T-FIN-05 | Successful transfer conserves total | I, E | 08 |
| T-FIN-06 | Same-account transfer rejected | I | 08 |
| T-FIN-07 | Frozen account rejected for each operation | I | 08 |
| T-FIN-08 | Suspended customer rejected, source or destination | I | 08 |
| T-FIN-09 | Same key and payload returns original; one execution, also after state change | I | 08 |
| T-FIN-10 | Same key, different payload or operation conflicts; missing or malformed key rejected; a rejected request may later succeed with the same key | I | 08 |
| T-FIN-11 | Concurrent duplicates execute once; all receive the original, including when it drained funds | I | 08 |
| T-FIN-12 | Concurrent withdrawals never overdraw | I | 08 |
| T-FIN-13 | Concurrent and opposing transfers keep totals; bounded retries | I | 08 |
| T-FIN-14 | Freeze and closure races with money movement | I | 08 |
| T-FIN-15 | Customer suspension race with money movement | I | 08 |
| T-FIN-16 | Injected failure mid-operation, including audit failure, rolls back everything | I | 08 |
| T-FIN-17 | Unsafe integers and aggregate overflow rejected | U, I | 08 |
| T-FIN-18 | History and snapshots consistent | I | 08 |
| T-FIN-19 | Balance reconciliation after mixed concurrent load | I | 08 |
| T-FIN-20 | Closure with non-zero balance rejected | I | 07 |
| T-FIN-21 | Exactly 100,000,000 accepted; one more rejected | U, I | 08 |
| T-FIN-22 | Destination exactly 1,000,000,000 accepted; above rejects whole deposit or transfer | I | 08 |
| T-FIN-23 | Fractional, string, over-precision input rejected; UI decimal parsing exact | U, C | 08 |
| T-FIN-24 | Lost response or unknown commit retried with same key executes once | I, E | 08 |
| T-FIN-25 | No route modifies or deletes transactions; correction is a new record | I | 08 |
| T-FIN-26 | Closed account and inactive customer rejected | I | 08 |
| T-FIN-27 | Unresolved operation, including a reload during the first request, keeps its key through later errors; hidden from another employee and restored when the first signs in again; no abandonment or history-based resolution, and no replacement after any wait, history view, reload, or session interruption; after a closed tab, another browser, or another device the server record (ADR-014 B+, approved 2026-12-04) restores it | C, E | 08 |
| T-OPS-01 | Registration is idempotent; payload stored, key and fingerprint never returned | U, I | 08 |
| T-OPS-02 | API-25..27 refuse an unregistered key; nothing moves | I | 08 |
| T-OPS-03 | Execute and cancel race: exactly one terminal state, for every interleaving at the test seam | I | 08 |
| T-OPS-04 | Concurrent registrations of one employee: at most one pending (partial unique index) | I | 08 |
| T-OPS-05 | Two tabs and two browser contexts of one employee see the same pending operation | I, E | 08 |
| T-OPS-06 | A definitive rejection closes the record and is replayed; non-final errors never close it | I | 08 |
| T-OPS-07 | Another employee cannot list, execute, or cancel the operation: not found | I | 08 |
| T-OPS-08 | Permission or session revoked: execution refused; cancellation allowed with only authentication | I, E | 08 |
| T-OPS-09 | Delayed registration and delayed execution after a cancellation do nothing | I | 08 |
| T-OPS-10 | Cancellation by key writes a tombstone; a later registration of that key is refused | I | 08 |
| T-OPS-11 | After an uncertain or retried registration, the client never executes automatically (R8) | C, E | 08 |
| T-OPS-12 | Pending operation of a deactivated, then reactivated employee stays inert (FD-03 b) | I | 08 |
| T-OPS-13 | Cancellation audited without key; no audit for registration or rejection | I | 08 |
| T-OPS-14 | A duplicate-key error is resolved by a fresh lookup (review M1) | I | 08 |

### Concurrency and integrity

| ID | Scenario | Level | Stage |
|---|---|---|---|
| T-CON-01 | Account opening vs customer deactivation | I | 07 |
| T-CON-02 | Role deletion vs assignment | I | 05 |
| T-CON-03 | Simultaneous removal of administrators leaves at least one | I | 05 |
| T-CON-04 | Concurrent token consumption succeeds once | I | 04 |
| T-CON-05 | Identifier collision retries and bounded failure | U, I | 02 |
| T-CON-06 | Sign-in racing password change, reset, or deactivation leaves no surviving session | I | 04 |
| T-CON-07 | Token issuance racing deactivation leaves no usable token | I | 04, 05 |
| T-CON-08 | A customer edit prepared from an older version is refused atomically with `CONCURRENT_MODIFICATION`: no lost update and no audit entry; of concurrent edits on one version exactly one applies; a status change makes earlier forms stale, account activity does not; the form keeps the typed values, shows the newer record, and sends nothing without the user's review (owner decision P6-03) | U, I, C | 06 |

### Security

| ID | Scenario | Level | Stage |
|---|---|---|---|
| T-SEC-01 | Invalid credentials give a generic failure and audit entry | I | 04 |
| T-SEC-02 | Disabled or pending employee cannot sign in; deactivation revokes sessions | I | 04, 05 |
| T-SEC-03 | Expired access token rejected | I | 04 |
| T-SEC-04 | Invalid signature, algorithm, issuer, or audience rejected | U, I | 04 |
| T-SEC-05 | Revoked session rejected immediately; absolute 24-hour and 7-day expiry; cookie attributes | I | 04 |
| T-SEC-06 | Refresh replay revokes the session; logout with a superseded token and sign-in over a cookie revoke it | I | 04 |
| T-SEC-07 | Concurrent refresh: one success, no extra credentials, multi-tab and lost response behavior | I, E | 04 |
| T-SEC-08 | Every protected route denies unauthorized access; none is undeclared | I | 04–10 |
| T-SEC-09 | Permission change applies to the next request | I | 04, 05 |
| T-SEC-10 | Escalation attempts through creation, edit, email, role, status, recovery are denied | I | 05 |
| T-SEC-11 | Protected role and last administrator cannot be removed | I | 05 |
| T-SEC-12 | CSRF: foreign or missing Origin and header rejected | I | 04 |
| T-SEC-13 | Operator and regex injection rejected | I | 04–10 |
| T-SEC-14 | Mass assignment of privileged or balance fields rejected | I | 04–10 |
| T-SEC-15 | No sensitive fields or internals in responses and logs | I | 04–10 |
| T-SEC-16 | Reset token reuse, expiry, replacement, reissue cooldown; generic forgot response | I | 04 |
| T-SEC-17 | Password change, reset, and deactivation revoke all sessions and pending tokens | I | 04, 05 |
| T-SEC-18 | No secrets in tracked files | Scan | 01–11 |
| T-SEC-19 | Activation lifecycle: no sign-in before, single use, expiry, reissue | I, E | 04, 05 |
| T-SEC-20 | Password policy including 15-character, 72-byte, Unicode, and blocklist boundaries | U, I | 04 |
| T-SEC-21 | Rate limits apply | I | 04 |
| T-SEC-22 | Nested resources require both permissions | I | 07, 08 |
| T-SEC-23 | Dashboard omits or denies restricted data | I | 09 |
| T-SEC-24 | Self-service cannot change privileged fields; self-targeted admin changes denied | I | 04, 05 |
| T-SEC-25 | Development mail adapter and seed refuse unset or non-development modes, non-loopback URL, or a path outside `.local/`; no token logged | U, I | 04 |
| T-SEC-26 | Audit entries redacted and complete | I | 04, 10 |
| T-SEC-27 | No application API changes an employee sign-in email, including by a protected-role holder or through self-service; credential fields never appear in responses | I | 04, 05 |
| T-SEC-28 | A customer mutation (API-11 to 13) answers an actor without `customers.view`, judged on current permissions, with `id, customerNumber, status, updatedAt` only; with `customers.view` the full record (owner decision P6-04) | U, I, C | 06 |

### Database foundation

| ID | Test | Type | Stage |
|---|---|:-:|:-:|
| T-DB-01 | Connection, startup failure, and shutdown cleanup with sanitized errors | U, I | 02 |
| T-DB-02 | Replica set and transaction capability are required | U, I | 02 |
| T-DB-03 | Models and database validators accept valid and reject invalid documents in all collections (nine in Stage 02; `financialOperations` added in Stage 08) | I | 02, 08 |
| T-DB-04 | Index inventory, uniqueness, partial, collation, and TTL definitions; drift detection | I | 02 |
| T-DB-05 | Seed first run, repetition, concurrency, preservation, recovery, and target guard | I | 02 |
| T-DB-06 | Money limits, int64 storage, and exact conversion | U, I | 02 |
| T-DB-07 | Transaction commit, rollback, body and commit retry limits, session cleanup | U, I | 02 |
| T-DB-08 | Coordination writes under concurrency | I | 02 |
| T-DB-09 | Idempotency fingerprint and unique key under concurrency | U, I | 02 |
| T-DB-10 | Test isolation: unsafe destructive targets are refused | U, I | 02 |
| T-DB-11 | Database authentication and privilege boundaries | I | 02 |
| T-DB-12 | Sensitive fields hidden, masked, and kept out of errors and audit changes | U, I | 02 |

### Domain

| ID | Scenario | Level | Stage |
|---|---|---|---|
| T-DOM-01 | Customer creation, validation, duplicate national ID | I, E | 06 |
| T-DOM-02 | Allowed and rejected customer transitions, open-account block | I | 06, 07 |
| T-DOM-03 | Account opening rules | I | 07 |
| T-DOM-04 | Freeze, unfreeze, close lifecycle | I, E | 07 |
| T-DOM-05 | Employee creation requires both permissions | I, C | 05 |
| T-DOM-06 | Unique email and employee number | I | 05 |
| T-DOM-07 | Role management, assignable mode, assigned-role deletion | I | 05 |
| T-DOM-08 | Settings read access and read-only currency and timezone | I | 10 |
| T-DOM-09 | Audit filtering, read-only access, atomic writes; customer activity unavailable without `auditLogs.view` | I, C | 10 |
| T-DOM-10 | Report and dashboard calculations, transfers, DST boundaries | U, I | 09 |
| T-DOM-11 | Pagination, filtering, sorting allowlists, deterministic order | I | 06–10 |
| T-DOM-12 | Own profile view and update | I, E | 04, 10 |
| T-DOM-13 | Health response is minimal | I | 01 |

### API foundation

| ID | Scenario and expected result | Level | Stage |
|---|---|---|---|
| T-API-01 | A JSON body of exactly 102,400 bytes is parsed; one byte more gets 413 `PAYLOAD_TOO_LARGE` in the error envelope, on every route, without stack traces or request content; a compressed body is refused with 400 | I | 01–11 |
| T-API-02 | An unmatched method or path gets 404 `ROUTE_NOT_FOUND` in the error envelope, with the request ID and no internal detail | I | 01–11 |

### User interface

| ID | Scenario | Level | Stage |
|---|---|---|---|
| T-UI-01 | Desktop, tablet, mobile layouts without overflow or clipped dialogs | E | 03B–11 |
| T-UI-02 | Keyboard navigation | E | 03B–11 |
| T-UI-03 | Dialog focus trap and return | C, E | 03B–11 |
| T-UI-04 | Accessible labels and error association | C | 03B–11 |
| T-UI-05 | Contrast compliance | E, review | 03B, 11 |
| T-UI-06 | Reduced motion | C, E | 03B, 11 |
| T-UI-07 | Loading and empty states | C | 03B–10 |
| T-UI-08 | Error and permission-denied states | C, E | 03B–10 |
| T-UI-09 | Financial review and uncertain-outcome flow | C, E | 08 |
| T-UI-10 | Duplicate submission prevention | C, E | 08 |
| T-UI-11 | Permission-aware navigation and actions | C, E | 04–10 |
| T-UI-12 | Debounced search, URL state, unsaved-change protection | C | 05–10 |

## 3. Functional acceptance and traceability

| AC | Requirement | Business rules | API | Tests | Stage |
|---|---|---|---|---|---|
| AC-FUN-01 | FR-AUTH-01..07 | BR-AUTH-01..10, BR-CON-08 | API-01..04, 06..08 | T-SEC-01..07, 16, 17, 19, 20; T-CON-06, 07 | 04, 05 |
| AC-FUN-02 | FR-EMP-01..05 | BR-EMP-01..09 | API-28..33 | T-DOM-05, 06; T-SEC-10, 19 | 05 |
| AC-FUN-03 | FR-RBAC-01..05 | BR-RBAC-01..10, BR-CON-05, 07 | API-34..39 | T-DOM-07; T-SEC-08..11; T-CON-02, 03 | 04, 05 |
| AC-FUN-04 | FR-CUS-01..04 | BR-ID-01, BR-CUS-01..05 | API-09..13 | T-DOM-01, 02, 11; T-CON-08; T-SEC-28 | 06 |
| AC-FUN-05 | FR-PRF-01, 02 | BR-RBAC-08, BR-AUD-05 | API-10, 14, 15, 47 | T-SEC-22; T-DOM-09 | 06–08, 10 |
| AC-FUN-06 | FR-ACC-01..04 | BR-ACC-01..07, BR-CON-02, 03 | API-16..22 | T-DOM-03, 04; T-CON-01; T-FIN-20 | 07 |
| AC-FUN-07 | FR-TXN-01..07 | BR-FIN-01..10, BR-IDM-01..09, BR-LIM-01..03 | API-15, 23..27, 51..55 | T-FIN-01..27; T-OPS-01..14; T-UI-09, 10 | 08 |
| AC-FUN-08 | FR-DSH-01, 02 | BR-RPT-01..06 | API-40..42 | T-DOM-10; T-SEC-23 | 09 |
| AC-FUN-09 | FR-RPT-01..03 | BR-RPT-01..04, 06 | API-43..46 | T-DOM-10 | 09 |
| AC-FUN-10 | FR-AUD-01, 02 | BR-AUD-01..06 | API-47 | T-DOM-09; T-SEC-26 | 04, 10 |
| AC-FUN-11 | FR-SET-01, 02 | BR-SET-01, 02 | API-48, 49 | T-DOM-08 | 10 |
| AC-FUN-12 | FR-ME-01, FR-AUTH-06 | BR-EMP-08 | API-04, 05, 08 | T-DOM-12; T-SEC-24 | 04, 10 |
| AC-FUN-13 | NFR-ARC-01 | — | API-50 | T-DOM-13 | 01 |
| AC-FUN-14 | NFR-ARC-01, NFR-API-01 | — | all | T-DOM-11; Stage 11 architecture review of layering, app/server separation, and envelopes | 06–11 |

### API foundation acceptance

| AC | Criterion | Requirement | Open item | Tests | Stage |
|---|---|---|---|---|---|
| AC-API-01 | JSON request body limit of 100 KB enforced consistently | NFR-SEC-01, NFR-API-01 | OI-24 (body limit) | T-API-01 | 01–11 |
| AC-API-02 | Unknown routes answer safely and consistently | NFR-API-01 | OI-28 | T-API-02 | 01–11 |

### Database foundation acceptance

| ID | Criterion | Tests | Stage |
|---|---|---|:-:|
| AC-DB-01 | Authenticated local replica set; the server refuses to run without transactions or the expected schema | T-DB-01, 02 | 02 |
| AC-DB-02 | Approved collections (nine in Stage 02, ten from Stage 08) with verified validators and indexes | T-DB-03, 04 | 02, 08 |
| AC-DB-03 | Reference data seeds safely and repeatably | T-DB-05 | 02 |
| AC-DB-04 | Money limits, atomic rollback, bounded retries, and coordination primitives | T-DB-06..09, T-CON-05 | 02 |
| AC-DB-05 | Tests cannot reach or destroy non-test data | T-DB-10 | 02 |
| AC-DB-06 | Least-privilege users and protected sensitive data | T-DB-11, 12 | 02 |

## 4. Financial acceptance

| AC | Criterion | Requirement | Rules | API | Tests | Stage |
|---|---|---|---|---|---|---|
| AC-FIN-01 | No negative balance under any concurrency | FR-TXN-02, 03 | BR-FIN-02, BR-CON-04 | API-26, 27 | T-FIN-04, 12, 13 | 08 |
| AC-FIN-02 | Atomic: no partial effect | NFR-DATA-02 | BR-FIN-04, BR-CON-06 | API-25..27 | T-FIN-16 | 08 |
| AC-FIN-03 | Exactly-once effect per key | FR-TXN-05 | BR-IDM-01..08 | API-25..27 | T-FIN-09..11, 24, 27 | 08 |
| AC-FIN-04 | Reconciliation holds | FR-TXN-04 | BR-FIN-10 | API-23, 24 | T-FIN-18, 19 | 08 |
| AC-FIN-05 | State changes cannot race money movement | FR-CUS-04, FR-ACC-03, 04 | BR-CON-01, 03 | API-13, 19, 21 | T-FIN-14, 15 | 08 |
| AC-FIN-06 | Limits enforced | NFR-DATA-01 | BR-LIM-01..03 | API-25..27 | T-FIN-17, 21..23 | 08 |
| AC-FIN-07 | Integer money and safe persistence | NFR-DATA-01 | BR-FIN-01 | — | T-FIN-23, T-CON-05 | 02, 08 |
| AC-FIN-08 | Ledger immutable | FR-TXN-04, 07 | BR-FIN-08, 09 | API-23, 24 | T-FIN-25 | 08 |

## 5. Security acceptance

| AC | Criterion | Requirement | Rules | API | Tests | Stage |
|---|---|---|---|---|---|---|
| AC-SEC-01 | Authentication and session controls | FR-AUTH-01..03 | BR-AUTH-01..05, 09 | API-01..03 | T-SEC-01..07, 17 | 04 |
| AC-SEC-02 | Passwords and tokens | FR-AUTH-04..06 | BR-AUTH-06..08 | API-06..08 | T-SEC-16, 19, 20; T-CON-04 | 04 |
| AC-SEC-03 | Deny-by-default authorization | FR-RBAC-03 | BR-RBAC-01, 02 | all protected | T-SEC-08, 09, 22 | 04–10 |
| AC-SEC-04 | Web attack defenses | NFR-SEC-01 | — | all | T-SEC-12..15, 21 | 04–10 |
| AC-SEC-05 | No privilege escalation | FR-RBAC-04 | BR-RBAC-03, 04, BR-EMP-03..05 | API-30..33, 37..39 | T-SEC-10, 24, 27 | 05 |
| AC-SEC-06 | Administrator always remains | FR-RBAC-04 | BR-RBAC-05, 06 | API-32, 33, 38, 39 | T-SEC-11; T-CON-03 | 05 |
| AC-SEC-07 | Safe audit and mail | FR-AUD-01 | BR-AUD-01..04, BR-AUTH-10 | — | T-SEC-25, 26 | 04 |
| AC-SEC-12 | Safe seeds and no tracked secrets | NFR-DATA-03, NFR-REPO-01 | — | — | T-SEC-18 | 02–11 |

Stage 05 owner decisions (2026-12-03) bind AC-SEC-05 and AC-SEC-06: peers with equal permissions qualify (OI-26); an actor may edit their own name and phone through API-31 but never their own role or status (Q-03, T-SEC-24); `LAST_ADMINISTRATOR` is enforced under concurrent requests (Q-04, T-CON-03); a custom role without a permission is rejected (Q-05, T-DOM-07); `allowedActions` is display-only and every operation is authorized on the server (T-UI-11, T-SEC-10).

No unresolved critical or high finding at any stage gate.

## 6. UI/UX and accessibility acceptance

| AC | Criterion | Requirement | Rules | API | Tests | Stage |
|---|---|---|---|---|---|---|
| AC-UI-01 | Matches Midnight Indigo and component system | NFR-UX-01 | — | — | T-UI-05; review against [04](04_DESIGN_SYSTEM.md) and the approved [design](../design/DESIGN_MASTER_REFERENCE.md) | 03B |
| AC-UI-02 | Responsive | NFR-UX-01 | — | — | T-UI-01 | 03B–11 |
| AC-UI-03 | States and Modal First behavior | NFR-UX-01 | — | — | T-UI-07, 08, 12 | 03B–10 |
| AC-UI-04 | Financial safety interactions | FR-TXN-06 | BR-IDM-07..09 | API-25..27, 51..55 | T-UI-09, 10; T-FIN-27; T-OPS-05, 08, 11 | 08 |
| AC-UI-05 | Permission-aware interface | FR-DSH-02, FR-RBAC-03 | BR-RBAC-01, BR-RPT-05 | API-04 | T-UI-11 | 04–10 |
| AC-UI-06 | Design record complete and visual direction approved by the owner before final UI implementation | NFR-UX-01, NFR-DOC-01 | — | — | review of [`docs/design/`](../design/README.md) and recorded approval | 03 |
| AC-A11Y-01 | Keyboard and focus | NFR-A11Y-01 | — | — | T-UI-02, 03 | 03B–11 |
| AC-A11Y-02 | Labels, contrast, reduced motion, WCAG 2.2 AA | NFR-A11Y-01 | — | — | T-UI-04..06; manual audit | 03B–11 |

## 7. Performance considerations

Targets are PROPOSED (OI-25) for the development machine with about 10,000 customers, 20,000 accounts, and 200,000 synthetic transactions. Method: a local script issues at least 200 sequential requests per endpoint after warm-up and records p95 and the machine used; no load-testing tool is added without approval. All are **NOT_TESTED**.

| AC | Target | Requirement | Rules | API | Verification | Stage |
|---|---|---|---|---|---|---|
| AC-PERF-01 | List endpoints p95 under 500 ms, using indexes | NFR-PERF-01 | — | list endpoints | measurement and `explain` | 11 |
| AC-PERF-02 | Report and dashboard endpoints p95 under 2 s | NFR-PERF-01 | — | API-40..46 | measurement | 11 |
| AC-PERF-03 | Financial operations p95 under 1 s without contention | NFR-PERF-01 | — | API-25..27 | measurement | 11 |
| AC-PERF-04 | Route-level code splitting; initial JavaScript under 300 KB compressed | NFR-PERF-01 | — | — | build output | 11 |

Access-token validation reads session, employee, and role per request; this is accepted for immediate revocation and measured.

## 8. Documentation acceptance

| AC | Criterion | Requirement | Verification | Stage | Status |
|---|---|---|---|---|---|
| AC-DOC-01 | All required documents exist; links resolve | NFR-DOC-01 | Automated file and link check | 00B | Recorded in the [Stage 00B report](../reports/STAGE_00B_REPORT.md) |
| AC-DOC-02 | IDs unique and traceable; inventories consistent | NFR-DOC-01 | Automated ID, API, and permission checks | 00B | Recorded in the same report |
| AC-DOC-03 | Status files name the last stage, approval state, branch, blockers, and next tasks, so a new session can resume | NFR-DOC-01 | Review of both files at each gate | every stage | Recorded per stage report |
| AC-DOC-04 | Versions, OpenAPI, and documents match the implementation | NFR-API-02, NFR-DOC-01, NFR-ARC-02, NFR-QA-01 | Type check, lint, CI, contract review | 01–11 | See §10 |

## 9. Repository safety acceptance

| AC | Criterion | Requirement | Verification | Stage | Status |
|---|---|---|---|---|---|
| AC-REPO-01 | No secrets, dependencies, builds, or legacy files tracked | NFR-REPO-01 | Staged-file review and secret scan | every stage | See stage reports and §10 |
| AC-REPO-02 | Independent root history on `rebuild/v2` | NFR-REPO-01 | `git log` parent and object checks | 00B | see report |
| AC-REPO-03 | Legacy branches and files unchanged; tags correct | NFR-REPO-01 | Reference and status comparison | 00B | see report |
| AC-REPO-04 | No push or merge without approval | NFR-REPO-01 | Remote reference comparison | every stage | see report |
| AC-REPO-05 | Publication blocked until legacy credential remediation is confirmed | NFR-REPO-01 | Owner confirmation | before push | OWNER_ACTION_REQUIRED |

## 10. Recorded results

Evidence is in the [Stage 01 report](../reports/STAGE_01_REPORT.md#17-acceptance-criteria-results).

| Item | Stage | Status |
|---|---|---|
| T-DOM-13 | 01 | PASS |
| T-SEC-18 | 01 (repeats through 11) | PASS for the Stage 01 file set |
| AC-FUN-13 | 01 | PASS |
| AC-REPO-01 | 01 | PASS for the uncommitted Stage 01 change set |
| AC-REPO-04 | 01 | PASS: no push or merge |
| AC-DOC-03 | 01 | PASS |
| AC-DOC-04 | 01 | PARTIAL: verified locally; GitHub Actions NOT_TESTED |

Stage 01 Closure ([closure report](../reports/STAGE_01_CLOSURE_REPORT.md#14-regression-test-results)):

| Item | Stage | Status |
|---|---|---|
| T-API-01, AC-API-01 | 01 closure | PASS |
| T-API-02, AC-API-02 | 01 closure | PASS; a malformed absolute-form request target is a recorded limitation |
| T-DOM-13, AC-FUN-13 | 01 closure | PASS (repeated) |
| T-SEC-18 | 01 closure | PASS for the final file set |
| AC-REPO-01, AC-REPO-04 | 01 closure | PASS |
| AC-DOC-03 | 01 closure | PASS |
| AC-DOC-04 | 01 closure | PARTIAL: verified locally; GitHub Actions NOT_TESTED |

Stage 02, as of the [final closure](../reports/STAGE_02_FINAL_CLOSURE.md) of 2026-11-28 (local results; GitHub Actions NOT_TESTED; details and limits in the [test matrix](../reports/STAGE_02_TEST_MATRIX.md)):

| Item | Stage | Status |
|---|---|---|
| T-DB-02 to T-DB-10, T-DB-12, T-CON-05 | 02 | PASS |
| T-DB-01 | 02 | PARTIAL: signal-driven shutdown not tested |
| T-DB-11 | 02 | PARTIAL: development maintenance role checked by definition only |
| AC-DB-01 to AC-DB-06 | 02 | PASS, with the T-DB-01 and T-DB-11 limits |
| AC-SEC-12, T-SEC-18 | 02 | PASS for the committed file set |
| AC-FIN-07 | 02 | PARTIAL: storage only; services are Stage 08 |
| T-SEC-27 | 02 | NOT_TESTED: due in Stages 04 and 05 |

Stage 03, design, as of the [final closure](../reports/STAGE_03_FINAL_CLOSURE.md) of 2026-11-28:

| Item | Stage | Status |
|---|---|---|
| AC-UI-06 | 03 | PASS: design record complete; visual direction approved by the owner on 2026-11-28; a later safety change awaits inspection |
| AC-UI-01 to 03, AC-A11Y-01, 02, T-UI-01 to 08 | 03 | NOT_TESTED at that closure: no production component existed; superseded by the Stage 03B results below |
| AC-UI-04, T-FIN-27 | 08 | NOT_TESTED |

Stage 03B, as of the [final closure](../reports/STAGE_03B_FINAL_CLOSURE.md) of 2026-11-29 (shell and shared components; installed Microsoft Edge; GitHub Actions NOT_TESTED):

| Item | Stage | Status |
|---|---|---|
| T-UI-01 to T-UI-08 | 03B | PASS for the shell and components, in installed Edge |
| AC-UI-01 | 03B | PASS: owner visual approval, with recorded deviations |
| AC-UI-02 | 03B | PASS in installed Edge; physical devices and other browsers NOT_TESTED |
| AC-UI-03 | 03B | PARTIAL: component states pass; feature pages and T-UI-12 continue through Stage 10 |
| AC-A11Y-01, AC-A11Y-02 | 03B | PARTIAL: automated checks pass; manual audit and screen readers NOT_TESTED |
| AC-PERF-04 | 03B (due 11) | PARTIAL at 03B (no route-level splitting then); resolved in Stage 11, see below |

Stage 05, as of the [final closure](../reports/STAGE_05_FINAL_CLOSURE_REPORT.md) of 2026-12-03 (local results on Windows 11 with installed Edge; owner manual acceptance 16 of 16 PASS, owner-reported; GitHub Actions NOT_TESTED):

| Item | Stage | Status |
|---|---|---|
| AC-FUN-02; T-DOM-05, T-DOM-06 | 05 | PASS |
| AC-FUN-03; T-DOM-07, T-DOM-11 | 04, 05 | PASS |
| AC-SEC-05; T-SEC-10, T-SEC-24, T-SEC-27 | 05 | PASS |
| AC-SEC-06; T-SEC-11, T-CON-03 | 05 | PASS |
| T-CON-02, T-CON-07, T-SEC-19 | 05 | PASS |
| AC-SEC-03, AC-SEC-04; T-SEC-08 route walker | 04–10 | PASS for the Stage 04 and 05 routes; repeats through Stage 10 |
| AC-SEC-02, AC-FUN-01 | 04, 05 | PARTIAL: S4-9 DEFERRED, screening NOT_TESTED |
| T-UI-11, T-UI-12 | 05–10 | PASS for EMP-01 and ROL-01 to ROL-03; continue through Stage 10 |
| AC-UI-02, AC-UI-03, AC-A11Y-01, AC-A11Y-02 | 03B–11 | PARTIAL: Stage 05 pages pass the automated responsive and axe checks and the owner's responsive and keyboard checks; screen readers, other browsers, and physical devices NOT_TESTED |
| T-SEC-18 | 05 | PASS for the Stage 05 file set (12 synthetic matches) |

Stages 06 and 07, as of the final closures of 2026-12-03 ([Stage 06](../reports/STAGE_06_FINAL_CLOSURE_REPORT.md), [Stage 07](../reports/STAGE_07_FINAL_CLOSURE_REPORT.md); local results on Windows 11 with installed Edge; owner manual acceptance owner-reported):

| Item | Stage | Status |
|---|---|---|
| AC-FUN-04; T-DOM-01, T-DOM-02 | 06 | PASS |
| T-CON-08 (stale customer edit, P6-03) | 06 | PASS (database tests; owner checks T14 to T16 with two employees and two browsers) |
| T-SEC-28 (acknowledgement without `customers.view`, P6-04) | 06 | PASS by automated tests; the manual check T17 is PARTIAL PASS: the UI closed the dialog on the revoked permission, so the API answer was not exercised by hand |
| AC-FUN-06; T-DOM-03, T-DOM-04, T-CON-01, T-FIN-20 | 07 | PASS (T-FIN-20 automated only: no balance can be created before Stage 08) |
| AC-FUN-05 | 06–08, 10 | PARTIAL: the profile's Personal information and Accounts sections pass; Transactions (Stage 08) and Activity (Stage 10) follow |
| AC-SEC-03, AC-SEC-04; T-SEC-08 route walker | 04–10 | PASS for the routes through Stage 07; repeats through Stage 10 |
| T-UI-11, T-UI-12 | 05–10 | PASS for CUS-01 to CUS-03 and ACC-01 to ACC-03 with their dialogs; continue through Stage 10 |
| AC-UI-02, AC-UI-03, AC-A11Y-01, AC-A11Y-02 | 03B–11 | PARTIAL: Stage 06 and 07 pages pass the automated responsive and axe checks and the owner's responsive and keyboard checks (T31 accepted without separate evidence); screen readers, other browsers, and physical devices NOT_TESTED |
| T-SEC-18 | 06, 07 | PASS (45 matches, all classified synthetic or non-secret; none on a Stage 07 line) |


Stage 08, as of the [final closure](../reports/STAGE_08_FINAL_CLOSURE_REPORT.md) of 2026-12-05 (local results on Windows 11 with installed Edge; owner manual acceptance partial and owner-reported, T15 to T25 waived):

| Item | Stage | Status |
|---|---|---|
| AC-FUN-07; T-FIN-01 to 27; T-OPS-01 to 14 | 08 | PASS (automated); owner manual evidence for deposit, transfer, double click, suspended customer, closure refusal, concurrent withdrawals, offline registration |
| AC-FIN-01 to AC-FIN-08 | 08 | PASS (database tests on the real replica set; AC-FIN-01 also by the owner's two-browser check T12d) |
| AC-DB-02 | 02, 08 | PASS: ten collections; the owner verified the development schema after provisioning |
| AC-UI-04, T-FIN-27 | 08 | PASS by automated tests; the manual recovery checks T15 to T21 were waived |
| T-UI-09, T-UI-10, T-UI-11 | 08 | PASS for the Stage 08 screens |
| AC-FUN-05 | 06–08, 10 | PARTIAL: Transactions section delivered; Activity follows in Stage 10 |
| AC-UI-01 for the Stage 08 screens | 08 | NOT_TESTED_MANUALLY: owner visual check waived |
| AC-UI-02, AC-UI-03, AC-A11Y-01, AC-A11Y-02 | 03B–11 | PARTIAL: automated responsive, axe, and keyboard checks pass; manual checks waived; screen readers, other browsers, and physical devices NOT_TESTED |
| T-SEC-18 | 08 | PASS (only synthetic fixtures) |

Stage 09, engineering verification of 2026-12-05 ([report](../reports/STAGE_09_REPORT.md); local results on Windows 11 with installed Edge; owner manual acceptance pending):

| Item | Stage | Status |
|---|---|---|
| AC-FUN-08; T-DOM-10, T-DOM-11, T-SEC-23 | 09 | PASS (automated: unit, database on the real replica set, component, end to end); owner manual acceptance pending |
| AC-FUN-09 | 09 | PASS (automated); owner manual acceptance pending |
| AC-SEC-03; T-SEC-08 route walker | 04–10 | PASS for the routes through Stage 09 (51 guarded routes) |
| AC-UI-02, AC-UI-03, AC-A11Y-01, AC-A11Y-02 | 03B–11 | PARTIAL: DSH-01 and RPT-01 to 04 pass the automated responsive (1440, 768, 390, 320 px), axe, and keyboard checks; screen readers, other browsers, and physical devices NOT_TESTED |
| T-SEC-18 | 09 | PASS (2 known synthetic fixtures) |

Stage 09, as of the [final closure](../reports/STAGE_09_FINAL_CLOSURE_REPORT.md) of 2026-12-05 (supersedes "owner manual acceptance pending" above): AC-FUN-08 and AC-FUN-09 PASS by automated evidence; the 14 manual checks are NOT_TESTED_MANUALLY / OWNER_WAIVED; OI-05, OI-06, OI-15 APPROVED (D9-01); AC-UI-01 for DSH-01 and RPT-01 to 04 NOT_TESTED_MANUALLY (owner visual check waived).

Stage 10, as of the [final closure](../reports/STAGE_10_FINAL_CLOSURE_REPORT.md) of 2026-12-06 (local results; owner manual checks OWNER_WAIVED):

| Item | Stage | Status |
|---|---|---|
| AC-FUN-05 (settings), AC-FUN-10 (audit viewer), AC-FUN-11, AC-FUN-12 (profile and password); T-DOM-08, T-DOM-09, T-DOM-12, T-SEC-26 | 10 | PASS (automated: unit, database, component, end to end, UI); manual checks OWNER_WAIVED |
| AC-SEC-03; T-SEC-08 route walker | 04–10 | PASS: 54 guarded routes |

Stage 11, as of the [final report](../reports/STAGE_11_FINAL_CLOSURE_REPORT.md) of 2026-12-06:

| Item | Stage | Status |
|---|---|---|
| AC-PERF-04 | 11 | PASS: every section route is lazy; the initial JavaScript, including the preloaded chunks of `index.html`, is 268,065 bytes gzipped (limit 300 KB) |
| AC-PERF-01, AC-PERF-02, AC-PERF-03 | 11 | NOT_TESTED: no p95 measurement under load was run. Index evidence (`explain`) exists for customers and accounts only. Required before any deployment |
| AC-UI-02, AC-UI-03, AC-A11Y-01, AC-A11Y-02 | 11 | PARTIAL: automated checks pass for every route (axe, keyboard, touch, responsive 320 to 2560); human accessibility audit, screen readers, other browsers, and physical devices NOT_TESTED |
| AC-FUN-01, AC-SEC-02 | 11 | PARTIAL: S4-9 compromised-password source DEFERRED |
