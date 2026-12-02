# Stage 04 — WP8 independent review reports (2026-12-01)

The final reports of the five read-only reviewers, as they returned them. They are reviewer output, not owner decisions, and describe the source **at the time of each round**. The disposition of every finding is in [the checkpoint, section 000-A](STAGE_04_SESSION_CHECKPOINT.md).

## R1 — Authentication and authorization security — round 1 (2026-12-01T12:04Z)

R1 security review, Stage 04 server. Read-only; nothing was run, so all test behaviour is unexecuted by me.

**Verdict: PASS** (no Critical or High; 1 Medium, 2 Low, 2 Info).

**N-1: PASS (fixed).** `server/src/middlewares/ip-rate-limit.ts:41-54` counts only when the token is signature-valid, no actor exists, `toAppError(error).status < 500`, and headers are unsent. By reading: database-unavailable errors map to 503, unknown errors give `undefined` (not counted), and the only 409 source (transactions) runs after an actor exists. Requests already counted on arrival have a non-"valid" status, so there is no double count. Regression tests for 503, 500 and 401 exist in `server/src/tests/rate-limit.test.ts` (read, not run).

**M-1: PASS, with the residuals R1-1 to R1-3.** I found no bypass of the two refusals.
- Verified by reading: both refusals precede every limiter and body parsing.
- The matcher and the real router use the same library, route list and defaults, so case, trailing slash, HEAD and absolute-form targets cannot diverge.
- A foreign page cannot consume the login, refresh, forgot or reset limits.
- Preflights end in `cors` before the check and are uncounted (previously accepted).
- The Vite dev and preview proxy keeps `Origin` (`changeOrigin: false`). The client uses the default fetch mode, so `Referrer-Policy` does not null `Origin`. A split-origin CORS client sends the client `Origin`.
- Inference, not browser-tested: browser behaviour for `Sec-Fetch-Site` and `Origin`.

**R1-1 (Medium): an exhausted shared "other" limit blocks sign-out and token renewal.**
- Location: `ip-rate-limit.ts:104,119,134-135`; `server/src/modules/auth/auth.routes.ts:40-45` (logout has no `ipLimit`); `client/src/features/auth/session-controller.ts:246,327`.
- Scenario: 300 "other" requests from one branch address in 15 minutes. Sources include any local non-browser client, a no-metadata browser (R1-2), or ordinary expired access tokens, since each parallel request with an expired token counts.
- An expired-token request then answers 429 instead of 401 `TOKEN_EXPIRED`. The client renews only on `TOKEN_EXPIRED`, so signed-in users cannot continue although refresh has its own budget.
- Logout answers 429 before the controller, so the session is not revoked and the cookie is not cleared. Others at that desk keep a live session.
- The code path is verified by reading. How likely organic exhaustion is at branch scale is inference.
- This follows spec 11 §11 ("missing or invalid token", logout without its own row) and predates the M-1 fix.
- Suggested fix (changes S4-11, needs an owner decision): do not count signature-verified expired tokens, or always answer them `TOKEN_EXPIRED`; give logout its own bucket or never refuse an authentic logout.

**R1-2 (Low): the M-1 residual is wider than documented.**
- Location: `ip-rate-limit.ts:100,119`; `docs/specifications/11_SECURITY_ARCHITECTURE.md:153`.
- Scenario: in a browser without fetch metadata (or plain HTTP to a non-local host), a foreign page can also send simple `POST`s with a foreign `Origin` to unmatched paths or Bearer routes (for example `/api/v1/auth/change-password`). `isClientOnly` is not true there, so they count as "other". The spec says only `GET` requests can.
- The spec also says sign-out stays protected. Foreign logout requests are refused, but the bucket logout shares can still be used up (R1-1).
- Suggested fix: when `Sec-Fetch-Site` is absent and `Origin` is present and differs from the client origin, refuse before counting. This keeps same-origin API-docs calls in modern browsers working. Add a test and correct the spec text. If not changed, correct the text only.

**R1-3 (Low): some legitimate navigations are now refused.**
- Location: `ip-rate-limit.ts:63-66,100-103`.
- Scenario: following a link from another site to `/api/docs`, `/api/openapi.json` or `/health` (for example from `localhost:5173` to `localhost:3000` or `127.0.0.1:3000`) sends no `Origin` and a `same-site` or `cross-site` mark, giving a 403 JSON response. Typing the URL works. Monitors and curl are unaffected, and I found no client link to the docs.
- This matches the approved "every path" rule. Suggested fix: record it as an accepted effect; an exemption would need an owner decision.

