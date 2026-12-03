# Stage 07 — independent reviews

Date: 2026-12-03. Two independent, read-only reviewer sub-agents, then a third for the re-review (§3), (backend security and correctness; frontend QA, security, and design conformance) reviewed the uncommitted Stage 07 work against 10, 09, 08, 03, 05, the design references, and the decision registers. Neither ran code. Every finding below was checked against the code by the main agent before it was acted on.

## 1. Backend (R7-B)

**Verdict:** no Critical or High finding. Authorization (including both keys on nested resources, T-SEC-22), data exposure (OI-07, no internal fields), financial integrity (opening versus deactivation, closure versus a balance change, no balance-editing path), and audit atomicity were found sound.

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| R7-B1 | Medium (process) | D7-04 (acknowledgement answers) and D7-12 (no `search` on API-14 and API-22) change approved contract text | **Owner confirmation requested** at the combined gate ([register](../progress/STAGE_07_DECISION_REGISTER.md#items-for-the-owner-at-the-combined-acceptance-gate)) |
| R7-B2 | Low (process) | OI-11 is still PROPOSED, yet implemented as specified (D7-01) | Owner confirmation requested at the gate; reverting is one condition |
| R7-B3 | Medium (test) | Six concurrent openings on one session and customer could end in `CONCURRENT_MODIFICATION`, failing a test that expected six successes | Fixed: each answer is a success or `CONCURRENT_MODIFICATION`; stored accounts, `activityVersion`, and audit entries equal the successes exactly |
| R7-B4 | Low (test) | The revoked-session test went through HTTP, so the in-transaction check was never reached | Fixed: service-level test with the session revoked after the guards ran, for opening and closing; nothing written or audited |
| R7-B5 | Low (test) | The race tests usually end in `CONCURRENT_MODIFICATION`, so the revalidation branch is rarely exercised | Accepted: the invariant (no account, no closure, no audit) is asserted on every run; the revalidation branch is covered by the sequential tests |
| R7-B6 | Low (docs) | The opening's OpenAPI summary said the customer status is not consulted | Fixed: that sentence is on the status changes only |
| R7-B7 | Low (performance evidence) | Some list plans were not recorded | Fixed: status alone (page 50), type with balance sort, and history by amount (page 10) recorded; no index change |
| R7-B8 | Info | Account `updatedAt` comes from the timestamp clock, not `now()` | Accepted: the account `updatedAt` is not a version (D7-05) |
| R7-B9 | Info | `IDENTIFIER_GENERATION_FAILED` mapping for accounts not tested end to end | Accepted: the shared mechanism is tested; the mapping mirrors the tested customer one |
| R7-B10, R7-B11 | Info | A missing reference fails the history page; status and existence are visible to mutation-key holders as the contract defines | Accepted |
| R7-B12 | Info (test) | No test of a frozen account with a balance | Fixed: answers `INVALID_STATUS_TRANSITION` first |

## 2. Frontend (R7-F)

**Verdict:** no Critical or High finding. Permission gating, no success claimed from a match, no automatic resend, non-dismissable dialogs while busy, integer-agorot money formatting, and token use were found sound; no Stage 06 regression.

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| R7-F1 | Medium | While a new customer search loaded, the picker showed no options but kept the earlier selection, so an account could be opened for a customer no longer shown | Fixed: the previous matches stay listed while loading; a selection absent from new results is cleared before paint; test added (no request is sent) |
| R7-F2 | Low | After `ACCOUNT_BALANCE_NOT_ZERO` the blocked-balance view was shown whatever the re-read returned | Fixed: the view follows the re-read; emptied meanwhile returns to the confirmation with the concurrent notice |
| R7-F3 | Low | A definite refusal (for example `FORBIDDEN`) left Open account enabled | Fixed: submit removed |
| R7-F4 | Low | The CUS-D5 open-account list needed only `accounts.view` (API-14 needs `customers.view` too) | Fixed: both required |
| R7-F5 | Low | Blocked views were described by an empty container | Fixed |
| R7-F6 | Low | A failed re-check lost the request ID | Fixed |
| R7-F7 | Low | "Discard changes?" after an unknown or refused outcome | Fixed |
| R7-F8 | Low | A failed API-10 left the holder status blank | Fixed: "Unknown: it could not be loaded" |
| R7-F9 | Info | A malformed full Account could parse as an acknowledgement | Fixed: the acknowledgement schema is strict; a malformed answer is an unknown outcome |
| R7-F10 | Low | Missing tests (uncheckable, check failures, non-dismissable, refusals, close unknown, cache not seeded) | Fixed: tests added |
| R7-F11 | Info | A reversed date range in the address is ignored silently | Accepted: the server refuses such a range; the client drops it |
| R7-F12 | Info | Preselected CUSTOMER_NOT_FOUND wording differs from the prototype | Kept: the preselected dialog has no search control, so "Search for the customer again" would point at nothing (recorded deviation) |
| R7-F13 | Info | A route test now resets its visit log after the lazy page loads | Accepted: the assertion is unchanged in substance |

All eleven deviations reported by the frontend agent were judged acceptable; they are recorded in the [Stage 07 report](STAGE_07_REPORT.md#4-design-deviations).

## 3. Re-review of the fixes (R7-RR)

A third read-only reviewer checked every fix above against the code. **Confirmed:** R7-B3, B4, B6, B7, B12 and R7-F2 to F10. **Not confirmed:** R7-F1, which led to R7-RR1.

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| R7-RR1 | Medium | R7-F1 was incomplete. After a **failed** picker search, TanStack Query drops the placeholder data, so the picker showed no customer. The form still held the earlier one, so an account could still be opened for a customer that was not shown | Fixed by the main agent: a selection is cleared whenever the control does not show it, except while the previous matches are still listed; unit test with a refused search (no request is sent) |
| R7-RR2 | Low (test) | The end-to-end check of the suspended customer passed even if the section did not render | Fixed: the reason text is asserted |
| R7-RR3 | Low (test) | An absence check ran before the list rows loaded | Fixed: the row is awaited first |
| R7-RR4 | Low (test) | The blocked views without `accounts.view` did not prove that their reason was shown | Fixed: "Your role cannot view accounts" asserted in both specs |
| — | Info | Duplicate doc comment; a dead branch in `aria-describedby`; the lifecycle helper waited for any POST | The helper now waits for its own endpoint; the other two are cosmetic, left |

After these fixes the full client suite (889), the account database tests, and the end-to-end suite passed ([report §5](STAGE_07_REPORT.md#5-verification)).
