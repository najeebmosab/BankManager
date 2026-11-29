# Next Tasks

Stage 03B is **closed** (2026-11-29, owner's visual approval; [final closure](../reports/STAGE_03B_FINAL_CLOSURE.md)). **No implementation is authorized.** Stage 04 is planned and waits for approval and its own start instruction ([plan](STAGE_04_PLAN.md)).

## Owner

1. Review the [Stage 04 plan](STAGE_04_PLAN.md), make its [decisions](STAGE_04_PLAN.md#3-decisions-needed-before-implementation), and approve the [isolated Node.js download](STAGE_04_PLAN.md#21-isolated-security-patched-nodejs-owner-approval-to-download).
2. Rotate the local database credentials yourself ([security checkpoint §2](../reports/FINAL_SECURITY_CHECKPOINT.md#2-secrets-folder-violation-and-rotation)).
3. Complete the legacy credential remediation and confirm it ([closure report §21](../reports/STAGE_01_CLOSURE_REPORT.md#21-owner-actions-required); required before any publication).
4. Open the Design Studio and inspect the changed `TXN-03` and unknown-outcome dialogs ([change history](../design/DESIGN_APPROVAL_STATUS.md#change-history)).
5. Before Stage 08: decide [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md), the recovery access rule of D-07, D-08, D-12, Q-11, and Q-12. Before Stage 05: say which rule holds for Q-03.
6. Do not push until publication is approved.

## Carried to later stages

- All Stage 03B limitations with their assigned stages: [final closure §5](../reports/STAGE_03B_FINAL_CLOSURE.md#5-remaining-limitations-and-where-they-belong).
- Stage 04: audit writer allowlists fields and stringifies identifiers; OI-27 enforcement (T-SEC-27, also Stage 05); decide non-JSON content types; add PasswordInput and AuthLayout.
- Stage 05: protected-role and last-administrator service rules; refuse removal of protected or assigned roles.
- Stage 07: convert `bigint` money in responses; account status writes.
- Stage 08: store normalized descriptions; HTTP idempotency replay; recovery for an unknown transaction outcome.
- After the first push, if ever approved: verify the GitHub Actions jobs; they have never run.

## Deferred

- Human accessibility audit, screen readers, zoom, other browsers, and physical devices: Stage 11 at the latest.
- Route-level code splitting when real pages arrive (AC-PERF-04).
- Optional download of the Playwright Chromium build, about 349 MB (closure report §10).