**R1-4 (Info): recovery CSRF control sits in the rate-limit middleware.**
- Location: `auth.routes.ts:61,68`; `server/src/middlewares/route-registry.ts` (`guardsFor`).
- Forgot and reset declare `csrf: false`; their `Origin` rule exists only in `ipRateLimits`. A later refactor of the limiter could silently drop it, although the M-1 tests would catch the current routes.
- Suggested fix: enforce it as a route guard too (keeping the early refusal), or state the dependency next to the declaration.

**R1-5 (Info): OpenAPI omission.**
- Location: `server/src/docs/openapi.ts` (`operation`).
- Bearer operations and health do not list 403 `CSRF_REJECTED`, although spec 10 now says any request of another website can receive it. Add it or note it globally.

**No finding** (by reading code): JWT validation (pinned HS256, issuer, audience, required claims, zero tolerance); refresh MAC, rotation, grace and reuse with transactional audit; sign-in, password-change, reset and deactivation revocation ordering; ended-session cache; absolute expiry and Remember Me cookie; cookie attributes; deny-by-default registry and permission check; no role-name checks (protection uses `systemKey` / `isProtected`); `authority.ts` against spec 11 §8 (not yet wired to routes; its equal-permission rule is OI-26, flagged as PROPOSED in the code); verified-only rate-limit keys and sign-in counting; token consumption; identical forgot-password answer; sign-in enumeration equalisation (timing not measured); password policy; strict schemas and DTOs; secret fields excluded by default; logging and error redaction; auth environment checks and production refusal; secret tooling; mail adapter; docs disabled in production.

**Limits of this review:** no runtime, timing or browser verification; `auth-env.test.ts`, the database tests and most unit tests were not examined; the client was only checked where it bears on R1-1 and M-1. Compromised-password screening remains not provided (S4-9 deferred).

## R1 — Authentication and authorization security — round 2 (2026-12-01T12:38Z)

R1 re-review, read-only (file reads and git diff; I ran no tests, so your results are not independently confirmed).

**Overall: PASS.** No Critical, High or Medium open.

| Item | Verdict |
|---|---|
| R1-1 | Resolved. `logout` uses `logoutByIp` (300). Genuine expired tokens use `expiredTokenByIp` (1000), with no double count in `limitUnverifiedBearer`, so exhausting "other" no longer blocks sign-out or renewal. |
| R1-2 | Resolved. `isFromElsewhere` refuses a foreign `Origin` without fetch metadata before any counter. The remaining no-`Origin` GET case is documented in 11 §11. |
| R1-3 | Accepted and documented (11 §11). |
| R1-4 | Resolved by the comment in `auth.routes.ts`. |
| R1-5 | Resolved for the authentication operations. `/health` still lists only 200 and 500 (Info). |
| R2-1 | Resolved. The startup check runs inside the configuration `try`, and the Playwright configuration sets both origins to the same value. |
| R2-2 | Resolved. An exhausted transaction with an unavailable-database cause maps to 503 `SERVICE_UNAVAILABLE`; conflicts stay 409 and unknown commits are unchanged. |
| R2-3 | Partly resolved, see R1-6. The fixed reason is logged and carries no path or token. |
| R4-1 | Resolved by reading. `claimLiveSession` writes the live session inside the transaction, so a concurrent revocation conflicts or makes the claim fail with 401. |

**New or unresolved**

**R1-6 (Low): the mail failure's cause code is never logged for file-system errors.**
- Location: `server/src/modules/auth/recovery.service.ts` (`code: mailFailure ? describeDatabaseError(mailFailure.cause).code : code`); `server/src/shared/database-errors.ts`, `errorCode`.
- `errorCode` returns only numeric or bigint codes. Node file errors have string codes (`EACCES`, `ENOSPC`, `EPERM`), so `code` is `undefined`.
- Scenario: the outbox write fails on a full disk or denied access, and the log shows "The message could not be written." with no cause.
- Fix: read a string `code` from the cause, limited to a pattern such as `^E[A-Z0-9]+$`, and assert it in a test. Verified by reading.

## R2 — Backend architecture and business rules — round 1 (2026-12-01T12:03Z)

**R2 review: Stage 04 backend architecture and business logic. Overall: PASS** (no Critical, High, or Medium findings in my scope).

Static, read-only review of uncommitted work (HEAD db33776). Nothing was executed, so all runtime behaviour is NOT_TESTED by me.

**Verified conformant (by reading code):**
- API-01 to 08: paths, bodies, success statuses (including 202 for API-06), documented error codes, the Me and credentials DTOs, and cookie set, clear and untouched behaviour match 10 §3.
- BR-AUTH-01 to 05 and 07 to 10 and BR-EMP-08 logic as implemented. BR-AUTH-06 apart from the deferred list (S4-9).
- State changes behind these endpoints audit in the same transaction. Refresh rotation itself writes no entry, and no catalog action exists for it.
- The error mapping, production refusals in `config/auth-env.ts`, mail adapter preconditions, and the bounded shutdown order.
- The administrator seed: no default credential; `SEED_ADMIN_*` is captured before `.env` loads; it checks mode, loopback, database, replica set and application role; it is one guarded transaction; it never modifies an existing employee. Statically it looks usable for creating the first development administrator.
- A pattern search found no `any` or `@ts-ignore`. The one `as unknown as` hit is in a test; the production casts I saw are on database command results.

