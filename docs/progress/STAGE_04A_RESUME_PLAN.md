# Stage 04A — resume plan

> **Historical.** Stage 04A closed on 2026-11-30; current state: [final closure report](../reports/STAGE_04A_FINAL_CLOSURE_REPORT.md). The text below records the state before closure.

Prepared 2026-11-29 for the next session. State: [session checkpoint](STAGE_04A_SESSION_CHECKPOINT.md). Paste the prompt below into a new session.

**Update 2026-11-30:** steps 6 and 5 are done for the decisions made so far; S4-10 to S4-14 are approved; the blocklist research of step 4 is done and awaits the owner. The work tree now differs from the checkpoint hashes on purpose; see [next tasks](NEXT_TASKS.md). The prompt below is the original one.

## Resume prompt

```text
BankManager V2 — Resume Stage 04A
Project: C:\Dev\BankManager | Branch: rebuild/v2 | Expected HEAD: ad48e76

Recover context from the repository: CLAUDE.md,
docs/progress/STAGE_04A_SESSION_CHECKPOINT.md,
docs/progress/STAGE_04A_RESUME_PLAN.md, PROJECT_STATUS.md, NEXT_TASKS.md.

First verify the branch, HEAD, and working tree against the checkpoint, and
compare the file hashes in C:\Dev\tools\verify-stage04a-final\checkpoint-hashes.txt.
Report any difference before changing anything. Do not discard, reset, or stash.

Activate the project runtime in every shell call:
. C:\Dev\tools\use-bankmanager-node.ps1

Then continue in the order of the resume plan. I perform the MongoDB credential
rotation myself; start no database work until I confirm it. Never open protected
secrets. Do not download a password dataset without my approval. Use a read-only
independent reviewer agent for step 6. Do not commit without my explicit
approval, do not push, and do not implement authentication without my separate
Stage 04 start instruction. Communicate with me in Arabic.
```

## Steps in order

| # | Step | Who | Done when |
|---|---|---|---|
| 0 | Verify repository state, hashes, runtime, and that no project process runs | Agent | Matches the checkpoint |
| 1 | Rotate database credentials: [steps 1 to 6](../reports/STAGE_04A_READINESS_REPORT.md#3-database-credential-rotation-owner-executes) | **Owner** | Owner writes "Credentials rotated and verified for development and test." |
| 2 | `npm run test:db`; then `$env:PLAYWRIGHT_CHANNEL = 'msedge'; npm run test:e2e`, one at a time with the memory watched; stop the instances; record the results | Agent | Both recorded with real status; a failure is reported before any fix |
| 3 | Decide [S4-9 and the S4-6 conflict](STAGE_04_DECISION_REGISTER.md) (S4-10 to S4-14 approved) | Owner; agent explains | Each approved or changed |
| 4 | Choose the blocklist ([research](../reports/STAGE_04A_BLOCKLIST_RESEARCH.md)), then ask for the download decision | Agent, then owner | Source chosen with verified terms; download approved or deferred with the PARTIAL status recorded |
| 5 | Apply the approved changes to the register and plan | Agent | Documents consistent |
| 6 | Independent read-only code and security review of the Stage 04A changes: runtime guard, manifests and override, lockfile, new tests, decisions, rotation instructions. Verify findings, fix, re-run affected tests | Reviewer agent, then main agent | No unresolved Critical or High finding |
| 7 | Final closure: closure report, status, next tasks; check links and secrets | Agent | Open items stated honestly |
| 8 | Approve and make the local commit (never push) | **Owner approves**, agent commits | Commit recorded |
| 9 | Approve or defer Stage 04 implementation | **Owner** | Separate explicit instruction; check for newer security releases first |

If step 1 cannot be done, steps 3 to 6 may proceed; steps 2 and Stage 04 stay BLOCKED.
