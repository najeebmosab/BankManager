# Stage 06 — session checkpoint

Resume point for a new session or after an interruption. Newest entry first. Recover context from the repository: read [CLAUDE.md](../../CLAUDE.md), [project status](PROJECT_STATUS.md), [next tasks](NEXT_TASKS.md), the [plan](STAGE_06_PLAN.md), the [decision register](STAGE_06_DECISION_REGISTER.md), and this file.

## Authorization (2026-12-03)

- The owner approved the plan and decisions S6-01 (a), S6-02 (a, subject to the OI-07 verification), S6-03 (a), S6-04 (a), S6-05 (b), S6-06 (a), S6-07 (confirmed) and authorized work packages 0 to 7 with independent reviews, corrections, and regression testing.
- Engineering requirements of the authorization: real `explain` evidence for search, filter, sort, and pagination (no index change without approval); escaped, bounded search input; no sensitive customer value in unauthorized responses, error details, logs, telemetry, audit, URL history, or client query-key diagnostics; concurrent duplicate national IDs; lost updates, stale writes, and authorization races reviewed; deactivation blocking tested with `active` and `frozen` fixtures; no automatic resend after an unknown outcome, reconciliation through the exact national ID only where authorized and never claimed from a match alone; all five APIs tested with permitted and forbidden actors; audit atomic and redacted.
- Authorized: one local documentation-only commit of the approved plan and decisions. **Not authorized:** push, fetch, merge, history rewrite, deployment, paid services, new dependencies or architectural layers, opening or rotating secrets, resetting or reseeding the development database, Stage 07, closing Stage 06, or committing its implementation before the owner's manual acceptance.
- Preserve the owner's administrator, employees, roles, and development data under `C:\Dev\data\bankmanager`.

## Work package state

| # | Package | State |
|---|---|---|
| 0 | Baseline regression and advisories | Not started |
| 1 | Customer read APIs (API-09, API-10) | Not started |
| 2 | Create and edit (API-11, API-12) | Not started |
| 3 | Status (API-13) | Not started |
| 4 | Gate G1: independent backend security review | Not started |
| 5 | Client (CUS-01, CUS-02, CUS-D1 to CUS-D5) | Not started |
| 6 | Gate G2: end to end, visual, responsive, accessibility | Not started |
| 7 | Gate G3: independent reviews, fixes, final regression, reports | Not started |

## Log

### 2026-12-03 — authorization and decisions recorded

- Repository verified: `C:\Dev\BankManager`, branch `rebuild/v2`, HEAD `35e84c6066523e65162710cb2765f130c3bc8f28`; working tree held only the expected documentation changes (`PROJECT_STATUS.md` hash line, untracked `STAGE_06_PLAN.md`); ignored paths are the usual build, dependency, environment, and local folders.
- S6-02: OI-07 verified against 10 §2; no material conflict ([register](STAGE_06_DECISION_REGISTER.md#s6-02-verification-of-oi-07-2026-12-03)).
- Decisions recorded in 03 §9 (OI-07, OI-16), 08 §9 (items 3, 4), 10 §4 (API-09 search), 12 (Stages 06 to 08 scope), the design approval status (S6-01, S6-05), and the register.
