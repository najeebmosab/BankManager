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

No approved behaviour other than these decisions changed. Carried exceptions are unchanged: S4-9 DEFERRED, no production mail transport, legacy credential remediation open, the listed platforms `NOT_TESTED`.

## Implementation decisions taken during Stage 06

Engineering choices consistent with the specifications, recorded as they arise. Anything that changes approved behaviour goes to the owner first.

| ID | Decision | Reason |
|---|---|---|

## Pending owner decisions (Stage 06)

| ID | Question | Options | State |
|---|---|---|---|
