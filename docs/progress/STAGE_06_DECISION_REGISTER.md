# Stage 06 — decision register

Final owner decisions recorded on **2026-12-03** (Stage 06 implementation authorization). These are explicit final owner decisions, the highest level of [instruction precedence](../../CLAUDE.md#instruction-precedence). Approval records a decision; it does not mean that the behaviour is implemented or tested.

| ID | Subject | Decision | State |
|---|---|---|---|
| Plan | [Stage 06 plan](STAGE_06_PLAN.md) | Approved; work packages 0 to 7 authorized, with the engineering requirements of the authorization (search `explain` evidence, sensitive-data, concurrency, unknown-outcome, authorization, and audit checks) | APPROVED |
| S6-01 | Profile sections | Option a: Stage 06 builds the Personal information section only. Accounts arrive in Stage 07 (API-14), Transactions in Stage 08 (API-15), Activity in Stage 10 (API-47). The temporary absence of the open-account list in the blocked deactivation dialog (CUS-D5) is accepted | APPROVED |
| S6-02 | OI-07 embedded summaries | Option a, subject to verification of the original OI-07 text: record its complete meaning and verify that embedded summaries cannot bypass authorization or sensitive-data restrictions; stop on a material conflict. Verification below: no conflict | APPROVED |
| S6-03 | OI-16 customer activity | Option a: approved as written. Customer activity consists of audit events whose entity is the customer. Stage 06 writes the customer audit events; the Activity viewer is Stage 10 | APPROVED |
| S6-04 | Customer search | Option a: escaped, case-insensitive prefix search on customer number, first name, last name, email, and phone; the national ID only as an exact match of a whole nine-digit term. `explain` evidence required; any index or schema change needs owner approval first | APPROVED |
| S6-05 | CUS-02 breadcrumb | Option b: the generic "Customers / Customer profile"; the application shell is not modified for this cosmetic improvement; recorded as an accepted design deviation | APPROVED |
| S6-06 | Editing by customer status | Option a: authorized personal-information editing is permitted in every customer status | APPROVED |
| S6-07 | Available actions | Confirmed: the client shows the operations available from the actor's permissions and the customer status (BR-CUS-04 transitions), for presentation only. The server remains the sole authority for authorization and business rules. No `allowedActions` field is added to Customer | APPROVED |
| Checkpoint | Documentation commit | A local documentation-only commit of the approved plan and decisions; no push | APPROVED |
| Closure | Stage 06 implementation | Not closed or committed before the owner's manual acceptance; no push, deployment, or paid service; Stage 07 not started | APPROVED (restriction) |

## S6-02 verification of OI-07 (2026-12-03)

The original OI-07 text (03 §9): "Embedded summaries: account responses include the customer summary only with `customers.view`; transaction and audit responses include minimal performer identity; transaction responses include account numbers; balance snapshots need `accounts.view`." Its complete meaning, checked against 10 §2:

| Embedding | Contents (10 §2) | Gate | Sensitive data |
|---|---|---|---|
| Account `customer?` | `CustomerSummary`: `id, customerNumber, firstName, lastName` | Omitted without `customers.view` | None: no national ID, contact data, date of birth, or address |
| Transaction and audit `performedBy` / `employee` | `EmployeeRef`: `id, employeeNumber, firstName, lastName` | Part of the transaction or audit read permission | None: no email or phone |
| Transaction `source`, `destination` | `{id, accountNumber}` | `transactions.view` | No balance; balances only in `balanceSnapshots` with `accounts.view` |

Customer responses of Stage 06 (API-09 to API-13) embed nothing (API-10, BR-AUD-05). Customer names are disclosed through an account only to an actor who could read them through API-09 anyway (`customers.view`), so no embedding widens what a permission allows. **No material conflict**; OI-07 is recorded as approved in 03 §9 and applies from Stage 07. Stage 07 and Stage 08 must test the gates (T-SEC-22 and the account DTO).

## Specification texts updated on 2026-12-03

| Decision | Text updated |
|---|---|
| S6-01 | [12](../specifications/12_DEVELOPMENT_PLAN.md) Stage 06, 07, and 08 scope; [design approval status](../design/DESIGN_APPROVAL_STATUS.md) "Stage 06 accepted deviations" |
| S6-02 | [03 §9](../specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register) OI-07 marked APPROVED with its complete meaning |
| S6-03 | 03 §9 OI-16 marked APPROVED |
| S6-04 | [08 §9](../specifications/08_DATABASE_DESIGN.md#9-implementation-verification) items 3 and 4; [10 §4](../specifications/10_API_CONTRACTS.md#4-customers) API-09 `search` |
| S6-05 | Design approval status, accepted deviation |
| S6-06, S6-07 | This register (the specifications set no status condition on API-12 and define no `allowedActions` for Customer; nothing to change) |
| P6-01 | [08 §9](../specifications/08_DATABASE_DESIGN.md#9-implementation-verification) item 3 (accepted linear cost; optimization deferred) |
| P6-02 | [10 §1.2](../specifications/10_API_CONTRACTS.md#12-lists) (no `_id` tie-breaker on a unique sort key); 08 §9 item 3 |
| P6-03 | [10 §4](../specifications/10_API_CONTRACTS.md#4-customers) API-12 body, optimistic concurrency, errors; API-13 note; [08 §7](../specifications/08_DATABASE_DESIGN.md#7-concurrency-coordination) customer edit row and `updatedAt` notes; [13](../specifications/13_ACCEPTANCE_CRITERIA.md) T-CON-08 |
| P6-04 | 10 §2 `CustomerAcknowledgement`; 10 §4 API-11 to 13 responses; 13 T-SEC-28 and AC-FUN-04 |

No approved behaviour other than these decisions changed. Carried exceptions are unchanged: S4-9 DEFERRED, no production mail transport, legacy credential remediation open, the listed platforms `NOT_TESTED`.

## Implementation decisions taken during Stage 06

Engineering choices consistent with the specifications, recorded as they arise. Anything that changes approved behaviour goes to the owner first.

| ID | Decision | Reason |
|---|---|---|
| I-01 | **Superseded by P6-04 / I-13.** API-11, 12, and 13 answer the full Customer only to an actor who also holds `customers.view`; otherwise they answer the list form (national ID masked, no address or date of birth). Default roles that hold a customer mutation key all hold `customers.view`, so their answers are unchanged | 10 §2 defines one Customer DTO with a list form; returning the full record to a holder of `customers.update` alone would let a no-op edit read any customer's national ID, address, and date of birth, which `customers.view` governs (OI-10). Display only; it changes no write |
| I-02 | Search: the customer number (stored uppercase), email (stored lowercase), and phone (digits) are matched case-sensitively after the term is put in their stored case; first and last name keep the case-insensitive expression. The collection validator guarantees the stored case, so the results are those of the approved case-insensitive prefix match (S6-04) | `explain` evidence: the count of a search fell from about 100,000 to about 40,000 examined keys on 20,000 customers; no index or schema change |
| I-03 | Customer mutations confirm the live session and re-read the actor's permissions inside the transaction (`confirmLiveActor`, extracted from the Stage 05 `beginAdministration`, which now calls it after taking the guard). They do not take the administration guard: customer work is not administrative (08 §7) | The session write conflicts with a concurrent revocation or deactivation; a role change that commits after the transaction's snapshot orders the mutation before that change, the same semantics as a permission check at the start of a request (OI-20: changes apply on the next request) |
| I-04 | **Superseded by P6-03 / I-11.** API-12 writes only the fields that differ from the stored record, in one transaction; concurrent edits of different fields both apply; two edits of the same field keep the later one. The contract has no version or precondition (no `If-Match`), so a form opened on stale data cannot be detected by the server | Detecting a stale form needs a contract change (an expected version in API-12): reported to the owner as P6-03, not implemented |
| I-05 | Deactivation follows 08 §7 literally: the conditional status write with `activityVersion`+1 first, then the open-account check (`active` or `frozen`) in the same transaction; a found account aborts everything | The Stage 07 account opening writes the same customer document (filter `status: active`), so the two conflict (BR-CON-02); T-CON-01 is tested in Stage 07 |
| I-07 | G1 fixes: control characters in `search` answer `VALIDATION_ERROR` for every list (shared `listQueryShape`); the business-day offset accepts seconds (dates before 1918); a non-ASCII term matches every field case-insensitively (I-02 is ASCII-only); the mutation answer form follows the permissions re-read in the transaction | [Security review §1](../reports/STAGE_06_SECURITY_REVIEW.md) G1-F3, F4, F8, F6 |
| I-08 | Client actions (S6-07): Edit and the status changes are offered only with `customers.view` as well as their key, because CUS-D2 and CUS-D5 read the full record first. Both customer pages already require `customers.view` (shell), so nothing visible changes for any role. Consequently CUS-D1 can be opened only by an actor with `customers.view`; its "without `customers.view`" unknown-outcome path (a deliberate "Send again" with no lookup, safe because the unique national-ID index refuses a second customer) is reachable only if the permission is removed during the session | [G3 review](../reports/STAGE_06_CODE_REVIEW.md) G3-QA-2, G3-CS-5 |
| I-09 | Unknown outcomes are never reported as a success from a match alone: CUS-D1 "found" keeps the dialog open with the customer's number and a link; CUS-D2 to D5 close with a neutral information toast ("already shows these values", "already suspended"), not the spec's success toast. A 2xx answer whose body cannot be read is an unknown outcome, not a failure | Owner requirement (authorization §5, unknown outcomes); G3-QA-3, G3-CS-1 |
| I-06 | `from` and `to` are converted to the start of the business day in Asia/Jerusalem (`businessDayStart`, `businessDayEnd`, `shared/business-date.ts`), including the clock-change days | 10 §1.2; unit-tested on the 2026 clock changes |

## Owner decisions on the pending items (2026-12-03, Stage 06 resumption)

Final owner decisions, recorded when the owner resumed Stage 06 for final verification. They supersede I-01 (answer form) and I-04 (no version precondition).

| ID | Question | Decision | State |
|---|---|---|---|
| P6-01 | Name and national-ID search cost grows linearly ([evidence](../reports/STAGE_06_SEARCH_EXPLAIN.md)) | **Option a.** The measured linear cost is accepted at the current educational scale. Search behaviour, execution-plan evidence, and indexes are preserved. Search optimization (collation indexes or normalized fields) is recorded as a **DEFERRED** scalability improvement | APPROVED |
| P6-02 | `sort=customerNumber` read the whole collection | **Option b.** The redundant `_id` tie-breaker is removed only when sorting by the unique `customerNumber`; every other sort is unchanged. No new index | APPROVED; implemented (I-10) |
| P6-03 | Stale customer edits | **Optimistic concurrency for API-12**, reusing existing infrastructure rather than a redundant version field; a narrowly scoped contract and DTO change to send and check an expected version is authorized. Stale edits are rejected atomically with 409 `CONCURRENT_MODIFICATION`; no lost update; status and account coordination preserved; no audit for a rejected mutation; the form keeps unsaved values, the latest record is loaded, and an explicit review is required before another submission; newer data is never overwritten automatically | APPROVED; implemented (I-11, I-12) |
| P6-04 | Mutation answer to an actor without `customers.view` | **Minimal response.** Without `customers.view`, API-11 to 13 answer only a non-sensitive acknowledgement; the mutation permissions stay independent; with `customers.view` the answer is unchanged | APPROVED; implemented (I-13) |
| V-01 to V-07 | Visual deviations ([visual comparison §4](../reports/STAGE_06_VISUAL_COMPARISON.md#4-deviations)) | Accepted as implemented. No cosmetic changes; all unknown-outcome safety behaviour preserved; UI changes only where P6-03 and P6-04 need them | APPROVED |

### Implementation decisions for P6-02 to P6-04

| ID | Decision | Reason |
|---|---|---|
| I-10 | `customerListSort` leaves out `_id` for the unique `customerNumber` sort (`UNIQUE_SORT_FIELDS`). The order stays total because the unique index `customerNumber_unique` admits one document per value | `explain` on 20,000 customers: `IXSCAN(customerNumber_unique)`, no in-memory `SORT`, 20 documents examined per page in both directions (before: the whole collection) |
| I-11 | **The edit version is `updatedAt`, not `activityVersion`.** API-12 requires `expectedUpdatedAt` (ISO 8601 UTC with milliseconds, exactly as the API returns it). Inside the transaction, after the live permission check and the existence check, a different stored `updatedAt` answers 409 `CONCURRENT_MODIFICATION`; the same value is part of the update filter. Each edit and each status change writes `updatedAt = max(now, previous + 1 ms)` (`nextUpdatedAt`), so every change of the record gives a strictly later version, even within one millisecond or after a clock step back. Edits do not write `activityVersion` | `activityVersion` **cannot** serve: 10 §2 forbids returning internal version fields, and 08 §7 increments it on every deposit, withdrawal, transfer, and account opening, which would refuse edits for unrelated account activity. `updatedAt` is already in the contract, changes on exactly the record changes a reviewer sees (information and status), and is untouched by `touchActiveCustomer` (`timestamps: false`). No schema, validator, or index change. The status filter of API-13 and the coordination writes of 08 §7 are unchanged |
| I-12 | Client (CUS-D2): the form keeps a base record whose `updatedAt` is sent and whose values define the changed fields. On `CONCURRENT_MODIFICATION`, or after "Check status" finds a newer record, the latest record is read; fields the user did not change take the newer values, typed values are kept, and fields changed on both sides are listed with the newer value. Nothing is sent until the user chooses "Save after review", which sends only the user's changes on the newer version. If the record already shows the sent values, the dialog closes with the neutral information toast (I-09) | Owner requirements for P6-03; no automatic resend or overwrite |
| I-13 | Without `customers.view` (re-read in the transaction, G1-F6), API-11 to 13 answer `{id, customerNumber, status, updatedAt}` (`CustomerAcknowledgement`). `updatedAt` is included because a later edit must name the version (P6-03). The client seeds the detail cache and opens the new profile only from a full-record answer, so a permission removed during the session is handled by the server's answer | Owner requirement for P6-04 |

## Earlier pending owner decisions (Stage 06), as recorded before the decisions above

| ID | Question | Options | State |
|---|---|---|---|
| P6-01 | Name search and national-ID search examine every key of the two name indexes (case-insensitive expressions get no narrow index bounds). With 20,000 synthetic customers: a search count examines about 40,000 keys (about 50 ms); a page of a rare term or an exact national ID can examine all 20,000 documents through the `createdAt` index (about 150 ms). The cost grows linearly ([evidence](../reports/STAGE_06_SEARCH_EXPLAIN.md)) | **a)** accept for this educational scale and record it; **b)** add case-insensitive collation indexes on first and last name and match names by a collated range (index change, 08 §4.1 and `docs/database/`); **c)** store normalized lowercase name fields with indexes (schema change) | Decided above |
| P6-02 | `sort=customerNumber` reads the whole collection and sorts in memory: 10 §1.2 requires `_id` as the last sort key, and the unique `customerNumber` index does not contain `_id` | **a)** accept; **b)** omit the redundant `_id` tie-breaker for this unique key (identical order; a reading of 10 §1.2 to approve); **c)** add an index `{customerNumber, _id}` | Decided above |
| P6-04 | G1-F2: an actor whose custom role holds a customer mutation key without `customers.view` receives the list form (names, email, phone, masked national ID, status) of the customer it mutates; an unchanged edit is not audited. Default roles are unaffected | **a)** accept: a mutation key implies seeing the list-form fields of the customer it changes; **b)** answer a minimal shape (`id, customerNumber, status`) without `customers.view` (response contract change); **c)** require `customers.view` with each mutation key (permission contract change) | Decided above |
| P6-03 | Stale edit forms (I-04): the server cannot tell that a form was opened before another employee's change | **a)** accept last-writer-wins per field, as the contract states today; **b)** add an expected version or `updatedAt` precondition to API-12 (contract change, a later decision) | Decided above |

