# Next Tasks

**Stage 06 (customer management) is IN PROGRESS** (authorized 2026-12-03; [plan](STAGE_06_PLAN.md), [decision register](STAGE_06_DECISION_REGISTER.md)). Resume: [Stage 06 checkpoint](STAGE_06_SESSION_CHECKPOINT.md). Stage 05 is CLOSED ([final closure](../reports/STAGE_05_FINAL_CLOSURE_REPORT.md)).

## Owner

1. (Done 2026-12-03: Stage 06 plan and decisions S6-01 to S6-07 approved; work packages 0 to 7 authorized.) Later: manual acceptance of Stage 06 when the agent reports it ready.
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

1. Execute Stage 06 work packages 0 to 7 ([checkpoint](STAGE_06_SESSION_CHECKPOINT.md)); stop at the owner approval gate. Do not commit the implementation before manual acceptance; no push; do not start Stage 07.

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
