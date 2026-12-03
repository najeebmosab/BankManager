# Stage 05 — final independent review (gate G3)

Date: 2026-12-03. Two independent, read-only reviewers, neither of whom wrote the code, ran no processes:

- **Code and security:** server, client error handling and permission gating, tests. They also re-checked the G1 findings.
- **QA and frontend specification:** UI states against the page specifications, and traceability of the acceptance criteria and tests.

The main agent verified every finding against the files before acting on it. The earlier G1 review is in [STAGE_05_SECURITY_REVIEW.md](STAGE_05_SECURITY_REVIEW.md).

## 1. Result

- **Code and security:** no Critical, High or Medium finding. G1 F1 to F5 still hold.
- **QA:** four Medium and five Low findings, about test coverage and two interface texts. None concerns authorization or data integrity.

## 2. Code and security findings

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| G3-1 | Low | API-28 and API-29 read the employees and then the roles separately. If an employee is moved and their old role is deleted between the two reads, the list answered 500 | **Fixed:** the read is repeated, at most three times, before it is treated as an integrity fault (`employee.service.ts`, `ROLE_READ_ATTEMPTS`). No deterministic test exists for this race; the existing list tests cover the unchanged path |
| G3-2 | Low | After a committed role create or edit, the response was read outside the transaction. A deletion committed in between turned a saved change into 404 | **Fixed:** the response is built inside the transaction (`presentIn`, `role.service.ts`) |
| G3-3 | Info | `ROLE_NOT_FOUND` is checked before the authority policy (API-30, API-33). The actor already holds `employees.assignRole`; the contract fixes no order | Accepted, recorded |
| G3-4 | Info | `IDENTIFIER_GENERATION_FAILED` (500, a definite failure) was shown as "outcome unknown" | Client copy entry (see §4) |
| G3-5 | Info | Duplicate import in `employee.service.ts` | **Fixed** |
| G3-6 | Info | `objectIdString` accepts lowercase hexadecimal only | Accepted, consistent with I-10 |

## 3. QA findings

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| F1 | Medium | Permissions were reloaded only after 403 `FORBIDDEN`. Under 05 §8 they must also be reloaded after `PRIVILEGE_ESCALATION_DENIED` or `SELF_OPERATION_FORBIDDEN` | **Fixed** in `features/auth/session-controller.ts` (`PERMISSION_REFUSALS`), with tests. This also closes the WP6 deviation "permissions not reloaded" |
| F2 | Medium | EMP-02 was not captured or scanned, and ROL-03 was not checked at 320 px | **Fixed** in `tests/e2e/administration-visual.spec.ts` |
| F3 | Medium | Many UI states mapped in the specifications had no component test | Client sub-agent (§4) |
| F4 | Medium | No unit tests for schemas, DTO allowlists or `list-query` | **Fixed:** `shared/list-query.test.ts`, `modules/employees/administration-schemas.test.ts` |
| F5 | Low | A `describe` was labelled T-DOM-06 without testing uniqueness | **Fixed:** relabelled. Email uniqueness is the DUPLICATE_EMAIL test; the unique employee-number index is proven in `indexes.db.test.ts` |
| F6 | Low | The plan's T-SEC-10 item "recovery to a changed email" had no assertion | No route can change an email (T-SEC-27, every PATCH refuses `email`), and recovery mails only the stored address (Stage 04). No separate test was added |
| F7 | Low | The secret-field scan covered only some responses | **Fixed:** every response of the Stage 05 database suites is scanned in the shared `call` helper |
| F8 | Low | "Read-only for your role" also appeared for a pure viewer | **Fixed** (owner C-04): a neutral "View only" notice driven only by `allowedActions` (§5) |
| F9 | Low | The race tests did not show that both orders occurred, and T-CON-07 did not check the recovery answer | **Fixed:** the answer is checked, and both orders run once deterministically |
| F10 | Low | "Delete unavailable: N assigned" also appeared without authority over the role | Client sub-agent (§4) |
| F11 | Info | No list totals | **Fixed**: owner decision P5-01 option a (§5) |
| F12 | Info | Permission keys unknown to the client were dropped | Client sub-agent (§4) |
| F13 | Info | `.or()` locators and soft assertions checked; not vacuous | None |

## 4. Client fixes

