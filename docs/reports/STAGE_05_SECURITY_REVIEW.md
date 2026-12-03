# Stage 05 — security review (gate G1)

Date: 2026-12-03. Scope: the Stage 05 server changes (API-28 to API-39, administration helpers, audit rules, schemas, DTOs, OpenAPI, tests). Reviewer: an independent, read-only sub-agent that did not write the code; it ran no tests or processes. The main agent verified each finding against the code.

## Result

**No Critical or High finding.** Gate G1 passes after the fixes below.

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| F1 | Low | API-31 did not increment the employee version, while BR-EMP-03 ("apply the change, increment the employee version") requires it. Implementation decision I-03 had chosen otherwise; an implementation decision may not override an approved rule | **Fixed:** API-31 now increments the version; I-03 withdrawn in the [decision register](../progress/STAGE_05_DECISION_REGISTER.md) |
| F2 | Low (tests) | No API-level test of OI-04: equal permissions without holding the protected role do not reach the protected role or its holders | **Fixed:** a database test with a custom role holding all 26 keys against API-30 to 33 and the assignable list |
| F3 | Info | `LAST_ADMINISTRATOR` cannot be reached through HTTP: an actor who may target a protected-role holder is always another counted administrator. In T-CON-03 the loser is stopped by the in-transaction re-read (`SESSION_REVOKED` or `FORBIDDEN`); the count itself is proven by a direct call | Recorded: no report claims an HTTP-level `LAST_ADMINISTRATOR` proof. The rule stays as defence in depth (Q-04) |
| F4 | Info | If the commit outcome of API-30 is unknown, `TRANSACTION_OUTCOME_UNKNOWN` is answered and no mail is sent; the employee may exist, pending | Accepted: recovery through forgot password (OI-02, I-07) |
| F5 | Info | Deactivating a pending employee clears the activation token; after reactivation the employee uses forgot password | Accepted: BR-EMP-06; noted for the interface |

## Checked and found correct

- **Escalation:** role create (new ⊆ actor), edit (current and new ⊆ actor; protected → `PROTECTED_ROLE`), delete (⊆ actor, unassigned, not protected); employee create, edit, status (target role within the actor's authority), and assignment (current and new role within it). The protected role needs a holder on every path. Peers allowed (OI-26). No body accepts `email` except API-30 (OI-27).
- **Self-targeting:** own role and status refused before any no-op branch; own name and phone allowed (Q-03).
- **Last administrator:** counts active, activated holders of the protected role other than the target, under the guard.
- **Transactions:** the guard is the first write; actor, session, permissions, target, and roles are read again inside the transaction; writes are conditional; the audit entry uses the same session; mail is sent only after commit.
- **Races:** BR-CON-05 (role version written on assignment and creation; deletion conditional and counted under the guard), BR-CON-08 (token issuance conditional on version and status; deactivation removes the token and revokes sessions in one transaction).
- **Injection:** `sanitizeFilter` on; every `odm.trusted` wraps only server-built operators; search escaped and bounded; sort and filters allowlisted.
- **Exposure:** explicit DTO allowlists; no credential, token, version, or permission-identifier field in any response; the mail-failure log holds no address or token.
- **Audit:** per-action allowlists, personal fields redacted.
- **Routes:** every route declared; API-34 checks its mode's key before parsing (I-01, I-02).

Not reviewed in depth: the OpenAPI description file (documentation only) and the existing transaction runner internals (reviewed in Stage 04).
