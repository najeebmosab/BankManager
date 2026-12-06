# Stage 06 — customer search and list execution plans

Evidence required by the owner's Stage 06 authorization (search and performance) and by [08 §9](../specifications/08_DATABASE_DESIGN.md#9-implementation-verification) items 3 and 4. **No index or schema change was applied.** Owner decisions of 2026-12-03 ([decision register](../progress/STAGE_06_DECISION_REGISTER.md#owner-decisions-on-the-pending-items-2026-12-03-stage-06-resumption)): **P6-01 a** (linear search cost accepted; optimization deferred) and **P6-02 b** (no `_id` tie-breaker on the unique customer number). Sections 2 to 5 are the evidence the decisions were taken on; section 6 is the new evidence after P6-02.

## 1. Method

- Test `server/src/tests/database/customers-explain.db.test.ts`, run with `npm run test:db -- customers` on the isolated test replica set (MongoDB 8.0.38, database `bankmanager_test`), 2026-12-03. Newly executed.
- 20,000 synthetic customers: 10 first names, 8 last names, generated emails and phones, nine-digit synthetic national IDs from `500000000`, 10 % suspended, about 4 % inactive, one creation about every 26 minutes over 2025. No real data.
- Each query is the exact filter, projection, sort, skip, and limit of API-09 (`customerListFilter`, `customerListSort`, `LIST_PROJECTION`), explained with `executionStats`. "Count filter" rows explain the same filter without sort or limit, which is the work `countDocuments` does for the pagination total.
- Raw evidence (outside the repository): `<dev-root>\tools\verify-stage06\wp3\customer-explain.json` (before I-02) and `customer-explain-2.json` (after I-02).
- The test asserts only what the 08 §4.1 indexes guarantee (default, last-name, status, and date paths use an index without an in-memory sort; the exact national ID is found); the search plans are recorded, not asserted.

## 2. Results (after I-02)

| Query | Keys examined | Documents examined | Returned | ms | Winning plan |
|---|---:|---:|---:|---:|---|
| default, first page | 20 | 20 | 20 | 0 | `LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(createdAt_id)` |
| default, page 50 | 1000 | 20 | 20 | 7 | `LIMIT <- PROJECTION_SIMPLE <- FETCH <- SKIP <- IXSCAN(createdAt_id)` |
| sort lastName | 20 | 20 | 20 | 1 | `LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(lastName_firstName_id)` |
| sort customerNumber | 0 | 20000 | 20 | 19 | `PROJECTION_SIMPLE <- SORT <- COLLSCAN` |
| status suspended | 20 | 20 | 20 | 0 | `LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(status_createdAt_id)` |
| status suspended (count filter) | 2000 | 2000 | 2000 | 3 | `FETCH <- IXSCAN(status_createdAt_id)` |
| created range | 20 | 20 | 20 | 0 | `LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(createdAt_id)` |
| created range (count filter) | 1715 | 1715 | 1715 | 3 | `FETCH <- IXSCAN(createdAt_id)` |
| status and range | 20 | 20 | 20 | 0 | `LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(status_createdAt_id)` |
| search exact national ID | 20000 | 20000 | 1 | 143 | `SUBPLAN <- LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(createdAt_id)` |
| search exact national ID (count filter) | 40003 | 1 | 1 | 49 | `SUBPLAN <- FETCH <- OR <- [IXSCAN(customerNumber_unique) | IXSCAN(lastName_firstName_id) | IXSCAN(firstName_id) | IXSCAN(email) | IXSCAN(phone) | IXSCAN(nationalId_unique)]` |
| search name prefix "da" | 60 | 60 | 20 | 5 | `SUBPLAN <- LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(createdAt_id)` |
| search name prefix "da" (count filter) | 44001 | 6000 | 6000 | 59 | `SUBPLAN <- FETCH <- OR <- [IXSCAN(customerNumber_unique) | IXSCAN(lastName_firstName_id) | IXSCAN(firstName_id) | IXSCAN(email) | IXSCAN(phone)]` |
| search name prefix "Mizra" | 140 | 140 | 20 | 54 | `SUBPLAN <- LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(createdAt_id)` |
| search name prefix "Mizra" (count filter) | 40001 | 2500 | 2500 | 67 | `SUBPLAN <- FETCH <- OR <- [IXSCAN(customerNumber_unique) | IXSCAN(lastName_firstName_id) | IXSCAN(firstName_id) | IXSCAN(email) | IXSCAN(phone)]` |
| search number prefix | 20000 | 20000 | 10 | 156 | `SUBPLAN <- LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(createdAt_id)` |
| search number prefix (count filter) | 40012 | 10 | 10 | 51 | `SUBPLAN <- FETCH <- OR <- [IXSCAN(customerNumber_unique) | IXSCAN(lastName_firstName_id) | IXSCAN(firstName_id) | IXSCAN(email) | IXSCAN(phone)]` |
| search email prefix | 1581 | 1581 | 20 | 49 | `SUBPLAN <- LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(createdAt_id)` |
| search email prefix (count filter) | 40140 | 139 | 139 | 50 | `SUBPLAN <- FETCH <- OR <- [IXSCAN(customerNumber_unique) | IXSCAN(lastName_firstName_id) | IXSCAN(firstName_id) | IXSCAN(email) | IXSCAN(phone)]` |
| search phone prefix | 18020 | 18020 | 20 | 147 | `SUBPLAN <- LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(createdAt_id)` |
| search phone prefix (count filter) | 41003 | 1000 | 1000 | 53 | `SUBPLAN <- FETCH <- OR <- [IXSCAN(customerNumber_unique) | IXSCAN(lastName_firstName_id) | IXSCAN(firstName_id) | IXSCAN(email) | IXSCAN(phone)]` |
| search rare prefix "zz" | 20000 | 20000 | 0 | 140 | `SUBPLAN <- LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(createdAt_id)` |
| search rare prefix "zz" (count filter) | 40000 | 0 | 0 | 48 | `SUBPLAN <- FETCH <- OR <- [IXSCAN(customerNumber_unique) | IXSCAN(lastName_firstName_id) | IXSCAN(firstName_id) | IXSCAN(email) | IXSCAN(phone)]` |
| search "da", sort lastName | 20 | 20 | 20 | 2 | `SUBPLAN <- LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(lastName_firstName_id)` |
| search "da", sort lastName (count filter) | 44001 | 6000 | 6000 | 61 | `SUBPLAN <- FETCH <- OR <- [IXSCAN(customerNumber_unique) | IXSCAN(lastName_firstName_id) | IXSCAN(firstName_id) | IXSCAN(email) | IXSCAN(phone)]` |
| search "da" and status | 153 | 153 | 20 | 2 | `LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(status_createdAt_id)` |
| search "da" and status (count filter) | 400 | 400 | 50 | 3 | `FETCH <- IXSCAN(status_createdAt_id)` |