**Findings**

**R2-1, Low, verified in code.** `server/src/config/auth-env.ts:126-163`, `server/src/server.ts:25-35`, `server/src/middlewares/ip-rate-limit.ts:114`.
- `APP_BASE_URL` and `CLIENT_ORIGIN` are never compared.
- Scenario: `APP_BASE_URL=http://127.0.0.1:5173` with `CLIENT_ORIGIN` left at its default `http://localhost:5173`. The server starts and mails reset and activation links on 127.0.0.1. The page opened from a link then posts with that `Origin`, and API-07 answers 403 `CSRF_REJECTED`. Every recovery link is unusable, with no startup hint. The browser step of this scenario is inferred.
- Fix: refuse startup when `APP_BASE_URL !== CLIENT_ORIGIN`, at least outside production, or record why they may differ. Add a configuration test.

**R2-2, Low, inferred from driver behaviour, not executed.** `server/src/shared/transaction-runner.ts:153-155`, `server/src/middlewares/error-handler.ts:30-41`, `server/src/modules/auth/auth.service.ts:201`.
- If the driver labels a network or selection failure inside a transaction body as `TransientTransactionError`, exhaustion becomes `CONCURRENT_MODIFICATION`.
- Scenario: logout during a database outage answers 409 "conflicted with concurrent changes" instead of 503 `SERVICE_UNAVAILABLE`, which misleads the client and operator. The cookie is still cleared and the session stays live.
- Fix: when the cause satisfies `isDatabaseUnavailable`, map it to 503. Confirm with a test first.

**R2-3, Low, verified.** `server/src/modules/auth/recovery.service.ts:102-108`, `server/src/modules/auth/file-mail.ts:149`.
- A failed mail write is logged only as `error: "MailError"` with no code. The underlying cause (`ENOSPC`, `EACCES`, an outbox refusal reason) is dropped.
- Scenario: the caller gets 202, the token and its 5-minute cooldown are stored, no mail appears, and the log cannot say why. `server.ts:64` likewise omits the cause code at startup.
- Fix: log the `MailError` message (fixed project text) and the cause's `code` only.

**R2-4, Info, verified.** `server/src/seeds/administrator.ts:161`, `server/scripts/db/cli.ts:79-81`, `server/scripts/db/lib/report.ts:5-12`.
- A protected-role holder with the same email returns `unchanged` ("the administrator already exists") even if inactive or not activated. This conforms to S4-14, but the owner may believe sign-in will work. Consider saying so in the message.
- In index blocklist mode, an unreadable file raises `AppError`, which prints only `Failed: {"name":"AppError"}`.

**R2-5, Info, verified; already listed as package 8 documentation work.**
- The `10_API_CONTRACTS.md` header still says only API-50 is implemented.
- `06_SYSTEM_ARCHITECTURE.md` still says authentication and rate limiting are not implemented and the proxy is not configured.
- A search of `README.md` and the database setup document found no `auth:secrets` or `seed-admin`. The only run instructions I saw are the unverified draft in resume plan §6.

**R2-6, Info, verified.** `server/src/modules/employees/employee.deactivation.ts:11` has no non-test caller (intended for Stage 05). It also makes `employees` import `auth` while `auth` imports `employees`. This is a module-level cycle, not a file cycle. Stage 05 should keep the orchestration in one owning service.

Threats and rate limiting (R1) and MongoDB integrity and isolation (R4) were not assessed.

## R3 — Client architecture, UI, and accessibility — round 1 (2026-12-01T12:03Z)

