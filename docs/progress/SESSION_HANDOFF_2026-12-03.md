# Session handoff — 2026-12-03 (Stage 05 closure)

Status: **Stage 05 CLOSED** (PASS with recorded exceptions). **Stage 06 is planning only**: do not implement anything until the owner explicitly approves its plan.

## 1. How to resume

1. Read [CLAUDE.md](../../CLAUDE.md), [project status](PROJECT_STATUS.md), [next tasks](NEXT_TASKS.md), and the [Stage 05 final closure](../reports/STAGE_05_FINAL_CLOSURE_REPORT.md).
2. Verify the repository: root `C:\Dev\BankManager`, branch `rebuild/v2`, HEAD is the Stage 05 closure commit (hash in project status), `origin` never fetched or pushed.
3. The Stage 06 plan, `docs/progress/STAGE_06_PLAN.md`, is written after the closure commit and is intentionally **uncommitted** until the owner approves it, as the Stage 05 plan was. Do not discard it.

## 2. Runtime and data

| Item | State |
|---|---|
| Node.js | Isolated 24.22.3, activated per shell with `. C:\Dev\tools\use-bankmanager-node.ps1` |
| Development database | Stopped cleanly after the closure (`db:stop`). Data under `C:\Dev\data\bankmanager`, including the owner's administrator and the synthetic Stage 05 acceptance employees and roles, preserved |
| `npm run dev` | Started by the owner in their own window; the agent could not stop it (access denied). The owner stops it with Ctrl+C |
| Evidence | `C:\Dev\tools\verify-stage05\{baseline,wp4,g2,final3,closure}`, outside the repository |
| Memory | 8 GB: one heavy process at a time; `test:e2e` needs about 1.5 GB free |

## 3. Restrictions in force

No push, fetch, merge, rebase, history rewrite, or deployment; publication postponed until the project is complete. No paid services. No secrets opened or rotated. No destructive operation on the development database. Exceptions unchanged: S4-9 DEFERRED, no production mail transport, legacy credential remediation `OWNER_ACTION_REQUIRED`, `NOT_TESTED` platforms. Production readiness not claimed.
