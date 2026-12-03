# ADR-008 — Dynamic RBAC

- **Status:** APPROVED (OI-01, OI-04, and OI-27 approved in Stage 02; OI-03 and OI-20 approved in Stage 04A on 2026-11-30; OI-26 approved in Stage 05 on 2026-12-03)
- **Related requirements:** FR-RBAC-01, FR-RBAC-03, FR-RBAC-04; BR-RBAC-01, BR-RBAC-03, BR-RBAC-05, BR-RBAC-06, BR-EMP-02, BR-EMP-03

## Context
Five default roles plus custom roles, with protection against privilege escalation.

## Decision
26 application-defined permission keys; one role per employee; permissions resolved per request; deny by default; an actor may only affect authority within their own; one immutable system identifier protects the System Administrator role; at least one active administrator.

## Alternatives considered
Hard-coded role checks; multiple roles or per-employee overrides; permissions embedded in tokens; a ranked role hierarchy.

## Rationale
Permission-subset comparison is simple, works for custom roles, and needs no hierarchy. Per-request loading applies changes immediately.

## Consequences
Database reads on every request. Peers with equal authority may administer each other (OI-26, approved 2026-12-03). Employee sign-in emails are immutable through application APIs, which closes the email-change takeover path by design (OI-27; not verified at runtime). The default Bank Manager cannot complete employee creation (intentional).
