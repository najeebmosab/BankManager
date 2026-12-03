# Session handoff — 2026-12-02

Status: **PAUSED by the owner.** No project work is in progress. Do not resume, and do not start Stage 05, until the owner gives an explicit resume instruction.

## 1. Repository state (verified at handoff)

| Item | Value |
|---|---|
| Root | `C:\Dev\BankManager` |
| Branch | `rebuild/v2` |
| Remote | `origin` = `https://github.com/najeebmosab/BankManeger.git` (never fetched or pushed) |
| HEAD | `08bc653c8a1c8671eaabb7b475eb4bbec71b22d0` — `feat: complete authentication and authorization with owner acceptance` (Stage 04, local only, not pushed) |
| Stash | empty |

Uncommitted changes (documentation only; intentionally **not committed**, preserved on disk):

| File | State |
|---|---|
| `docs/progress/STAGE_05_PLAN.md` | untracked; Stage 05 plan, PROPOSED |
| `docs/progress/PROJECT_STATUS.md` | modified; records the Stage 04 commit hash, the Stage 05 plan link, and this handoff |
| `docs/progress/NEXT_TASKS.md` | modified; resume pointer to this handoff |
| `docs/progress/SESSION_HANDOFF_2026-12-02.md` | untracked; this file |
| `CLAUDE.md` | modified; latest-state line points to this handoff |

At handoff, `STAGE_05_PLAN.md` had SHA-256 `4c41da43a8947f7d866fd2dde794c40441a3b6dd57a90129339fc130b303bbc2`. Do not discard, stash, reset, or clean these files.

Ignored local content that must stay: `.env`, `.local/`, `node_modules/` (root, client, server), `client/dist/`, `server/dist/`, `test-results/`.

## 2. Runtime and data state

- No BankManager development server, test runner, browser test, or MongoDB process was running at handoff (process list checked for `node`, `mongod`, `mongo`, `vite`, `playwright`).
- Development data is preserved under `C:\Dev\data\bankmanager` (`development`, `test`, `logs`, `secrets`); nothing was opened, cleaned, reseeded, or dropped. The administrator account created by the owner for the Stage 04 acceptance checks is unchanged.
- No tests, installations, or builds were run in this handoff session.

## 3. Stage state

- Stage 04: **CLOSED** with the owner's approval (15 of 15 manual checks, [owner acceptance](../reports/STAGE_04_OWNER_ACCEPTANCE_REPORT.md)), committed as `08bc653`.
- Stage 05: **NOT STARTED.** Plan is PROPOSED ([STAGE_05_PLAN.md](STAGE_05_PLAN.md)).

## 4. Pending owner decisions

Before Stage 05 can start:

1. Approve the [Stage 05 plan](STAGE_05_PLAN.md).
2. Decide OI-26 (equal-permission peers), Q-03 (own name and phone through API-31), Q-04 (keep `LAST_ADMINISTRATOR`), Q-05 (role with no permissions) — options and recommendations in plan §2.
3. Confirm that `allowedActions` is server-computed and display-only on the client (plan §2).
4. Give a separate start instruction.
5. Decide whether to commit the Stage 05 planning documents (not authorized yet).

Other open owner items (not blocking the Stage 05 plan review): see [NEXT_TASKS.md](NEXT_TASKS.md) "Owner" items 3–9 (OI-09 reading, R3-13, legacy credential remediation, S4-9, `TXN-03` design inspection, pre-Stage 08 and pre-Stage 10 decisions, `C:\Dev` permissions).

Not authorized: push, publication, Stage 05 implementation, dependency changes.

## 5. Exact resume instructions

1. Read `CLAUDE.md`, `PROJECT_STATUS.md`, `NEXT_TASKS.md`, this handoff, and `STAGE_05_PLAN.md`.
2. Verify: branch `rebuild/v2`, HEAD `08bc653`, `git status` shows only the files in §1 (plus any change the owner made). Check the plan hash in §1; if it differs, report it before continuing. Stop and report any other unexpected change.
3. Confirm no stray project process is running.
4. Ask the owner (in Arabic) for the decisions in §4. Do not implement anything until the plan is approved and a start instruction is given.
5. When Stage 05 starts: follow plan §3 (P4 Node.js 24.x and advisory check on the start day, P5 baseline regression as work package 0). Activate the isolated runtime in every shell call (`. C:\Dev\tools\use-bankmanager-node.ps1`), and run one test, browser, build, or database process at a time.