**R3 review of Stage 04 client: PASS** (no Critical or High findings). Static, read-only review: no tests, build or browser run, no files changed, and `.env` and secrets not opened. `test-results/ui-captures` does not exist, so I did no visual re-comparison. Paths are under `C:\Dev\BankManager\client\src\`.

**Findings**

**R3-1, Medium. A stale "still signed in" toast survives a later sign-out and the next user.** Verified. `app/AppShell.tsx:41-42`, `components/ui/toast.tsx:36-40`, `app/AppProviders.tsx:18`.
- Scenario: sign-out fails, raising a danger toast with infinite duration. The retry succeeds. The sign-in page then shows "You are signed out" and also "You are still signed in". `ToastProvider` sits above the router and nothing dismisses entries at a user boundary, so the toast also stays for the next employee on a shared computer. Later user-specific toasts would leak the same way.
- Fix: clear all toasts at each user boundary, and dismiss this one when a new sign-out starts. Add a fail-then-succeed test.

**R3-2, Medium. A signed-in browser silently discards a reset or activation link.** Verified; already noted as undecided in checkpoint line 253. `features/auth/PublicOnlyRoute.tsx:22-26`, `app/routes.tsx` (`/reset-password`).
- Scenario: a new employee opens the activation link on a browser where a colleague is signed in. They land on the colleague's first page with no explanation, and the token has left both the address and memory. A sign-in from another tab mid-typing does the same. A failed session restore also blocks this page, although reset needs no session.
- `05_UI_UX_SPECIFICATION.md:45` says "Public with token".
- Fix (owner decision): render the reset page regardless of session, or show an explicit "sign out to use this link" state that keeps the token.

**R3-3, Low. Sign-out has no pending feedback.** Verified. `app/AppShell.tsx:40-43`.
- The menu closes and nothing changes while the call waits for the lock and up to 20 s for the server. The employee may walk away with data on screen.
- Fix: show a busy "Signing out…" state.

**R3-4, Low. Sign-out from an unknown address does not open sign-in.** Verified by code. `features/auth/RequireSession.tsx:34`.
- On the in-shell 404, signing out (here or in another tab) shows the anonymous 404 without "You are signed out". SHL-04 says sign-out opens sign-in.
- Fix: return `anonymous` only when the reason is not `signed-out`.

**R3-5, Low. Focus is lost after sign-in.** Verified by code; known in the checkpoint. `layouts/use-route-focus.ts:13-15`.
- The shell mounts fresh, so the arrival counts as the first page. Focus falls to `body` and screen-reader users hear nothing.
- Fix: focus the page `h1` when arriving from sign-in.

**R3-6, Low. The old notice returns while resubmitting.** Verified. `features/auth/pages/SignInPage.tsx:101`, `components/forms/use-form-submission.ts:81`.
- After a failed attempt, resubmitting clears the failure, so "You are signed out" or "Your session ended" reappears and is re-inserted during "Signing in…". The card shifts, and the success message is misleading.
- Fix: hide the notice once any submission has been made, except where AUTH-05 requires it during the first submit.

**R3-7, Low. "Your permissions changed" can be false.** Verified. `features/auth/session-controller.ts:272`.
- Any 403 `FORBIDDEN` followed by `/auth/me` sets the banner, even when role and permissions are identical. No feature request triggers it yet.
- Fix: set the flag only when the permissions or role differ.

**R3-8, Low. Some announcements are unreliable.** Code verified; screen-reader behaviour inferred and untested. `SignInPage.tsx:60-63`, `components/feedback/EmptyState.tsx:49`.
- The session-ended notice is a live region mounted already filled, while focus goes to the `h1`, so AUTH-05 "announced on arrival" may not happen.
- A failed restore retry leaves the alert text unchanged, so nothing says it failed.
- Fix: link the notice to the heading with `aria-describedby`; announce the retry result in a persistent live region.

**R3-9, Info. Same-employee re-sign-in discards in-flight results.** Verified. `session-controller.ts` `onMessage` raises the epoch even for the same employee. Their pending requests fail with `SESSION_CHANGED` and queries are not retried. Revisit before Stage 05 data and financial flows.

**R3-10, Info. Password reveal stays on after a failed sign-in.** Verified. `components/forms/PasswordInput.tsx:22`. The retyped password shows in clear text. Consider resetting the toggle.

**R3-11, Info. The lock-wait comment is wrong in the worst case.** `features/auth/tab-coordination.ts:44`. One locked renewal can take three 20 s calls plus delays, over the 30 s cap. A waiting tab then proceeds without the lock. The server remains the safeguard; correct the comment or the cap.

**Checked with no finding**
- **Token:** held only in the controller closure. No storage or tab message carries it; the only storage use found is the sidebar preference.
- **Session races (code reading):** single in-flight renewal; two conflict retries; stale epochs discarded; one retry after `TOKEN_EXPIRED`; sign-out succeeds only on server confirmation; query and mutation caches cleared on session end and employee change.
- **Return path:** no open redirect found.
- **Reset token:** removed with history replace, kept in memory, sent only in the body.
- **Origin and CSRF:** login, refresh and logout send the header; forgot and reset do not, which matches specification 11 §10. All are `fetch` POSTs. That they carry `Origin` despite the `no-referrer` meta is inferred from the Fetch standard (default `cors` mode).
- **`CSRF_REJECTED`:** it never signs the user out and is reported. Sign-out shows the generic "check your connection" text.
- **Error reporting:** allowlisted values only.
- **Double submission:** guarded by a ref.
- **Today's corrections:** footer, "Trying again…" and word joiner look correct in code; rendering not re-verified.
- **Vite proxy:** loopback HTTP only.

## R3 — Client architecture, UI, and accessibility — round 2 (2026-12-01T12:39Z)

**R3 re-review: PASS.** No Critical, High or Medium problems open. Checked by file reads and `git diff` only. I ran nothing; the test results are yours, and browser batches are still pending.

**Verdicts**
- **R3-1: Fixed.** `clear` is stable and runs when AppShell unmounts, including on an employee change (keyed tree). A new attempt dismisses the earlier failure toast. Two edge cases are in R3-12.
- **R3-2: Fixed.** The reset page no longer needs or starts a session, so a cold link triggers no refresh or tab listener. The token is still removed from the address, kept in memory and sent only in the body. Tab messages cannot replace the page. Residual: R3-13.
- **R3-3: Fixed.** The banner shows while sign-out is pending.
- **R3-4: Fixed.** A deliberate or cross-tab sign-out on an unknown address goes to sign-in.
- **R3-5: Fixed.** The first heading is focused on arrival. The marker stays in that history entry, so a reload there focuses the heading again (harmless).
- **R3-6: Fixed.** The notice stays hidden after a refusal and remains during the first submit.
- **R3-7: Fixed.** It compares role ID, role name and the permission set, and keeps an unread notice.
- **R3-11: Fixed.** The comment is now accurate.
- **R3-8, R3-9, R3-10:** unresolved, recorded as limitations (Low, Info, Info).
- **`maxWorkers` and the single reload in `open`:** no problem found. The reload happens only after `ERR_NETWORK_CHANGED`, once, with a warning.

**New or residual**

**R3-12, Low. The sign-out failure toast can still be duplicated or false.** Verified by code. `client/src/app/AppShell.tsx` (`signOut`), `client/src/features/auth/session-controller.ts` (`signOut`, `end`).
- Choosing "Sign out" twice while pending returns the same promise to two callbacks. A failure then shows two toasts, and the next attempt dismisses only the one in the ref.
- If the session ends while the request is pending (another tab's sign-out, or a definitive 401) and logout then fails, the callback toasts after the shell has unmounted. The sign-in page says "You are still signed in", although this tab is signed out.
- Fix: return early while signing out, and toast only if `controller.getState().status === 'signed-in'`.

**R3-13, Low (owner or product decision). Links leaving the reset page still hand over to a signed-in colleague.** Inferred from the route code. `ResetPasswordPage.tsx` (`Saved`, `InvalidLink`, `BackToSignIn`), `PublicOnlyRoute.tsx`.
- On a colleague's browser, "Go to sign in" after "Password saved" restores the colleague's session and opens their first page without explanation. The new employee cannot sign in until that session is signed out.
- "Request a new link" redirects the same way, so no new link can be requested there.
- Fix: say that someone else is signed in on this browser and offer sign-out, or let `/forgot-password` work regardless of session. Otherwise record it as a limitation.

## R4 — MongoDB security, data integrity, and database isolation — round 1 (2026-12-01T12:03Z)

## R4 MongoDB security and data integrity review, Stage 04

**Overall: PASS.** No Critical, High or Medium findings. This was a static, read-only review. Nothing was executed, so runtime behaviour and test results are NOT_TESTED by me.

Paths are under `C:\Dev\BankManager\`.

### Findings

**R4-1, Low. `server\src\modules\auth\self-service.ts:36-49`**
- **Issue:** the profile update transaction rechecks employee status and activation, but not whether the requesting session is still live. `changePassword` does recheck it (lines 83-85).
- **Scenario:** a stolen access token sends `PATCH /auth/me` and passes `authenticate`. A logout, password reset or password change commits before the profile transaction starts. The name or phone is still changed and audited after the revocation. The window is milliseconds and only these own-profile fields are affected.
- **Fix:** inside the transaction, make a conditional write on the actor's session (`_id`, `revokedAt: null`, unexpired) and throw `sessionRevoked()` if nothing matches. A write, not a read, is needed to conflict with a concurrent revocation. 08 section 7 has no row for profile update, so record the added coordination write.
- Verified by code reading.

**R4-2, Info. `server\src\modules\auth\auth.service.ts:70-94`**
- **Issue:** when sign-in replaces the session named by a presented cookie, possibly another employee's, the only audit entry is `auth.login.succeeded` for the new employee.
- **Scenario:** an investigator cannot link the other employee's `replaced_at_sign_in` revocation to an actor or request from the audit log. Only the session's `revokedAt` and reason remain, until TTL removal.
- **Fix:** none required if intended. The BR-AUD-02 catalogue has no such action, while the wording in 08 section 7 ("that session and its audit entry") could be read either way. Owner clarification if wanted. Verified.

**R4-3, Info. `auth.service.ts:67-69`, `server\src\shared\transaction-runner.ts:169`**
- **Issue:** concurrent sign-ins of one account all write the same employee document.
- **Scenario:** a large enough burst could use all 5 body attempts and answer 409 `CONCURRENT_MODIFICATION` to a valid sign-in. It fails closed and nothing partial is written. This follows from the approved design.
- Inferred; no change suggested.

**R4-4, Info. `server\src\server.ts:26-33`, `playwright.config.ts:49-62`**
- **Issue:** the e2e API server loads the root `.env` before the generated credential file, and existing variables win. `TEST_MONGODB_*` values there would redirect it, and the server does not pin the test port.
- **Limit:** it still requires 127.0.0.1 and a `_test` database name, and the server has no drop path. The destructive data tool ignores those variables and reads the credential file. So the development database is not reachable by name, and I found no harmful path.
- Optional fix: set or clear these variables for the e2e server. I did not open `.env`. Verified in code.

### Checked and found sound (verified in code)

- **Transactions:** every operation inside the sign-in, logout, reuse, recovery, reset, password change, profile and administrator seed bodies receives the session. Bodies have no external effects; mail is sent after commit.
- **08 section 7:**
  - The sign-in, token issuance, token consumption and password change writes match, with their conditions in the update filters.
  - Deactivation bumps the version and revokes sessions in one caller-supplied transaction. The guard, authority checks and audit are explicitly left to Stage 05.
  - The administrator seed takes the guard before any write and touches the role. Its earlier reads share the snapshot, so a concurrent guarded change conflicts.
- **Races:**
  - Rotation is one conditional update (`_id`, current hash, not revoked, unexpired), so it cannot revive a revoked session.
  - Sign-in against reset, change or deactivation conflicts on the employee version.
  - Concurrent token consumption has one winner.
  - Password change rejects a session logged out mid-request.
- **Unknown commit:** the body is never rerun, no credentials or mail are issued, and the result is 503. A lost response from the non-transactional rotation forces a later sign-in (the accepted OI-08 limitation).
- **Injection:** strict Zod schemas, `sanitizeFilter`, and `odm.trusted` only around server-built operators. The refresh MAC is verified before any read.
- **Indexes and TTL:** new queries use `_id`, unique email, the partial token-hash index (planner use inferred, no `explain` seen), `{employeeId, revokedAt}` and `{roleId, status}`. Every session use checks expiry and revocation independently of TTL.
- **Secrets and audit:** refresh and credential tokens are stored as SHA-256 and passwords as bcrypt; secret fields are `select: false`. The audit writer allowlists fields per action, redacts email and phone, and never stores the submitted email. The rewritten web-token detector appears equivalent to the former regex (by reasoning).
- **Isolation:**
  - Every `data-tool.ts` command runs `assertSafeTestDatabase` first: `NODE_ENV=test`, reset flag, loopback, test port that is not a development port, database name, replica set, member address and marker role.
  - Its credentials must also pass `testConfig`.
  - Setting the reset flag for e2e in `with-database.ts` therefore does not widen the possible targets.
  - Playwright does not reuse a running server.
  - The administrator seed requires matching mode and target, loopback, server-proven replica set, port and application role. It takes the seed credentials only from the caller's environment.
  - I found no test or tool path that can drop the development database or reach a non-loopback instance.

### Not covered
I did not read `permission-catalog.ts`, `default-roles.ts`, the model files for roles and settings, or the bodies of the database tests (only their titles). I did not open any `.env` file other than `.env.example`, or any secrets, data or logs.

## R5 — Testing and quality assurance — round 1 (2026-12-01T12:04Z)

## R5 — testing and QA review, Stage 04

**Overall: PASS** (no Critical or High). This does not close the stage: the Medium items and NOT_TESTED rows remain. Static review and existing logs only; nothing was run or changed.

### Findings

**R5-1 Medium — `client/vite.config.ts:90-97`, `client/src/test/setup.ts`: client tests are load-dependent.**
`vis/gates/client-test.log` has 1 failure, `client-test-2.log` 4, `wp7/final2/gate-test-attempt1.log` 14. The excerpts show the 5000 ms default test timeout and `findByRole` misses (one test failed after 1.9 s, consistent with the 1000 ms default async timeout). Neither value nor `maxWorkers` is configured. The recorded PASS used a manual `--maxWorkers=2`, which `npm run test` does not apply. Load is the strongly indicated cause. Fix: set `maxWorkers: 2` in the config; if still needed, set `asyncUtilTimeout` and `testTimeout` once, with a recorded reason.

**R5-2 Medium — T-SEC-18 has no evidence for Stage 04.** I found no automated scan, and checkpoint §5.4 lists it as not run. Run it on the final file set (including untracked files) or record NOT_TESTED.

**R5-3 Medium (process) — end-to-end and browser results predate the newest source.** Checkpoint §000 item 22 says database and e2e for M-1 are pending; `test:db` then passed (item 23). I found no e2e log on the M-1 source (`wp8\m1` has none). The access spec's direct PATCH without Origin (`tests/e2e/access.spec.ts`) runs against the changed middleware. Run e2e in the final regression.

**R5-4 Low — `states-1440-other` intermittent failure: proximate cause is proven (checkpoint says unproven).** Both retained traces (`wp7\final\toasts-failure-evidence\trace.zip`, `user-menu-failure-evidence\trace.zip`) show Chromium `net::ERR_NETWORK_CHANGED` on many Vite module requests just after connect. The app never mounted, so `h1` was absent (`tests/ui/support.ts:107`). Not an application or assertion defect. What changed the host network is unproven. Fix: in `open()`, watch `requestfailed` for exactly that error, reload once and log it; or serve the suite from a built preview where possible. Do not enable general retries.

**R5-5 Low — `server/src/tests/e2e/data-tool.ts:185-189`; `server/src/config/database.ts:48`: `MongoWriteConcernError` (`wp7b/gate-test-e2e-attempt1.log`).** The 5 s `wtimeoutMS` under load is plausible but **unproven**: only the error name is passed on. Fix: also output the numeric code/codeName (no message), and give the setup connection a longer `wtimeoutMS`. Do not retry blindly, since the write may have applied.

**R5-6 Low — `tests/e2e/sign-in.spec.ts:128`:** `expect([400, 401]).toContain(status)` lets any credential case return either status, so an inactive account answering 400 would pass. Give each case its exact status (401; 400 for "too long"). Database tests also cover uniformity.

**R5-7 Low — `tests/e2e/session-end.spec.ts:205-222`: timing-dependent.** Reload, failure screen, click and three 409s must all finish within the server's 10 s grace window; a slow machine gets 401 (false failure, not false pass). The 11 s wait afterwards is sound. Fix: inject the grace window or server clock for e2e, or assert elapsed time and report it distinctly.

**R5-8 Low — weak negative or race checks.** `tests/e2e/multi-tab.spec.ts:96` passes even if no conflict occurs without Web Locks (server tests cover the race). `tests/e2e/recovery.spec.ts:163` assumes background mail for the unknown address would arrive before the known one.

**R5-9 Info — dialog discard flake.** Logs show the alert dialog staying visible after Escape in repeated runs; after the added waits (`tests/ui/dialogs.spec.ts:240-242`), `dialogs-file-after.log` shows 41 passed. No assertion was weakened. The cause (key handled before the popup is ready) is **unproven**; the wait could also mask a very early Escape being ignored for a real user.

**R5-10 Info — widened timeouts.** `startup.test.ts:18` (30 s) leaves assertions unchanged. `rate-limit.test.ts:258-262` uses a real 2 s window, so it is still load-sensitive; fake `Date` or an injected store would be deterministic, if the limiter store honours it.

**R5-11 Info — e2e scope.** `tests/e2e/smoke.spec.ts:4` now imports the stubbed session, so its UI tests in `test:e2e` do not use the real API (health and Swagger do). CI `globalTimeout` is 8 min (`playwright.config.ts:28`) against 5.5 min locally; CI is NOT_TESTED.

### Verified without findings
- **Skipped test:** `server/src/modules/auth/file-mail.test.ts:207`, `runIf(platform !== 'win32')` (outbox mode 0700). NOT_TESTED on this machine. The `wp8\m1\test-db.log` shows 940 passed, no skips.
- **Changed tracked tests:** I saw no removed or weakened assertion, disabled axe rule or added retry (`retries: 0` in both configs). The busy-button name change follows the V-3 copy change; keyboard logic was moved intact and extended; the `errors.test.ts` route swap keeps coverage.
- **M-1:** foreign, absent, null and look-alike Origin on all five client-only POSTs, no budget use and no cookies (`rate-limit.test.ts:274-345`); the CSRF matrix and the split form case remain in `auth-http.test.ts`. No lost coverage found. Most new test files are untracked, so earlier versions could not be diffed.
- **The 8 e2e fixes:** original specs are unavailable, so "equal or stricter" is only partly verifiable. For two, the log supports it: session-revoked now asserts exactly `[401]` (old run saw a 200, apparently from the second app tab; inferred), and rotation count 1 then 2 matches the reload.
- **E2E safety:** `data-tool.ts` runs `assertSafeTestDatabase` before every command (env, reset flag, name, loopback, test port, replica set, marker role); `testConfig` rejects non-test targets; test mode reads only `TEST_MONGODB_*` with a `_test` name; secrets are synthetic per run; trace is off; mail cleanup removes only own messages.

### Test matrix
Short names: `*.db` = `server/src/tests/database/*.db.test.ts`; `tests/` = `server/src/tests/`. Coverage means test content exists, judged mainly from titles and key sections.

| ID | Files | Coverage | Gap |
|---|---|---|---|
| T-SEC-01 | auth-login.db | full | |
| T-SEC-02 | auth-login.db, auth-recovery.db; e2e sign-in | partial | deactivation via service function; endpoint Stage 05 |
| T-SEC-03 | auth-access.db, tests/auth-http | full | |
| T-SEC-04 | modules/auth/access-token, tests/auth-http | full | |
| T-SEC-05 | auth-access.db, auth-refresh.db (24 h/7 d), auth-login.db (cookie); e2e sign-in | full | |
| T-SEC-06 | auth-refresh.db, auth-login.db | full | |
| T-SEC-07 | auth-refresh.db; e2e multi-tab, session-end; client session-controller, tab-coordination | full | see R5-7/8 |
| T-SEC-08 | tests/route-access, auth-access.db | full (current routes) | later stages |
| T-SEC-09 | auth-access.db; e2e access | partial | admin endpoints Stage 05 |
| T-SEC-10, 11 | none | none | Stage 05 |
| T-SEC-12 | tests/auth-http, rate-limit | full | |
| T-SEC-13 | auth-http, account-http, auth-account.db | partial | no regex/search surface yet |
| T-SEC-14 | auth-http, account-http, auth-account.db (incl. balance) | full (current routes) | later stages |
| T-SEC-15 | auth-login.db, auth-account.db | full (current routes) | later stages |
| T-SEC-16 | auth-recovery.db | full | |
| T-SEC-17 | auth-account.db, auth-recovery.db, auth-login.db | partial | deactivation endpoint Stage 05 |
| T-SEC-18 | none | none | R5-2 |
| T-SEC-19 | auth-recovery.db; e2e recovery | partial | admin issue/reissue Stage 05 |
| T-SEC-20 | password-policy (U), auth-recovery.db (I) | partial | synthetic lists only; real blocklist DEFERRED (S4-9) |
| T-SEC-21 | rate-limit, account-http, auth-access/login/account/recovery.db; e2e sign-in | full | |
| T-SEC-22, 23 | none | none | Stages 07-09 |
| T-SEC-24 | auth-account.db, modules/roles/authority | partial | admin self-targeted endpoints Stage 05 |
| T-SEC-25 | file-mail, seeds/administrator, administrator-seed.db, auth-recovery.db | partial | non-Windows case skipped |
| T-SEC-26 | audit-writer (unit, db), auth-account.db, administrator-seed.db | full (Stage 04 actions) | Stage 10 |
| T-SEC-27 | auth-account.db, docs.test | partial | Stage 05 APIs |
| T-CON-01, 02, 03 | none for these IDs checked | none | Stages 07, 05 |
| T-CON-04 | auth-recovery.db | full | |
| T-CON-05 | shared/identifiers, transaction-runner, transactions.db | full (Stage 02) | |
| T-CON-06 | auth-login.db, auth-account.db | full (service-level deactivation) | |
| T-CON-07 | auth-recovery.db | partial | Stage 05 endpoint |
| T-DOM-12 | auth-account.db; e2e access | partial | no profile UI until Stage 10 |
| T-API-01 | errors, content-type, account-http | full (current routes) | |
| T-API-02 | errors, account-http | full (current routes) | |
| T-UI-01 | ui responsive; inspectLayout in e2e | full (current screens) | Edge only per records |
| T-UI-02 | ui keyboard, dialogs; e2e sign-in, access | full (current screens) | |
| T-UI-03 | dialogs.test, ui dialogs; e2e access | full (components) | |
| T-UI-04 | auth-pages.test, PasswordInput.test, Form.test, ui forms-table | full | |
| T-UI-05 | ui a11y, keyboard (focus ring) | partial | manual review separate |
| T-UI-06 | ui motion, AuthLayout.test | full (current screens) | |
| T-UI-07 | DataTable.test, session-routes.test, ui states | partial | feature pages later |
| T-UI-08 | DataTable.test, session-routes.test, ui forms-table/sorting; e2e access | partial | feature pages later |
| T-UI-09 | none | none | Stage 08 |
| T-UI-10 | dialogs.test, auth-pages.test (generic) | partial | financial flow Stage 08 |
| T-UI-11 | session-routes.test, routes.test; e2e access | partial | feature actions later |
| T-UI-12 | UnsavedChangesGuard.test, FilterBar.test (components) | partial | feature pages Stage 05+ |

