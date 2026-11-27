# ADR-013 — Controlled Phase-by-Phase Development

- **Status:** APPROVED
- **Related requirements:** NFR-DOC-01, NFR-REPO-01

## Context
The owner wants verifiable progress and control over scope and risk.

## Decision
Stages 00–11, one approved stage at a time, with tests, independent review, documentation, a report, and an approval gate. No automatic continuation, push, or merge.

## Alternatives considered
Continuous autonomous implementation; feature branches without gates.

## Rationale
Detects defects and requirement conflicts early.

## Consequences
Progress waits on approvals. Status files must let a new session resume without chat history.
