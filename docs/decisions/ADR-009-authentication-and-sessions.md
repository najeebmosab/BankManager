# ADR-009 — Authentication and Session Management

- **Status:** APPROVED (grace window and token format, OI-08, approved in Stage 04A on 2026-11-30)
- **Related requirements:** FR-AUTH-01, FR-AUTH-02, FR-AUTH-03; BR-AUTH-01, BR-AUTH-02, BR-AUTH-03, BR-AUTH-04, BR-AUTH-05, BR-AUTH-09

## Context
Sessions must survive reloads and multiple tabs while detecting replay and allowing immediate revocation.

## Decision
15-minute JWT access tokens in memory; rotating refresh tokens in HttpOnly cookies; one hashed session document per sign-in; absolute 24-hour or 7-day expiry; atomic rotation; a short window in which the previous token receives a retry response and no credentials; later reuse revokes the session; client lock coordination only as an availability aid.

## Alternatives considered
A server-side session cookie only; long-lived tokens; returning the newest token to a replayed one within a window (rejected: it gives credentials to a replayer); no window (multi-tab races would revoke legitimate sessions).

## Rationale
Balances usability with fail-closed replay handling.

## Consequences
A lost rotation response forces a new sign-in. Replay detection is delayed within the window. See [security §4](../specifications/11_SECURITY_ARCHITECTURE.md#4-session-lifecycle-and-refresh-rotation).
