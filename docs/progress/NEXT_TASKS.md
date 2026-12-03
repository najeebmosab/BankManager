# Next Tasks

**Stage 05 is CLOSED** (2026-12-03, PASS with recorded exceptions; [owner acceptance](../reports/STAGE_05_OWNER_ACCEPTANCE_REPORT.md), [final closure](../reports/STAGE_05_FINAL_CLOSURE_REPORT.md)). Stage 06 (customer management) is **not started**: planning only, waiting for the owner's approval of its plan. Resume: [session handoff](SESSION_HANDOFF_2026-12-03.md).

## Owner

1. **Owner:** review and approve the Stage 06 plan (`docs/progress/STAGE_06_PLAN.md`, written after the Stage 05 closure commit) and decide its open questions. Stage 06 implementation starts only on explicit approval.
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

1. (Done 2026-12-03: Stage 05 closed and committed locally, not pushed.) Wait for the owner's approval of the Stage 06 plan. Do not implement Stage 06 before it. No push: publication is postponed until the project is complete.

## Maintenance

- Optional cleanup: `C:\Dev\tools\verify-stage04a` and `verify-stage04a-lock` (superseded).
- Remove the `ajv` override when [npm/cli#10086](https://github.com/npm/cli/issues/10086) is fixed ([details](../reports/STAGE_04A_DEPENDENCY_PROPOSAL.md#5-npm-ls-root-cause-and-resolution)).

## Carried to later stages

- All Stage 03B limitations with their assigned stages: [final closure §5](../reports/STAGE_03B_FINAL_CLOSURE.md#5-remaining-limitations-and-where-they-belong).
- Stage 04 notes for later stages: [stage report §5](../reports/STAGE_04_REPORT.md#5-notes-for-later-stages).
- Stage 05 (done 2026-12-03): protected-role and last-administrator rules, protected and assigned role removal refused, OI-27 (T-SEC-27), one owning deactivation service (R2-6), in-flight requests (R3-9, I-04). Recorded limits: [final closure §1](../reports/STAGE_05_FINAL_CLOSURE_REPORT.md#1-result).
- Stage 06: customer management (FR-CUS-01..04, API-09..13); plan awaiting approval.
- Stage 07: convert `bigint` money in responses; account status writes.
- Stage 08: store normalized descriptions; HTTP idempotency replay; recovery for an unknown transaction outcome.
- Stage 10: profile and password pages; the bank name; AUTH-01 `password-changed`.
- After the first push, if ever approved: verify the GitHub Actions jobs; they have never run.

## Deferred

- Human accessibility audit, screen readers, zoom, other browsers, and physical devices: Stage 11 at the latest.
- Route-level code splitting when real pages arrive (AC-PERF-04).
- Optional download of the Playwright Chromium build, about 349 MB (closure report §10).
