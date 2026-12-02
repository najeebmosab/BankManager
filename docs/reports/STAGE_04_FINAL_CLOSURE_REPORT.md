# Stage 04 — final closure report

Date: 2026-12-01; closed 2026-12-02. Branch `rebuild/v2`. **Not pushed. Stage 05 is not started.**

> **Update of 2026-12-02 — Stage 04 is CLOSED.** The owner reported 15 of 15 manual acceptance checks PASS and approved the stage, its tested flows, and their visual presentation. The final regression was repeated on the unchanged source and passed. All exceptions below remain. Production readiness is not claimed. Details: [owner acceptance report](STAGE_04_OWNER_ACCEPTANCE_REPORT.md). The owner authorized one local commit (section 6).

## 1. Result

**Stage 04: PASS with recorded exceptions; CLOSED on 2026-12-02 with the owner's approval.** The exceptions below are not successes.

| Exception | Status | Effect |
|---|---|---|
| Compromised-password source (S4-9) | `DEFERRED`; screening `NOT_TESTED` | AC-SEC-02 and AC-FUN-01 stay `PARTIAL`; production start is refused; blocks any deployment approval |
| Production mail transport | Not built | Production start is refused |
| Legacy credential remediation | `OWNER_ACTION_REQUIRED` | Blocks any push or publication |
| Screen readers, Firefox, Safari, physical devices, compiled server, Linux, GitHub Actions | `NOT_TESTED` | |
| Manual accessibility review (T-UI-05) | `PARTIAL` | Automated checks only |
| Stage 04 changes | Committed locally on 2026-12-02 by the owner's instruction (section 6); not pushed | |

## 2. Verification

Details and the scope of each run: [test matrix](STAGE_04_TEST_MATRIX.md). Reviews: [security](STAGE_04_SECURITY_REVIEW.md), [code](STAGE_04_CODE_REVIEW.md). No Critical or High finding is open.

| Check on the final source | Result |
|---|---|
| typecheck, lint, format:check, build | PASS |
| Unit and component tests | PASS: client 589; server 1049, 1 skipped (non-Windows) |
| Database tests | PASS: 941 |
| End to end, real API and database | PASS: 37 of 37 |
| Browser and accessibility | PASS: 30 batches, 791 executions (12 repeated on the last source, 18 unchanged) |
| `npm audit`, signatures | PASS: 0 advisories, 502 verified |
| T-SEC-18 pattern scan | PASS ([test matrix §3](STAGE_04_TEST_MATRIX.md#3-secret-scan)) |
| Development startup | PASS: health, client, proxy, and origin refusal checked, then stopped |

## 3. Local environment

Prepared on 2026-12-01, without opening any secret:

| Step | State |
|---|---|
| Root `.env` (untracked; it did not exist): development mode, client origin, `rules-only`, file mail | Created |
| Development database: `db:setup` | Done; no collection, validator, or reference data changed; 5 roles, no employee |
| Authentication secrets: `auth:secrets -- development` | Created outside the repository, never displayed |
| Startup check with `npm run dev` | PASS; processes and database stopped afterwards |
| First administrator | **Not created: the owner runs the command below in their own terminal** |

In PowerShell 7, one time:

```powershell
cd C:\Dev\BankManager
. C:\Dev\tools\use-bankmanager-node.ps1
npm run db:start
$env:SEED_ADMIN_EMAIL = 'admin@bank.example'
$env:SEED_ADMIN_PASSWORD = Read-Host -MaskInput 'Administrator password'
npm run db:seed-admin
Remove-Item Env:SEED_ADMIN_EMAIL, Env:SEED_ADMIN_PASSWORD
```

Then `npm run dev`, open `http://localhost:5173`, and afterwards stop it with Ctrl+C and run `npm run db:stop`. Rules and refusals: [administrator seed](../database/08_SEED_DATA_AND_BOOTSTRAP.md#development-administrator). Activation of a new employee cannot be tried by hand before Stage 05 (no employee creation); it is covered by the automated tests.

## 4. Open findings and limits

| Item | Severity | Why it stays open |
|---|---|---|
| R3-9 | Info | Matters only when feature data flows exist (Stage 05) |
| R4-2 | Info | Needs a new audit action: an owner decision |
| R4-3, R4-4 | Info | No harmful path found |
| R5-5, R5-9 | Info | Causes unproven; not seen again in the final runs |
| R5-7, R5-8 | Low | Timing-dependent and weak end-to-end checks; server tests cover the behaviour |
| R5-10, R5-11 | Info | Test configuration; CI never run |
| R2-6 | Info | Stage 05 structure note |
| Security limits | | [Security review §4](STAGE_04_SECURITY_REVIEW.md#4-accepted-or-recorded-limits) |
| V-2a fix | Low | Tested; not independently re-reviewed |

## 5. For the owner

| # | Action | When |
|---|---|---|
| 1 | ~~Try the application and approve or reject Stage 04~~ | **Done 2026-12-02**: 15 of 15 checks PASS, approved ([acceptance](STAGE_04_OWNER_ACCEPTANCE_REPORT.md)). The R3-13 screen was not among the checks |
| 2 | ~~If approved, instruct a local commit~~ | **Done 2026-12-02** |
| 3 | Confirm: a new recovery link is allowed within 5 minutes once the earlier one was used or removed (OI-09 as written; BR-AUTH-08 may read stricter). The tested interface and refusal texts were approved with the flows | Open; implemented as OI-09 is written |
| 4 | Decide OI-26 (equal-permission peers) and Q-03 | Before Stage 05 |
| 5 | Decide an audit action for a session replaced at sign-in (R4-2), or accept | Before Stage 10 |
| 6 | Decide the compromised-password source (S4-9) | Before any deployment |
| 7 | Confirm the legacy credential remediation | Before any push or publication |

## 6. Closure (2026-12-02)

| Item | Result |
|---|---|
| Owner manual acceptance | 15 of 15 PASS, owner-reported ([report](STAGE_04_OWNER_ACCEPTANCE_REPORT.md)) |
| Source | Byte-identical to `checkpoint5`; no source change during closure |
| Final regression (agent) | typecheck, lint, format:check, build PASS; client 589, server 1049 (1 skipped), database 941, end to end 37 of 37, browser `production-smoke` 18 of 18 PASS; other 29 browser batches reused from 2026-12-01 (same source) |
| Dependencies and secrets | `npm audit` 0, 502 signatures verified, `npm ls` clean, T-SEC-18 PASS (same 12 synthetic matches) |
| Development database and administrator | Preserved; not reset or reseeded |
| Exceptions | All of sections 1 and 4 carried forward unchanged |
| Local commit | Authorized by the owner; hash recorded in [project status](../progress/PROJECT_STATUS.md) after the commit (a commit cannot contain its own hash) |
| Push, merge, deployment | Not done; not authorized |

**Stage 04 is CLOSED.** Stage 05 is not started; its plan awaits the owner's approval.
