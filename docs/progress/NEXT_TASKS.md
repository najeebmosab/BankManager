# Next Tasks

Stage 02 is closed. The Stage 03 design is visually approved and closed ([closure](../reports/STAGE_03_FINAL_CLOSURE.md); against its original plan: PARTIAL). No production implementation is authorized.

**Exact next stage:** 03B — Production design system and application shell ([plan](STAGE_03B_PLAN.md)), on the owner's instruction. It needs approval of its dependency list. Stage 04 comes after it.

## Owner

1. Rotate the local database credentials ([security checkpoint §2](../reports/FINAL_SECURITY_CHECKPOINT.md#2-secrets-folder-violation-and-rotation)).
2. Complete the legacy credential remediation and confirm it ([closure report §21](../reports/STAGE_01_CLOSURE_REPORT.md#21-owner-actions-required); required before any publication).
3. Open the Design Studio and inspect the changed `TXN-03` and unknown-outcome dialogs ([change history](../design/DESIGN_APPROVAL_STATUS.md#change-history)).
4. Say whether to start Stage 03B.
5. Before Stage 08: decide [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md), the recovery access rule of D-07, D-08, D-12, Q-11, and Q-12. Before Stage 05: say which rule holds for Q-03.
6. Do not push until publication is approved.

## Carried to later stages

- Stage 04: audit writer allowlists fields and stringifies identifiers; OI-27 enforcement (T-SEC-27, also Stage 05); decide non-JSON content types.
- Stage 05: protected-role and last-administrator service rules; refuse removal of protected or assigned roles.
- Stage 07: convert `bigint` money in responses; account status writes.
- Stage 08: store normalized descriptions; HTTP idempotency replay; recovery for an unknown transaction outcome.
- After the first push, if ever approved: verify the GitHub Actions jobs; they have never run.

## Deferred

- Isolated Node.js 24.22.3 runtime ([closure report §6](../reports/STAGE_01_CLOSURE_REPORT.md#6-project-isolated-runtime-recommendation)). Node.js 24.8.0 is retained temporarily and its risks stay open. Revisit before connecting to any remote service, before Stage 04 authentication work, and before any deployment or publication.
- Optional download of the Playwright Chromium build, about 349 MB (closure report §10).
