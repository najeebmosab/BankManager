# Next Tasks

Stage 04A is **closed** (2026-11-30, [final closure](../reports/STAGE_04A_FINAL_CLOSURE_REPORT.md)). **No implementation is authorized.** Stage 04 waits for the owner's approval of its [final plan](STAGE_04_PLAN.md) and a start instruction.

## Owner

1. Review the Stage 04A changes and say whether to make the local commit (never pushed without separate approval).
2. Approve the Stage 04 [plan](STAGE_04_PLAN.md) and give the start instruction.
3. Before the Stage 04 client pages: approve interim password wording, because the approved pages claim that common passwords are refused ([constraint C1](STAGE_04_PLAN.md#11-constraints-from-the-stage-04a-closure-review)).
4. Complete the legacy credential remediation and confirm it ([closure report §21](../reports/STAGE_01_CLOSURE_REPORT.md#21-owner-actions-required); required before any publication).
5. Before any deployment: decide the compromised-password source ([S4-9](STAGE_04_DECISION_REGISTER.md#s4-9--blocklist-source-and-format)).
6. Open the Design Studio and inspect the changed `TXN-03` and unknown-outcome dialogs ([change history](../design/DESIGN_APPROVAL_STATUS.md#change-history)).
7. Before Stage 08: decide [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md), the recovery access rule of D-07, D-08, D-12, Q-11, and Q-12. Before Stage 05: say which rule holds for Q-03.
8. Before the Stage 04 package named: decide [D1 to D3](STAGE_04_PLAN.md#open-owner-decisions) (D4 is item 3).
9. Optional: restrict the permissions of `C:\Dev` ([closure §7](../reports/STAGE_04A_FINAL_CLOSURE_REPORT.md#7-remaining-risks-and-open-items)).

## Stage 04, when authorized

- Work package 0: check newer Node.js 24.x releases and advisories, full regression, `bcrypt` cost benchmark; then packages 1 to 8 of the [plan](STAGE_04_PLAN.md#7-work-packages) with constraints C1 to C9.

## Maintenance

- Optional cleanup: `C:\Dev\tools\verify-stage04a` and `verify-stage04a-lock` (superseded).
- Remove the `ajv` override when [npm/cli#10086](https://github.com/npm/cli/issues/10086) is fixed ([details](../reports/STAGE_04A_DEPENDENCY_PROPOSAL.md#5-npm-ls-root-cause-and-resolution)).

## Carried to later stages

- All Stage 03B limitations with their assigned stages: [final closure §5](../reports/STAGE_03B_FINAL_CLOSURE.md#5-remaining-limitations-and-where-they-belong).
- Stage 04: audit writer allowlists fields and stringifies identifiers; OI-27 enforcement (T-SEC-27, also Stage 05); refuse non-empty non-JSON bodies (S4-6, approved); add PasswordInput and AuthLayout.
- Stage 05: protected-role and last-administrator service rules; refuse removal of protected or assigned roles.
- Stage 07: convert `bigint` money in responses; account status writes.
- Stage 08: store normalized descriptions; HTTP idempotency replay; recovery for an unknown transaction outcome.
- After the first push, if ever approved: verify the GitHub Actions jobs; they have never run.

## Deferred

- Human accessibility audit, screen readers, zoom, other browsers, and physical devices: Stage 11 at the latest.
- Route-level code splitting when real pages arrive (AC-PERF-04).
- Optional download of the Playwright Chromium build, about 349 MB (closure report §10).