## 3. Before I-02

The first run matched all five search fields with a case-insensitive expression. Every search count then examined **100,000 keys** (all keys of the five indexes, 110 to 135 ms). I-02 matches the customer number, email, and phone in their stored case (enforced by the collection validator: uppercase, lowercase, digits), which gives those three branches narrow bounds: the same counts now examine about **40,000 keys** (the two name indexes in full), 48 to 67 ms. Results are unchanged (unit and database tests).

## 4. Findings

| # | Finding | Assessment |
|---|---|---|
| E1 | Default list, page navigation, status filter, date range, and last-name sort read about 20 keys per page through `createdAt_id`, `status_createdAt_id`, and `lastName_firstName_id`; no in-memory sort. Deep pages cost `skip` keys (1,000 keys for page 50) | PASS; skip cost is bounded by `MAX_PAGE` × page size |
| E2 | Count of a status or date filter examines the matching keys only (2,000 and 1,715) | PASS |
| E3 | Case-insensitive anchored expressions on first and last name get no narrow index bounds: every search count examines all keys of both name indexes (about 2 × N) | Linear in the number of customers. **P6-01** |
| E4 | A search page whose term matches few customers (a rare prefix, a customer number, an exact national ID) is answered by walking `createdAt_id` in sort order and filtering: up to N documents examined (20,000, about 150 ms) | Linear. **P6-01** |
| E5 | `sort=customerNumber` uses a collection scan and an in-memory sort of the whole result: 10 §1.2 requires `_id` last, and the unique `customerNumber` index has no `_id` | Bounded by the 100 MB sort memory limit; at this scale 17 ms. **P6-02** |
| E6 | The national ID is never matched in part: the branch exists only for a whole nine-digit term and then is an equality on `nationalId_unique` | PASS (OI-10) |

## 5. Options for the owner

- **P6-01** — a) accept the linear cost at this educational scale; b) case-insensitive collation indexes on first and last name with collated range matching for names (index change; 08 §4.1 and `docs/database/` updated, tests added); c) stored lowercase name fields with indexes (schema change). Recommendation: **a** for now; b if the project ever targets large data sets. Either b or c needs owner approval before any change.
- **P6-02** — a) accept; b) omit the redundant `_id` tie-breaker for the unique customer number (identical order); c) add `{customerNumber: 1, _id: 1}`. Recommendation: **b** (no index, identical results), which is a reading of 10 §1.2 that the owner must approve.

## 6. After the owner decisions (new evidence, 2026-12-03)

Executed after P6-02 was implemented, on the same 20,000 synthetic customers (`customers-explain.db.test.ts`, test replica set; raw output `<dev-root>\tools\verify-stage06\p6\customer-explain.json`, outside the repository). Each row is one `find` with the API-09 projection, sort, skip, and limit.

| Query | Keys examined | Docs examined | Returned | ms | Plan |
|---|---|---|---|---|---|
| sort customerNumber asc | 20 | 20 | 20 | 0 | `LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(customerNumber_unique)` |
| sort customerNumber asc, page 50 | 1000 | 20 | 20 | 1 | `LIMIT <- PROJECTION_SIMPLE <- FETCH <- SKIP <- IXSCAN(customerNumber_unique)` |
| sort customerNumber desc | 20 | 20 | 20 | 0 | `LIMIT <- PROJECTION_SIMPLE <- FETCH <- IXSCAN(customerNumber_unique)` |
| sort customerNumber desc, page 50 | 1000 | 20 | 20 | 1 | `LIMIT <- PROJECTION_SIMPLE <- FETCH <- SKIP <- IXSCAN(customerNumber_unique)` |

- **P6-02 (E5 resolved):** the sort is served by the existing unique index in both directions; no `COLLSCAN` and no in-memory `SORT` (before: `SORT <- COLLSCAN`, 20,000 documents). These facts are now **asserted** by the test. Order and pagination in both directions, with uniqueness, are asserted in `customers.db.test.ts` ("sorts deterministically with _id and reports pagination totals").
- **P6-01 (E3, E4 accepted):** the search plans of this run match section 2 (for example, the "zz" count examines 40,000 keys; a rare-term page examines 20,000 documents in about 160 ms). They remain recorded, not asserted, as an accepted limitation; optimization is DEFERRED.
- All other plans (default order, last name, status, created range) are unchanged and still asserted.

