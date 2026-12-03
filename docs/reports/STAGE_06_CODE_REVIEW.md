# Stage 06: independent code, security, and QA review (gate G3)

Date: 2026-12-03. Two independent read-only sub-agents reviewed the uncommitted Stage 06 changes against `9af1191`: server, client, e2e, and documents. They edited nothing and ran nothing. The main agent verified each finding against the files before fixing it, and reran the tests (§3). The backend gate G1 is in the [security review](STAGE_06_SECURITY_REVIEW.md); this review confirmed that its fixes F1, F3, F4, F6, and F8 are present in the code.

**Verdict: no Critical or High.** Code and security: 1 Medium, 3 Low, 5 Info. QA: 3 Medium, 6 Low, 5 Info.

## 1. Code and security (G3-CS)

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| G3-CS-1 | Medium | A 2xx response whose body could not be read (`INVALID_RESPONSE`) was classified as a refusal. A committed creation would then be reported as failed, and the user would be invited to send it again. This breaks the owner's rule that an unknown outcome is never reported as a failure | Fixed: any 2xx failure is an unknown outcome (`customer-failure.ts`), so reconciliation runs. Unit and CUS-D1 dialog tests added |
| G3-CS-2 | Low | The map that gave query keys an opaque reference kept every raw search term (national IDs included) for the page's lifetime, sign-out included | Fixed: only the latest term is kept (`search-reference.ts`), and it is forgotten in `clearUserCaches` at every user boundary. The module is kept apart from the API module so that the session does not load the customers chunk. Tests added |
| G3-CS-3 | Low | Reconciliation by national ID read 20 results only. A nine-digit term also prefix-matches phones and other fields | Fixed in part: the largest page (100) is read. A miss beyond it stays safe, because a resend is refused by the unique index (`DUPLICATE_NATIONAL_ID`) and never creates a duplicate. An exact-match parameter would be a contract change and was not made |
| G3-CS-4 | Low | `confirmLiveActor` cited I-04 instead of I-03 | Fixed |
| G3-CS-5 | Info | CUS-D1's "without `customers.view`" path is reachable only if the permission is removed during the session, because the page needs `customers.view` | Recorded (I-08) |
| G3-CS-6 | Info | The double-activation guard of the lookups is React state, not a ref (at most a repeated read-only request) | Recorded; no change |
| G3-CS-7 | Info | `businessDayEnd` derived the next date through a text round trip (fragile for 9999-12-31) | Fixed: computed from the UTC midnight with a shared helper; the existing unit test covers 9999-12-31 |
| G3-CS-8 | Info | A thrown value that is not an API answer (a defect) was shown as an unknown outcome without being reported | Fixed: reported through `reportUnexpectedError('mutation', …)`, then treated as unknown. Test added |
| G3-CS-9 | Info | After a concurrent change, CUS-D2 compares with the record it opened with and does not show the re-read values | Part of owner decision P6-03 |

Confirmed correct:

- **Routes and permissions:** one permission per route, deny by default, the live re-check in every mutation transaction, and no role names.
- **Sensitive data:** the list projection and masking are correct. The request logger records the path only (never `?search=`). Error details use fixed text. The audit redacts the national ID, email, phone, date of birth, and address. Search stays out of the URL and out of query keys. Errors are reported only through `lib/error-reporting.ts`.
- **Validation:** schemas are strict, with no mass assignment, and regular expressions are escaped and anchored.
- **Transactions:** a session is used throughout, the status filter is conditional and increments `activityVersion`, and a body is never rerun after an unknown commit.
- **Client unknown outcomes:** nothing is resent automatically, and every resend follows a lookup.
- **E2E data tool:** it goes through the test-database guard and uses synthetic data only.