## Owner decision: accelerated workflow (2026-12-03, before Stage 07)

| ID | Decision | State |
|---|---|---|
| P6-05 | Stage 06 is recorded as **IMPLEMENTATION COMPLETE — ACCEPTANCE DEFERRED**. The full `test:e2e` regression and the 17 manual checks are deferred to the combined Stage 06 and Stage 07 final verification. Stage 06 is not closed. Unexecuted or interrupted tests stay unexecuted or interrupted (the last full `test:e2e` attempt is BLOCKED by memory, not PASS) | APPROVED |
| P6-06 | One local checkpoint commit of the Stage 06 implementation, explicitly marked as pending final acceptance. It is not a stage closure | APPROVED |
| P6-07 | Stage 07 may start before Stage 06 manual acceptance. Routine engineering decisions are delegated to the main agent and recorded; decisions that change business rules, security guarantees, schemas, dependencies, financial integrity, or scope still need the owner | APPROVED |
| P6-08 | The agent manages memory autonomously: it stops only project-owned processes (development servers, test runners, test browsers, project MongoDB) when unused, runs heavy tasks one at a time, and keeps the memory thresholds. It never stops unrelated applications, services, or system processes | APPROVED |

## Owner decision: closure (2026-12-03, after the combined acceptance)

| ID | Decision | State |
|---|---|---|
| P6-09 | After the combined manual acceptance of Stages 06 and 07 (Stage 06 checks 1 to 16 PASS, check 17 PARTIAL PASS as reported by the owner), the owner approved the final closure of Stage 06, and of Stage 07, with local closure commits and no push ([owner acceptance](../reports/STAGE_06_OWNER_ACCEPTANCE_REPORT.md), [final closure](../reports/STAGE_06_FINAL_CLOSURE_REPORT.md)). The P6-04 API answer of check 17 is covered by automated evidence, not by the manual check | APPROVED |

