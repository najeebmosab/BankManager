# ADR-011 — MongoDB Environment Selection

- **Status:** DEFERRED until Stage 02
- **Related requirements:** NFR-DATA-02, NFR-QA-01

## Context
Stage 00A found no `mongod`, `mongosh`, or Docker on the PATH and no MongoDB Windows service. Financial operations and tests require transaction (replica-set) support.

## Decision
None yet. No option is selected and nothing is installed.

## Alternatives considered
To be evaluated in Stage 02: an in-memory replica set for tests; a local MongoDB installation; containerized MongoDB; a hosted development cluster.

A comparison of a local Community Server, Atlas, and Docker, with a recommendation, is prepared in [Stage 02 readiness §6](../reports/STAGE_02_READINESS.md#6-mongodb-environment-decision-adr-011). It is not a decision.

## Rationale
The choice involves installation approval and, for hosted options, new credentials.

## Consequences
Database implementation cannot begin until this is approved. Legacy databases and credentials are excluded from every option.
