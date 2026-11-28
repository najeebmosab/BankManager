# ADR-006 — Atomic Financial Operations

- **Status:** APPROVED (field names approved in Stage 02, OI-21)
- **Related requirements:** NFR-DATA-02; BR-FIN-04, BR-CON-01, BR-CON-03, BR-CON-04, BR-CON-06

## Context
Money movement must not race with other operations. Snapshot reads alone allow write skew.

## Decision
MongoDB multi-document transactions on a replica set; conditional atomic updates that carry the business conditions; explicit writes to shared documents (customer `activityVersion`, account `version`, role `version`, protected-role `guardVersion`) so competing operations conflict; at most 5 attempts with full revalidation; no non-atomic fallback.

## Alternatives considered
Version fields without shared writes (insufficient); application or distributed locks (new infrastructure); emulated two-phase commit.

## Rationale
Uses database guarantees with no extra infrastructure.

## Consequences
Contention on busy customers causes retries. Administrative mutations are serialized. Concurrency must be proven with integration tests on a real replica set.