See the [session checkpoint](../progress/STAGE_05_SESSION_CHECKPOINT.md) for the outcome of the client sub-agent (F3, F8, F10, F12, G3-4) and the verification by the main agent.

## 5. Final corrections and independent re-review (2026-12-03)

The owner approved P5-01 option a and copy C-01 to C-03, and asked for C-04 and C-05 ([decision register](../progress/STAGE_05_DECISION_REGISTER.md)). The main agent implemented them:

- **P5-01:** opt-in `envelope` mode and `pageSchema` in `lib/api-client.ts`. EMP-01 and ROL-01 use the approved `Pagination` through `DataTable`; the temporary pager without totals (`admin/ListPager.tsx`) is removed.
- **C-04:** "View only" notice from `allowedActions` only, on EMP-D0 and ROL-02; no permission checks in the client decide it. This also fixes a case where an actor with `roles.delete` but not `roles.update` was told the role "holds permissions that your role does not".
- **C-05:** breadcrumb views (I-12); matrix cells reuse the shared table cell classes, the neutral check colour, a borderless last row, and a `@container/table` scroll region; permission group legends sit inside the border with a semibold muted count, and the groups align to the top with the reference gap.

Two new independent read-only reviewers, who wrote none of this code and ran no processes, reviewed the G3 fixes and these corrections:

| ID | Reviewer | Severity | Finding | Resolution |
|---|---|---|---|---|
| R-F1 | Security | Info | After an actor edits their own role, the `allowedActions` in the response reflect the authority read before the change | Accepted: display only; the server re-decides every request, and the client refreshes after every attempt |
| R-F2 | Security | Info | Employee mutation responses are built after the commit, role responses inside the transaction | Accepted: employees are never deleted and an assigned role cannot be deleted; `ROLE_READ_ATTEMPTS` covers the remaining window |
| R-F3 | Security | Low | A rename of a stored custom role with no permissions would be accepted; Q-05 is enforced on input only | Accepted and recorded (I-13): not reachable through the API |
| R-F4 | Security | Info | The e2e data tool ignores `permissions` when it reuses the protected role | Test tooling only; confirmed excluded from the build and guarded by `assertSafeTestDatabase` |
| Q-M1 | QA | Medium | ROL-02 showed only "Roles & Permissions" in the breadcrumb, unreported | **Fixed**: "Roles & Permissions / Role details" (I-12). The role name is not in the crumb: deviation V9 |
| Q-L1 | QA | Low | Matrix table: last-row border, missing `relative` and table container | **Fixed** |
| Q-L2 | QA | Low | Permission groups stretched to equal height; gap larger than the reference | **Fixed** (`items-start gap-3`) |
| Q-L3 | QA | Low | `?role=…&view=matrix` showed the matrix crumb over role details | **Fixed**: the first matching view wins, in the page's order; tested |
| Q-L4 | QA | Low | Missing tests: ROL-01 paging and beyond-the-end, empty states, no pager while loading, ROL-01 totals and the ROL-02 crumb in the browser | **Fixed**: component tests and e2e assertions added |
| Q-L5 | QA | Low | Register and reports not yet updated | **Fixed** in this update |
| Q-I1 | QA | Info | "View only" replaces the prototype's "Read-only for your role" | Reported to the owner (V10) |
| Q-I2 | QA | Info | The "Delete unavailable" reason is still worked out in the browser (F10) | Kept: presentation of a server rule, spec-required on ROL-01; reported to the owner |
| Q-I3 | QA | Info | ROL-02 does not warn about unknown keys; the edit dialog does | Accepted: only an older client than the server can meet it |
| Q-I4 | QA | Info | `envelope: true` with a non-page schema fails only at run time | Accepted: it fails closed with `INVALID_RESPONSE` |
| Q-I5 | QA | Info | While the next page loads, the pager shows the new page over the previous rows | Accepted: the "updating" indication of Stage 03B covers it |

Verdicts: security **PASS** (no Critical, High or Medium); QA **PASS with minor findings**, all addressed above.

## 6. Not reviewed

- The OpenAPI description beyond its error codes.
- The internals of the transaction runner and of the Stage 04 session and recovery code.
- A pixel-level design comparison; it is covered by [the visual comparison](STAGE_05_VISUAL_COMPARISON.md).
