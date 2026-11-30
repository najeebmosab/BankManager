# ADR-010 — Password and Employee Activation Policy

- **Status:** APPROVED (lifetime and local-only screening, OI-02 and OI-13, approved in Stage 04A on 2026-11-30; the compromised-password source, S4-9, is DEFERRED and blocks production deployment)
- **Related requirements:** FR-AUTH-04, FR-AUTH-05, FR-AUTH-06; BR-AUTH-06, BR-AUTH-07, BR-AUTH-08

## Context
bcrypt is approved but reads at most 72 bytes. New employees need a first password without shared secrets.

## Decision
bcrypt; minimum 15 characters; reject input above 72 UTF-8 bytes after NFC normalization; no truncation; local common-password blocking; benchmarked cost. Activation and reset use a hashed, purpose-bound, expiring, single-use token embedded in the employee document and consumed atomically.

## Alternatives considered
Argon2id or scrypt; pre-hashing before bcrypt; temporary passwords; a token collection; an external breach-check service.

## Rationale
Honors the approved algorithm and the nine collections without silently weakening either.

## Consequences
Non-Latin passphrases have a lower character maximum (about 36 for two-byte scripts). Changing the hashing strategy needs a new ADR and approval. Compromised-password coverage is limited.
