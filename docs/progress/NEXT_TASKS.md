# Next Tasks

**Resumed 2026-12-03 for final verification; the owner's decisions P6-01 to P6-04 and V-01 to V-07 are applied.** **Stage 06 (customer management): implementation complete, awaiting the owner's manual acceptance** ([Stage 06 report](../reports/STAGE_06_REPORT.md), [decision register](STAGE_06_DECISION_REGISTER.md), [checkpoint](STAGE_06_SESSION_CHECKPOINT.md)). Stage 05 is CLOSED ([final closure](../reports/STAGE_05_FINAL_CLOSURE_REPORT.md)).

## Owner

1. **Free memory for the end-to-end run (OWNER_ACTION_REQUIRED):** close heavy programs (for example the browser) so that about 1.5 GB stays free, then ask for one clean full `test:e2e` run. The last attempt was stopped by the system for low memory after 3 tests.
2. **Stage 06 manual acceptance:** the 17 checks of [report §5](../reports/STAGE_06_REPORT.md#5-manual-acceptance-instructions-owner), including the new concurrency (14 to 16) and response-privacy (17) checks. Then approve closure and the local implementation commit, or ask for changes.
2. Stop the `npm run dev` window left from the manual acceptance (Ctrl+C); the agent could not stop it (access denied). The development database is already stopped.
3. (Done 2026-12-03: Stage 05 manual acceptance 16 of 16 PASS; V9, V10, V11 accepted as implemented; closure and local commit authorized.)
3. Confirm the OI-09 reading: a new recovery link is allowed within 5 minutes once the earlier one was used or removed ([closure report §5](../reports/STAGE_04_FINAL_CLOSURE_REPORT.md#5-for-the-owner)).
4. Optional: inspect the "Someone is signed in on this browser" screen (R3-13), which was not among the acceptance checks.
5. Complete the legacy credential remediation and confirm it ([closure report §21](../reports/STAGE_01_CLOSURE_REPORT.md#21-owner-actions-required); required before any publication).
6. Before any deployment: decide the compromised-password source ([S4-9](STAGE_04_DECISION_REGISTER.md#s4-9--blocklist-source-and-format)).
7. Open the Design Studio and inspect the changed `TXN-03` and unknown-outcome dialogs ([change history](../design/DESIGN_APPROVAL_STATUS.md#change-history)).
8. Before Stage 08: [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md), the recovery access rule of D-07, D-08, D-12, Q-11, Q-12. Before Stage 10: R4-2 (audit action for a session replaced at sign-in), or accept.
9. Optional: restrict the permissions of `C:\Dev` ([closure §7](../reports/STAGE_04A_FINAL_CLOSURE_REPORT.md#7-remaining-risks-and-open-items)).

## Agent

1. Wait at the Stage 06 owner approval gate: run the clean full `test:e2e` when the owner has freed memory; close and commit locally only on explicit approval; no push; do not start Stage 07.

## Maintenance

- Optional cleanup: `C:\Dev\tools\verify-stage04a` and `verify-stage04a-lock` (superseded).
- Remove the `ajv` override when [npm/cli#10086](https://github.com/npm/cli/issues/10086) is fixed ([details](../reports/STAGE_04A_DEPENDENCY_PROPOSAL.md#5-npm-ls-root-cause-and-resolution)).

## Carried to later stages

- All Stage 03B limitations with their assigned stages: [final closure §5](../reports/STAGE_03B_FINAL_CLOSURE.md#5-remaining-limitations-and-where-they-belong).
- Stage 04 notes for later stages: [stage report §5](../reports/STAGE_04_REPORT.md#5-notes-for-later-stages).
- Stage 05 (done 2026-12-03): protected-role and last-administrator rules, protected and assigned role removal refused, OI-27 (T-SEC-27), one owning deactivation service (R2-6), in-flight requests (R3-9, I-04). Recorded limits: [final closure §1](../reports/STAGE_05_FINAL_CLOSURE_REPORT.md#1-result).
- Stage 06: customer management (FR-CUS-01..04, API-09..13); in progress.
- Stage 07 (from S6-01): the Accounts section of the customer profile and the open-account list of the blocked deactivation dialog; T-CON-01; OI-07 gates on the account DTO.
- Stage 07: convert `bigint` money in responses; account status writes.
- Stage 08: store normalized descriptions; HTTP idempotency replay; recovery for an unknown transaction outcome.
- Stage 10: profile and password pages; the bank name; AUTH-01 `password-changed`.
- After the first push, if ever approved: verify the GitHub Actions jobs; they have never run.

## Deferred

- Human accessibility audit, screen readers, zoom, other browsers, and physical devices: Stage 11 at the latest.
- Route-level code splitting when real pages arrive (AC-PERF-04).
- Optional download of the Playwright Chromium build, about 349 MB (closure report §10).