## 2. QA and specification compliance (G3-QA)

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| G3-QA-1 | Medium | Browser captures and axe covered default states only; the visual report overstated this | Fixed in part: captures and axe added for CUS-01 no-results, CUS-D1 validation errors, and CUS-D2 duplicate. The other states are covered by component tests only, recorded as PARTIAL in the [visual comparison](STAGE_06_VISUAL_COMPARISON.md) |
| G3-QA-2 | Medium | Unrecorded: the CUS-D1 resend without a lookup for an actor without `customers.view` | Recorded (I-08); the path is safe through the unique index and practically unreachable (G3-CS-5) |
| G3-QA-3 | Medium | Unrecorded: `outcome-checked` does not close with a success toast | Recorded (I-09, V-06): the owner's rules forbid claiming success from a match |
| G3-QA-4 | Low | The CUS-01 `updating` state was not tested on the page | Test added |
| G3-QA-5 | Low | CUS-D2 had no tests for dirty-close, submitting, validation summary, and refused-answer states | Five tests added |
| G3-QA-6 | Low | No customer-level test of identifier exhaustion leading to 500 | Not added: the service has no injection point for the generator. The shared runner test (`transactions.db.test.ts`) proves that 5 collisions give `IDENTIFIER_GENERATION_FAILED` and leave nothing, and the service maps `IdentifierGenerationError` to the same code. Recorded |
| G3-QA-7 | Low | Reactivation leaving the accounts unchanged was not tested | Test added (from suspended with a frozen account, and from inactive) |
| G3-QA-8 | Low | The permission-matrix test did not check audits | Assertion added |
| G3-QA-9 | Low | A status change that the server reports as "already in that status" was not tested on the client | Test added |
| G3-QA-10 | Low | CUS-D2 after a concurrent change shows the opened values (same as G3-CS-9) | P6-03 |
| G3-QA-11 | Info | Reconciliation page size (same as G3-CS-3) | Fixed as G3-CS-3 |
| G3-QA-12 | Info | `TRANSACTION_OUTCOME_UNKNOWN` relies on the shared runner tests; T-SEC-18 is open until the final gate | T-SEC-18 run in the final regression (`npm audit`) |
| G3-QA-13 | Info | The checkpoint was out of date; there was no stage report | Updated; [Stage 06 report](STAGE_06_REPORT.md) written |
| G3-QA-14 | Info | The plan names 768 px; the captures used 820 | A 768×1024 pass added |

## 3. Verification after the fixes

The fixes are verified by the final regression in the [Stage 06 report](STAGE_06_REPORT.md) §4. All runs were executed on 2026-12-03, one at a time.

## 4. Review of the owner-approved corrections P6-02 to P6-04 (2026-12-03, after resumption)

Two independent read-only reviewers (sub-agents with no edit rights; they ran no command) reviewed the corrections, then re-reviewed the fixes. The main agent verified every claim against the files and its own test runs.

**Backend, security, and database (R-B).** Result: no Critical, High, or Medium finding.

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| R-B1 | Low | `replaceCustomerStatus` accepted an optional `updatedAt`; a caller that left it out would fall back to the automatic timestamp and could break the strictly later version | **Fixed:** `updatedAt` is required and always written with `timestamps: false`; the four Stage 02 coordination tests pass a date |
| R-B2 | Low (test) | The concurrent-edit test may run its requests one after another and so not reach the write-conflict path | **Fixed:** a new test holds a competing uncommitted transaction while the edit runs, then commits it: 409, the competing write kept, no audit. Re-review note (Info): the test proves no lost update and no audit, but not which of the two refusal paths ran (rerun after the conflict, or exhausted reruns); both answer `CONCURRENT_MODIFICATION`. Accepted |
| R-B3 | Low (information) | An actor holding `customers.update` without `customers.view` learns whether a submitted value equals the stored one (an unchanged edit keeps `updatedAt`); each wrong guess changes and audits the record | **Accepted and recorded**, like the existing `DUPLICATE_NATIONAL_ID` signal; custom roles only |
| R-B4 | Info | API-13 can answer `CONCURRENT_MODIFICATION`, which 10 §4 did not list | **Fixed** in 10 §4 |
| R-B5 to R-B7 | Info | An update-only role can edit only with a version it already holds; `present()` reads after commit (consistent version); `updatedAt` is now a version and may run slightly ahead of the wall clock | Accepted; documented in 08 §7 and the decision register (I-11) |

**Frontend and QA (R-F).** Result: no Critical or High finding.

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| R-F1 | Medium | After an unknown outcome, "Check status" finding a newer record showed "Nothing was saved", a failure that was not confirmed (I-09) | **Fixed:** the notice says "It is not known whether your earlier request was saved, and the record has changed since"; tested |
| R-F2 | Medium | "Save after review" with nothing left to send showed its warning behind the conflict notice, so the click seemed to do nothing | **Fixed:** the notice gives way to the warning; tested |
| R-F3 | Low | The newer values reach the form through an effect; correctness relies on it running before the next submission | Accepted: the synchronous commit of the submission applies it before the controls are enabled again; the stale-form tests assert that an untouched field is never sent |
| R-F4 | Low | After a 409 followed by a failed read, the notice said that the outcome was unknown | **Fixed:** "Nothing was saved, but the latest record could not be loaded"; tested |
| R-F5 | Low | Newer values were not validated when placed in the form | **Fixed:** validated on placement |
| R-F6 | Low (test) | No test of the notice focus, of a second consecutive conflict, or of the wording paths | **Fixed:** tests added |
| R-F7 | Info | A malformed full answer would be read as an acknowledgement | Accepted: it falls back to the privacy-safe path |

Re-review of the fixes: both reviewers confirmed every fix and found no new Critical, High, or Medium issue.

**Also found by the main agent:** two assertions of `customers-explain.db.test.ts` (`not.toMatch(/\bSORT\b|COLLSCAN/)` for the customer-number sort) had been written with backspace characters instead of `\b` and could not fail. ESLint (`no-control-regex`) caught it; it was fixed, and the test was rerun with the correct assertion (PASS).
