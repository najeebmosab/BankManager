# ADR-003 — Feature-Based Monorepo

- **Status:** APPROVED
- **Related requirements:** NFR-ARC-02

## Context
Client and server are independent applications that evolve together.

## Decision
One Git repository with npm Workspaces (`client`, `server`), end-to-end tests in `tests/e2e`, feature folders on both sides, folders created only when needed. See [project structure](../specifications/07_PROJECT_STRUCTURE.md).

## Alternatives considered
Separate repositories; additional monorepo tooling; a shared contracts package from the start.

## Rationale
npm Workspaces is sufficient and adds no tool. A shared package is deferred until duplication justifies it.

## Consequences
One lockfile and atomic cross-application changes. Some schema duplication between client and server is accepted initially.
