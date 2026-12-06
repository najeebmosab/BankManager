# Stage 10 code review

Independent read-only review (separate agent), 2026-12-06, of the settings and audit-log modules, the new client features, the session-controller changes and the customer Activity tab. Specifications compared: API-47 to 49, BR-SET, BR-AUD, 08 §4.8 and 4.9, the six page specifications.

| # | Severity | Finding | Resolution |
|---|---|---|---|
| 1 | Medium | SET-01 reset the form on a background refetch, silently discarding unsaved input | Fixed: the form resets only when it is not dirty |
| 2 | Low | Comment said last-write-wins; code refuses a lost race with 409 | Fixed: comment states both |
| 3 | Low | `ChangeDiff` row key was the display label | Fixed: key by raw field name |
| 4 | Low | A non-scalar `{from,to}` value renders as "—" | Accepted: unreachable; the writer stores strings only |
| 5 | Low | After a network failure on password change the session is already revoked; the next 401 reads "session-expired" | Accepted: cosmetic |

No Critical or High finding. Checked and fine: route permissions and the live check in the transaction, strict query schemas without operators, business-date boundaries, stable paging, redaction and the DOM, atomicity and no-op, permission-gated client requests, session end after a password change, table accessibility.

Not verified by the reviewer (covered by tests): OpenAPI content, query-cache clearing at sign-out.
