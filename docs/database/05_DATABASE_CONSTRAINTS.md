# 05 — Constraints and Their Limits

Four layers protect the data. Only the first two apply to every writer.

1. **Validator and unique index** (database): apply to all writes unless a user may bypass validation.
2. **Database privileges**: what the runtime user may do at all.
3. **Mongoose schema and hooks**: apply only to writes made through the models, and driver calls bypass them.
4. **Services** (later stages): rules that span documents or depend on the actor.

## Enforced by the database

- Exactly the listed fields, BSON types, enums, lengths, and patterns ([03](03_COLLECTION_SCHEMAS.md)); validation level `strict`, action `error`.
- Money is `long`. Transaction amount 1 to 100,000,000 agorot; balance and snapshots 0 to 1,000,000,000.
- Transaction shape by type: which accounts are null, one or two snapshots, source differs from destination, snapshot order (source then destination), and `after − before = ±amount`.
- A closed account has a zero balance and a `closedAt`; any other account has no `closedAt`.
- An activated employee has a password hash.
- A role is either ordinary or the single protected role with 26 distinct permission references and a guard counter.
- `settings` has the identifier `system` only.
- Audit entries: the `settings` entity has a null `entityId`; personal-data fields at the top level of `changes` may only hold `[REDACTED]`.
- Uniqueness and TTL as listed in the [index catalog](04_INDEX_CATALOG.md).

## Enforced only by the application

| Rule | Where | Why not in the database |
|---|---|---|
| Date of birth is a real past date within 120 years | customer model | Depends on the current date; the validator checks only the format |
| Immutable fields, including employee sign-in email (OI-27) and `createdAt` | Mongoose `immutable`; replacement operations are refused on every model. Query updates usually drop the field and report success without changing it. Explicit override options (`overwriteImmutable`, `strict: false`, update pipelines) and driver calls bypass this | A validator cannot compare old and new values |
| Protected role cannot be renamed, deleted, or assigned by non-holders; last administrator | Stage 05 services | Depends on the actor and other documents. The validator blocks removing a permission from the protected document, not deleting or rewriting the document |
| Nested personal data and secrets in audit `changes` | `audit-changes.ts` | Arbitrary nesting |
| Sensitive fields hidden and national ID masked | `select: false`, JSON transforms | Presentation concern. `lean()` and driver reads bypass masking, so future responses must map fields explicitly |
| Append-only ledger and audit | Mongoose hooks **and** database privileges | Hooks alone are not a guarantee; the missing `update`/`remove` privilege is |
| Allowed status transitions | Later services | Needs old and new values |

## Duties of later stages

- Convert `bigint` money to safe-integer numbers in every response: serializing a model document with money to JSON throws.
- Store the output of `normalizeDescription`, so the stored description matches the fingerprint.
- Freeze, unfreeze, and close need their own conditional writes (status, zero balance for closing, version increment); no primitive exists yet.

## Not guaranteed by anything yet

- That a referenced document exists ([02](02_ENTITY_RELATIONSHIP_DIAGRAM.md)).
- That the 26 references of the protected role are the 26 existing permissions (the seed restores this).
- That a balance equals the sum of its ledger records, or that a balance change has a ledger record. The Stage 08 services must write both in one transaction.
- That data written with validation bypassed is valid. The runtime user cannot bypass validation. The development maintenance user has no bypass action but can change validators (`collMod`); the test maintenance user can bypass validation, in the test database only.
