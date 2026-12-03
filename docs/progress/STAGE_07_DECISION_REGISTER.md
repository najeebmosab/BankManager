# Stage 07 — decision register

Owner authorization: 2026-12-03, accelerated workflow (Stage 06 register, P6-05 to P6-08). Routine engineering decisions are delegated to the main agent; each is recorded here with its reason. Decisions that would change approved business rules, security guarantees, schemas, dependencies, financial integrity, or scope go to the owner.

## Delegated decisions (main agent)

| ID | Decision | Reason | State |
|---|---|---|---|
| D7-01 | **OI-11 implemented as specified:** freeze, unfreeze, and close do not depend on the customer's status (BR-ACC-07) | The specification (09 BR-ACC-07, 03 OI-11) prescribes it; these operations move no money. OI-11 is still marked PROPOSED, so **the owner is asked to confirm it at the combined acceptance gate**; reverting would be a one-condition change | **APPROVED by the owner** (2026-12-03, closure; OI-11 APPROVED) |
| D7-02 | Q-01 and Q-02 kept: the Account DTO has no customer status (pages read API-10 with `customers.view`); the account list has no date filter | No API change, as the approval status requires | APPROVED (delegated) |
| D7-03 | `balanceMinor` is returned as a JSON integer converted with `fromStoredMinor`; the stored value stays int64 | 10 §1 (money as integer agorot); JSON has no int64; the maximum balance (1,000,000,000) is a safe integer | APPROVED (delegated) |
| D7-04 | The answer of API-18 to API-21 is the Account; the customer summary is embedded only if `customers.view` is among the permissions read in the transaction (OI-07, G1-F6). **An actor without `accounts.view` receives an acknowledgement `{id, accountNumber, status, updatedAt}`** with no balance or customer | The same rule the owner approved for customers (P6-04): a mutation never returns data the actor may not view. Default roles always pair the mutation keys with `accounts.view`, so they are unaffected. 10 §2 and §5 updated | **APPROVED by the owner** (2026-12-03, closure) |
| D7-05 | Freeze, unfreeze, and close carry no version in the request: each is conditional on the current status (and zero balance for close), `version`+1, in one transaction | The contract defines no body; a status precondition cannot lose an update, and a second identical request is refused with `INVALID_STATUS_TRANSITION` | APPROVED (delegated) |
| D7-06 | Account opening writes the customer coordination field (`touchActiveCustomer`, `updatedAt` unchanged) before inserting; a customer found inactive or suspended is `CUSTOMER_NOT_ACTIVE` | 08 §7 and BR-CON-02 (T-CON-01); `updatedAt` stays the customer's edit version (P6-03) | APPROVED (delegated) |
| D7-07 | Audit: `account.opened` (entity Account) records `accountNumber`, `accountType`, `status`, and `customerId` as an identifier; `frozen`, `unfrozen`, `closed` record `status` from and to | BR-AUD-02, 03; OI-16 (account events have their own entity) | APPROVED (delegated) |
| D7-08 | API-16 `search` is an escaped, anchored prefix on the account number, upper-cased (the number is stored upper case); `sort=accountNumber` has no `_id` tie-breaker | The S6-04 search pattern and the P6-02 rule for unique keys | APPROVED (delegated) |
| D7-09 | API-22 is implemented read-only with the Transaction DTO of 10 §2; `balanceSnapshots` is always included (API-22 requires `accounts.view`). Until Stage 08 no transaction exists except test fixtures; history rows do not open TXN-02 (Stage 08) | Stage 07 scope (12) includes API-22 and the history view | APPROVED (delegated) |
| D7-10 | Account pages show no Deposit, Withdraw, or Transfer action | Those dialogs and APIs are Stage 08 | APPROVED (delegated) |
| D7-11 | Unknown outcomes on account dialogs follow Stage 06 I-09: the record (or the customer's accounts after an opening) is refetched; success is never claimed from a match alone, and nothing is resent automatically | ACC-D1 to D4 specifications; Stage 06 V-06 | APPROVED (delegated) |
| D7-12 | API-14 and API-22 accept no `search` parameter | 10 names no search field for them (API-14 lists `status` and `sort` only; API-15, which API-22 follows, names none). An unknown parameter is refused, as every query is allowlisted | **APPROVED by the owner** (2026-12-03, closure) |

## Items for the owner at the combined acceptance gate

The independent backend review (R7-B1, R7-B2) asked that these be confirmed explicitly, because they change or settle approved contract text:

| Item | Question | Effect if rejected |
|---|---|---|
| D7-01 (OI-11) | May freeze, unfreeze, and close proceed whatever the customer's status? | One condition added to API-19 to 21 |
| D7-04 | Should API-18 to 21 answer an acknowledgement (no balance or customer) to an actor without `accounts.view`? | The full Account is returned to every mutation key holder |
| D7-12 | Should API-14 and API-22 refuse `search`, since no search field is named? | A search field must be chosen and implemented |

## Owner decisions at closure (2026-12-03)

After the combined manual acceptance, the owner answered the three items above explicitly, each as a separate question, and approved the closure of Stages 06 and 07.

| ID | Owner answer | Effect |
|---|---|---|
| D7-01 (OI-11) | **Yes, approved.** Freeze, unfreeze, and close of an existing account proceed whatever the customer's status, subject only to the account's own rules (status transition; zero balance for closure) | OI-11 and BR-ACC-07 are APPROVED (03 updated); no code change |
| D7-04 | **Yes, approved.** API-18 to API-21 answer only an acknowledgement (number and status, no balance or customer) to an actor without `accounts.view` | Implemented as recorded; no code change |
| D7-12 | **Yes, approved.** API-14 and API-22 offer no text search; their filters stay as the contract names them | Implemented as recorded; no code change |

Stage 08 decisions (ADR-014, D-07 access rule, D-08, D-12, Q-11, Q-12) were not taken in this session.

