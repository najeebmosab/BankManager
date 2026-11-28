# ADR-007 — Financial Idempotency

- **Status:** APPROVED
- **Related requirements:** FR-TXN-05; BR-IDM-01, BR-IDM-02, BR-IDM-03, BR-IDM-04, BR-IDM-05, BR-IDM-06, BR-IDM-07, BR-IDM-08

## Context
Network failures and double submission must not repeat money movement.

## Decision
A required UUID `Idempotency-Key`; key and canonical request fingerprint stored on the successful transaction record; unique index on employee and key; the same fingerprint replays the original result; a different fingerprint conflicts; clients retry only with the same key.

## Alternatives considered
Disabling frontend buttons only; a separate idempotency collection (a tenth collection); persisting failed outcomes; expiring keys.

## Rationale
Storing the key on the record commits the key and the effect atomically within nine collections.

## Consequences
Keys are retained permanently. A rejected request may succeed later with the same key. Key lookup precedes business validation on every attempt. Recovery of an unresolved key is limited by this design; [ADR-014](ADR-014-server-side-financial-recovery.md) (PROPOSED) addresses it.
