# ADR-002 — Modular Monolith

- **Status:** APPROVED
- **Related requirements:** NFR-ARC-01

## Context
Single branch, one maintainer, strong consistency needs across customers, accounts, and transactions.

## Decision
One Express application organized by business module: routes → controllers → services → models. Versioned REST under `/api/v1`. Application creation is separate from server startup. No repository layer, dependency-injection container, or speculative abstraction.

## Alternatives considered
Microservices; a layered-by-type monolith; event sourcing or CQRS.

## Rationale
Local database transactions solve consistency simply, and module boundaries keep the code maintainable. The alternatives are excluded or add cost without need.

## Consequences
One deployable unit and one database. Module boundaries rely on conventions and lint rules. In-memory rate limiting assumes one instance.
