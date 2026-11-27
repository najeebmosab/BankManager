# ADR-008 — Dynamic RBAC

- **Status:** APPROVED (details PROPOSED in OI-01, OI-03, OI-04, OI-20, OI-26; OI-27 open)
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
Database reads on every request. Whether peers with equal authority can administer each other is PROPOSED (OI-26), and an email-change takeover path is unresolved (OI-27). The default Bank Manager cannot complete employee creation (intentional).
