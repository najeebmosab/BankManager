# Stage 04 — Authentication and authorization: stage report

Date: 2026-12-01. Branch `rebuild/v2`, HEAD `db337765491055505be4fc5e725c7e5a5796e462`. **All Stage 04 work is uncommitted and nothing was pushed. The owner has not approved the stage.**

Result, exceptions, and the owner's decisions: [final closure report](STAGE_04_FINAL_CLOSURE_REPORT.md). Evidence per test: [test matrix](STAGE_04_TEST_MATRIX.md).

## 1. Delivered

| Area | Content |
|---|---|
| API | API-01 to 08: sign-in, sign-out, token renewal, own profile (read and update), forgot password, reset and activation, password change. OpenAPI describes them (not served in production) |
| Sessions | Short access token held in memory by the client; rotating refresh cookie with a keyed hash, grace window, reuse detection, absolute 24-hour or 7-day expiry; immediate revocation |
| Authorization | Deny-by-default route registry, authentication and permission middleware, authority functions for Stage 05; permission keys only, no role-name checks |
| Web defences | Exact origin and a custom header on cookie routes, refusal of other websites' requests before any limit, JSON content type, rate limits per address, session, and employee |
| Audit | Writer with a field allowlist and redaction, in the same transaction as the change |
| Mail | Development adapter writing JSON files inside `.local/`, readable by the current Windows account |
| Tools | `npm run auth:secrets`, `npm run db:seed-admin` |
| Client | Sign-in, forgot password, reset and activation, session restore and its failures; session provider with multi-tab coordination; protected routes and permission gates; real sign-out; development proxy for `/api` |
| Data | No schema, index, or validator change |
| Dependencies | No new one. `cross-spawn` 7.0.6 to 7.1.2 in the lockfile only, for a critical advisory |

Not delivered, by scope: employee and role administration, employee creation (05), profile and password pages (10), every banking feature.

## 2. Work packages and gates

| WP | Content | Status |
|---|---|---|
| 0 | Baseline | PASS |
| 1 to 4 | Server | PASS |
| 5 | Gate G1: server security review and fixes | PASS |
| 6 | Client | PASS |
| 7 | Gate G2: real end to end, multi-tab, visual comparison, accessibility | PASS (closed by the main agent) |
| 8 | Gate G3: independent reviews, fixes, final regression, run preparation, documents | PASS with the exceptions of the [closure report](STAGE_04_FINAL_CLOSURE_REPORT.md) |

## 3. Decisions

Approved before the start: S4-1 to S4-14 with **S4-9 deferred**, and D1 to D4. During the stage: M-1 (owner), and the decisions taken under the owner's delegation of 2026-12-01 (visual differences and copy; review findings, including R3-13). All are in the [decision register](../progress/STAGE_04_DECISION_REGISTER.md).

## 4. Deviations and additions

| Item | Note |
|---|---|
| Interface additions not in the approved design | Listed in the [design approval status](../design/DESIGN_APPROVAL_STATUS.md#stage-04-production-additions-not-in-the-approved-design); the owner has not inspected them |
| Visual differences | [Visual comparison](STAGE_04_VISUAL_COMPARISON.md) |
| Product name in place of the bank name | The settings API arrives in Stage 10 |
| Server additions | A per-instance memory of permanently ended sessions; audit entity `Session` for sign-out and reuse; the mail adapter lives in `modules/auth` (07 §4) |
| Process deviations | One server agent once ran an editing script with the global Node.js 24.8.0. The client agent once ran two browser runs at the same time. Two test timeouts were widened because of machine load (`startup.test.ts` to 30 s, a rate-limit window to 2 s) and client tests are limited to two workers; no assertion was weakened. One background browser run was stopped by the system for low memory and completed later |

## 5. Notes for later stages

| Stage | Note |
|---|---|
| 05 | Decide OI-26 and Q-03 first. `employee.deactivation.ts` has no caller yet; keep the orchestration in one owning service (R2-6). Protected-role and last-administrator rules |
| 05, 08 | A re-sign-in discards requests in flight (R3-9). Bound `normalizeDescription` in `shared/idempotency.ts` before any route reaches it |
| 10 | Profile and password pages; the bank name; AUTH-01 `password-changed` |
| 11 | Screen readers, other browsers, physical devices |
