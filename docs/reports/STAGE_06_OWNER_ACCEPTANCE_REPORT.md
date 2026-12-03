# Stage 06 — owner acceptance report

Date: 2026-12-03. Branch `rebuild/v2`. Stage: 06 — Customer management. Checks 1 to 17 of the [combined checklist](STAGE_06_07_MANUAL_ACCEPTANCE.md); Stage 07 is recorded separately ([Stage 07 owner acceptance](STAGE_07_OWNER_ACCEPTANCE_REPORT.md)).

## 1. Nature of this evidence

The results in section 2 are **owner-reported manual acceptance evidence**. The owner ran them on 2026-12-03 against the real local client, API server, and MongoDB development database. The agent did not run or observe these checks and claims no independent result for them. The agent's automated evidence is in section 4 and in the [final closure report](STAGE_06_FINAL_CLOSURE_REPORT.md).

## 2. Owner manual acceptance results

| # | Check | Owner result | Evidence kind |
|---|---|---|---|
| T01 | Customers list and empty state | PASS | Owner-reported |
| T02 | Required-field validation | PASS | Owner-reported |
| T03 | Customer creation | PASS | Owner-reported |
| T04 | Duplicate national ID rejection | PASS | Owner-reported |
| T05 | Customer prefix search | PASS | Owner-reported |
| T06 | Exact national ID search and masking | PASS | Owner-reported |
| T07 | Customer editing and no-change protection | PASS | Owner-reported |
| T08 | Customer suspension | PASS | Owner-reported |
| T09 | Reactivation and deactivation | PASS | Owner-reported |
| T10 | Status-dependent row actions | PASS | Owner-reported |
| T11 | Customer read-only permissions | PASS | Owner-reported |
| T12 | Responsive design | PASS | Owner-reported (browser window or device view; **no physical device**) |
| T13 | Keyboard accessibility | PASS | Owner-reported |
| T14 | Concurrent editing of different fields | PASS | Owner-reported, two employees and two browsers (below) |
| T15 | Concurrent editing of the same field | PASS | Owner-reported, two employees and two browsers |
| T16 | Concurrent editing and customer status changes | PASS | Owner-reported, two employees and two browsers |
| T17 | Permission revocation during an active creation dialog | **PARTIAL PASS** | Owner-reported UI behaviour; the API answer is covered by automated evidence only (section 3) |

**Result: 16 PASS and 1 PARTIAL PASS of 17.** T17 is not recorded as PASS.

### T14 to T16 — how they were run

The owner used two independent employee accounts, **Omar Haddad** and **Youssef Ali**, in separate Chrome and Edge sessions. As reported by the owner, the application detected stale updates, preserved unsaved changes, merged non-conflicting fields, identified conflicting fields, required an explicit review before saving, and prevented unintended overwrites. The discard confirmation also worked. This matches P6-03 ([register](../progress/STAGE_06_DECISION_REGISTER.md)).

## 3. T17 — actual behaviour and automated coverage

**What the owner observed.** The administrator removed `customers.view` from the employee's role while keeping `customers.create`, during an open Add customer dialog. The application detected the permission change, removed access to the Customers page, closed the dialog, and redirected the employee to Access Denied. The customer (synthetic "Mohammad Saleh", national ID `900000104`) was **not** created.

**Reading.** The UI security behaviour passed: the client refreshed the session's permissions and closed the route that needs `customers.view` before the form was saved. As a result, the intended manual scenario, a create-only mutation answered by the minimal acknowledgement, was **not exercised**. That API path is `NOT_TESTED` manually. Neither the route protection nor the UI behaviour was changed to reproduce it.

**Automated evidence for the untested part** (existing tests, rerun at closure; see the [final closure report §3](STAGE_06_FINAL_CLOSURE_REPORT.md#3-verification)):

| Requirement | Test (real replica set unless noted) |
|---|---|
| Create with `customers.create` and without `customers.view` succeeds and answers only `{id, customerNumber, status, updatedAt}` | `server/src/tests/database/customers.db.test.ts` "answers only an acknowledgement to an actor without customers.view (P6-04)" (API-11): status 201, exact keys, the response text holds none of the submitted names, national ID, email, address, birth date, or phone; the stored record is complete |
| The same rule for edits and status changes | The same file: the API-12 and API-13 acknowledgement tests, and "answers an edit with the full record or only an acknowledgement" |
| Current permissions are enforced by the server | The same file: "applies a permission removed from the role on the next request", "follows customers.view removed and restored between requests", "%s refuses a key removed after the guards passed" (permissions re-read inside the transaction), "%s refuses a session revoked after the guards passed" |
| The client shows no personal data and opens no profile after an acknowledgement | `client/src/features/customers/customer-dialogs.test.tsx` (component tests): "shows only the toast after success: no navigation and no detail request", "stays on the page when customers.view was removed during the session (P6-04)", "closes after an acknowledgement answer, without showing personal data (P6-04)" |

These are automated results, recorded separately from the owner's manual result.

## 4. Agent verification

Automated gates, review status, and test totals: [final closure report §3](STAGE_06_FINAL_CLOSURE_REPORT.md#3-verification). The full end-to-end suite of Stages 06 and 07 passed in seven sequential parts (63 of 63) earlier on 2026-12-03, on the source that is committed at closure.

## 5. Owner decision

The owner approved the final closure of Stage 06 (with Stage 07), with a local commit and no push (P6-09 in the [register](../progress/STAGE_06_DECISION_REGISTER.md)).

## 6. Development data

The owner's synthetic acceptance data stay in the development database: the customers created in checks 3 to 17, the employees **Omar Haddad** and **Youssef Ali**, and the test roles created for T11, T14 to T17 (names as the owner chose them; the agent did not open the database to list them). The agent did not reset, reseed, or delete any record. The owner may keep or adjust the test roles; employees, roles, and customers are never deleted by the agent.
