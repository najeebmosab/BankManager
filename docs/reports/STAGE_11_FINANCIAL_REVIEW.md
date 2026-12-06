# Stage 11 financial integrity review (ADR-014 B+)

2026-12-06. Independent read-only review of the financial code. Result: **nothing lets money be created, lost, or double-spent; no Critical, High or Medium finding.**

- Arithmetic: safe integers in `shared/money.ts`; `toStoredMinor`/`fromStoredMinor` are the only bigint conversions; aggregates fail loudly out of range; limits: amount 1 to 100,000,000, balance 0 to 1,000,000,000; no floating-point money (grep).
- Atomicity: operation record, customer coordination, balance writes, ledger insert and audit entry commit together in `settlePending`. Business conditions sit in the update filters (debit needs active and sufficient balance; credit needs headroom). A filter that matches nothing aborts everything. Accounts are written in ascending order (no deadlock). Body retry is bounded; after an unknown commit result the body is never rerun.
- Idempotency and recovery: durable record per `{performedBy, idempotencyKey}` with a request fingerprint; `pending → executed|rejected|cancelled` guarded by `status: 'pending'`; cancel-by-key tombstone; one pending operation per employee (partial unique index); ledger unique key as a second guard.
- Rules: same-account transfers rejected; closed and suspended accounts and customers handled in `decide`; ledger fields immutable; corrections are compensating transactions only (no approval workflow, so no self-approval path).
- Audit: `transaction.*` and cancellation entries use the same session.
- Evidence of execution: `financial-*`, `idempotency`, `transactions` database suites (1376 database tests pass) and e2e parts p07 to p12.
