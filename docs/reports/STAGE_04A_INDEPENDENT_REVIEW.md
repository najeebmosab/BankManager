# Stage 04A — independent review

> **Historical.** Stage 04A closed on 2026-11-30; current results: [final closure report](STAGE_04A_FINAL_CLOSURE_REPORT.md). The text below records the state before closure.

Date: 2026-11-30. Scope: the uncommitted Stage 04A changes on `rebuild/v2` at `ad48e76`. Reviewer: a separate read-only agent. The main agent checked the findings against the files and made the fixes.

**Result: PASS for the review gate — no Critical finding; the one High finding is fixed in the proposal text.** Stage 04A itself stays PARTIAL ([readiness](STAGE_04A_READINESS_REPORT.md)).

Before the review, all 29 files matched the checkpoint hashes; they still matched after it.

## 1. Findings

| ID | Finding | Resolution | Status |
|---|---|---|---|
| H1 | The S4-14 seed could not run in development: the maintenance user cannot write `employees` or `auditLogs` (the test user can, so tests would hide it) | S4-14 revised: application user, no role change | Fixed in text; S4-14 approved by the owner on 2026-11-30 |
| M1 | Rotation Step 3 pasted line by line could overwrite the only backup; `icacls` result unchecked | Backup and restore are single guarded blocks | PASS (dry run, §2) |
| M2 | S4-14 omitted the 08 §7 coordination writes and did not select the role by `systemKey` | S4-14 revised | Fixed in text; with H1 |
| M3 | Runtime report named npm 11.2.0 where the log shows 11.6.0 | Row corrected; 11.2.0 with Node.js 24.22.3 NOT_TESTED | PASS |
| L1 | Weak assertions in `auth-dependencies.test.ts` | Strengthened; one test added | PASS |
| L2 | Rotation gaps: `BANKMANAGER_*` in `.env`, restore permissions and exit code, `foreign` instance | Instructions extended | PASS (text; restore dry run) |
| L3 | README activation did not set `npm_config_prefix` | Added | PASS (text); other computers NOT_TESTED |
| L4 | Plan lost `activatedAt`; T-CON-06 placed before its dependencies; plan approval missing from owner actions | Corrected | PASS |
| L5 | bcrypt cost change would create a sign-in timing difference | Recorded as a limit in S4-13 | Open; owner decision if the cost ever changes |
| L6 | `CLAUDE.md` (changed in Stage 04A) lets the decision register take precedence over the specifications for "approved in principle" IDs, a state `CLAUDE.md` does not define | Replaced by the owner's [precedence rule](../../CLAUDE.md#instruction-precedence) on 2026-11-30 | Resolved |
| L7 | Guard and lint coverage gaps | Recorded as limits in the [runtime report](STAGE_04A_RUNTIME_VERIFICATION.md#3-runtime-enforcement) | Accepted limit, pending owner |

No findings: runtime guard logic, lockfile changes, the `ajv` lint restriction in client sources, absence of authentication features, `any`, disabled tests, and inexact dependency versions. The reviewer found the logged results consistent with the claims and saw no data-destroying defect in the rotation code on reading.

## 2. Verification of the fixes

Node.js 24.22.3.

| Check | Status | Result |
|---|---|---|
| `auth-dependencies` and `runtime-guard` tests | PASS | 46 tests (2 files) |
| `npm run typecheck`, `lint`, `format:check` | PASS | |
| Backup and restore blocks, taken from the report, fed line by line to PowerShell 7 with dummy folders | PASS | Backup succeeds; a second backup refuses and keeps the first; restore succeeds; a second restore refuses without change |

Not repeated, because nothing they cover changed: client tests, other server tests, browser tests, build, audits. The full server suite was not re-run after adding one test; 383 is expected, not observed.

## 3. Not checked

- Credential rotation itself; the real data and backup folders; Windows PowerShell 5.1.
- Database and end-to-end suites (BLOCKED); Linux and GitHub Actions (NOT_TESTED).
- Network facts: release dates, advisories, provenance, Pwned Passwords terms, upstream npm issues.
- Specifications beyond the Stage 04 topics.

The reviewer ran its small read-only `node -e` checks on the global Node.js 24.8.0, against the project instruction. They wrote nothing and no result above depends on them.
