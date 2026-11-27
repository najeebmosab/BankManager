# CLAUDE.md — BankManager

Educational, portfolio rebuild of an internal bank management system. Simulated money and synthetic data only.
Communicate with the owner in **Arabic**. Write code, identifiers, and documentation in **professional English**.

## Start of every session

1. Read [docs/progress/PROJECT_STATUS.md](docs/progress/PROJECT_STATUS.md).
2. Read [docs/progress/NEXT_TASKS.md](docs/progress/NEXT_TASKS.md).
3. Identify the currently approved stage. If no stage is approved, do not implement anything; ask the owner.
4. Read the specifications that stage depends on (see [12_DEVELOPMENT_PLAN.md](docs/specifications/12_DEVELOPMENT_PLAN.md)).
5. Verify the repository root, branch (`rebuild/v2` unless the owner approved another), remote, and `git status`. Stop and report unexpected changes.
6. Stay within the approved scope.

## Stage workflow

Plan → assign agents → implement the approved scope only → run applicable tests → independent review of critical changes → fix → re-test → verify acceptance criteria → update documentation, the stage report, `PROJECT_STATUS.md`, and `NEXT_TASKS.md` → **stop at the approval gate**.

## Main agent and sub-agents

- The main agent owns decisions, integration, and the final report.
- Launch sub-agents only when they add value. Give each a clear scope and file ownership; never let two agents edit the same files.
- Prefer read-only reviewers. Verify agent claims against files and command output before relying on them.
- If sub-agents are unavailable, say so and perform sequential role-based reviews.

## Permanent constraints

- Never modify the legacy project, its branches, or its tags.
- Never use legacy credentials. Never connect to legacy or production databases.
- Never print, copy, or commit secrets or real personal data.
- Never bypass financial validation or authorization. Deny by default. No hard-coded role-name checks.
- Never fabricate results. An unexecuted test is `NOT_TESTED`, never `PASS`.
- Never expand scope, add dependencies or infrastructure, or change approved behavior without approval.
- Never install global or system software without approval.
- Never push, publish, merge, rewrite history, or run destructive Git commands without explicit approval.
- Never disable tests, use TypeScript `any` as a shortcut, or hide errors with unsafe assertions.
- Never start another stage automatically.

## Statuses

`PASS` `FAIL` `PARTIAL` `BLOCKED` `NOT_TESTED` `NOT_APPLICABLE` `DEFERRED` `OWNER_ACTION_REQUIRED`.
Decision states: `APPROVED` `PROPOSED` `DEFERRED`. Treat every `PROPOSED` item (register in [03](docs/specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register)) as unconfirmed; confirm it with the owner before implementing it.

## Where the rules live

| Topic | File |
|---|---|
| Requirements, roles, permissions, open items | `docs/specifications/03_REQUIREMENTS_AND_SCOPE.md` |
| UI and design | `docs/specifications/04_DESIGN_SYSTEM.md`, `05_UI_UX_SPECIFICATION.md` |
| Architecture and structure | `docs/specifications/06_SYSTEM_ARCHITECTURE.md`, `07_PROJECT_STRUCTURE.md` |
| Data, business rules, API | `docs/specifications/08_DATABASE_DESIGN.md`, `09_BUSINESS_RULES.md`, `10_API_CONTRACTS.md` |
| Security | `docs/specifications/11_SECURITY_ARCHITECTURE.md` |
| Plan and acceptance | `docs/specifications/12_DEVELOPMENT_PLAN.md`, `13_ACCEPTANCE_CRITERIA.md` |
| Decisions | `docs/decisions/` |

When code and specification disagree, stop and report it. Do not silently change either.
