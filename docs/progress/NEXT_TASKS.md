# Next Tasks

**2026-12-08 (current): waiting for the Node.js security release.** Resume from [the 2026-12-08 handoff](SESSION_HANDOFF_2026-12-08.md): apply the release (download approved in advance), CI green, owner gates, then Render. No merge or deployment yet.

**2026-12-07: paused by the owner.** Resume from [the 2026-12-07 handoff](SESSION_HANDOFF_2026-12-07.md): check CI, diagnose one intermittent client test, wait for the Node.js security release, then the owner gates. Atlas check passed. No merge or deployment.

**2026-12-07 (earlier): waiting for the owner to run `npm run demo:check-atlas`** ([guide section 2a](../demo/DEMO_DEPLOYMENT_GUIDE.md)). After every line passes: record the result, then guide the owner through Render Free. The gates below still apply; no merge or deployment.

**2026-12-07 (earlier): Live Demo ready except the deployment gates** ([demo status](../demo/DEMO_FINAL_STATUS.md)); CI run #15 passed all jobs. Next, in order: (1) once the December Node.js 24.x security release is published, update `NODE_VERSION` in `render.yaml`, `engines.node` and `devEngines`, `.nvmrc`, the CI matrix, and the isolated local runtime (ask the owner before downloading it); (2) CI green again, UI suite included; (3) owner: Atlas and Render accounts, accept the demo security review, approve the merge to `main`; (4) first-deployment checks (guide section 4). No merge or deployment before these.

**2026-12-06 (paused): Live Demo.** Resume from [the handoff](SESSION_HANDOFF_2026-12-06.md), section 4 (write the demo test report and final status, run e2e and ui batches, responsive check, owner prerequisites: Atlas, Render, approvals; apply the December Node release before any public deployment). No push, merge, or deployment without the owner's explicit approval.

**2026-12-06 (publication preparation): local preparation COMPLETE; publication BLOCKED on owner actions.** Owner: complete the legacy credential remediation and decide D1 to D10 in the [publication preparation report](../reports/PUBLICATION_PREPARATION_REPORT.md#14-owner-decisions-required-before-publication). No push, no remote creation, no deployment without explicit approval.

**2026-12-06: Stages 10 and 11 CLOSED WITH OWNER ACCEPTANCE EXCEPTIONS; development is complete.** No agent task remains. Owner: decide the blockers in the [delivery report §7](../reports/FINAL_DELIVERY_REPORT.md#7-publication-and-deployment-blockers) before any push or deployment, optionally perform the waived manual checks, and authorize any follow-up work explicitly.

**2026-12-06: Stage 10 CLOSED WITH OWNER ACCEPTANCE EXCEPTIONS** ([closure](../reports/STAGE_10_FINAL_CLOSURE_REPORT.md)); committed locally, not pushed. Stage 11 (final integration and review) runs under the owner's combined authorization.

**2026-12-05: Stage 08 CLOSED WITH OWNER ACCEPTANCE EXCEPTIONS** ([closure](../reports/STAGE_08_FINAL_CLOSURE_REPORT.md)); committed locally, not pushed. **Stage 09 (Dashboard and reports) CLOSED WITH OWNER ACCEPTANCE EXCEPTIONS** ([closure](../reports/STAGE_09_FINAL_CLOSURE_REPORT.md); 14 manual checks waived; D9-01 approved); committed locally, not pushed. **Stages 10 and 11 not started.** Starting point: [handoff 2026-12-06](SESSION_HANDOFF_2026-12-06_STAGES_10_11.md).

**2026-12-04, night: Stage 08 ENGINEERING COMPLETE — READY FOR OWNER MANUAL ACCEPTANCE** ([report](../reports/STAGE_08_REPORT.md), [checklist](../reports/STAGE_08_MANUAL_ACCEPTANCE_CHECKLIST.md), [handoff](SESSION_HANDOFF_2026-12-04.md)). Not closed; nothing pushed; Stage 09 not started.

**2026-12-03, closure: Stages 06 and 07 are CLOSED** ([Stage 06 closure](../reports/STAGE_06_FINAL_CLOSURE_REPORT.md), [Stage 07 closure](../reports/STAGE_07_FINAL_CLOSURE_REPORT.md)); committed locally, not pushed. **Stage 08 is not started.** Starting point: [session handoff, Stage 08 section](SESSION_HANDOFF_2026-12-03.md).

**2026-12-04, later: Stage 08 AUTHORIZED and IN PROGRESS** (FD-01 to FD-07 approved). Backend implemented and through gate G1; frontend, demo data, end-to-end, and the final regression remain (see Agent).

**2026-12-04: Stage 08 plan PROPOSED** ([plan](STAGE_08_PLAN.md), [decisions FD-01 to FD-07](STAGE_08_DECISION_REGISTER.md)). Not implemented; waits for the owner.

## Owner

- **Now:** authorize Stage 10 (and Stage 11) and decide the items listed in the [handoff §6](SESSION_HANDOFF_2026-12-06_STAGES_10_11.md#6-outstanding-decisions-and-risks). Stage 09 manual checks: waived at closure (2026-12-05).

0. **Done 2026-12-05 (partial, T15 to T25 waived):** the Stage 08 manual acceptance ([checklist](../reports/STAGE_08_MANUAL_ACCEPTANCE_CHECKLIST.md)): back up and provision the development database (§1, additive), run checks 1 to 25, give the visual decision (check 25), and approve or reject closure. FD-01 to FD-07 were approved earlier on 2026-12-04.
1. **Before Stage 08 (superseded by item 0, kept for traceability):** decide [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md) (option B, another option, or written acceptance of the gap), the recovery access rule of D-07, D-08, D-12, Q-11, Q-12, and confirm the 0.2.0 financial safety design change on `TXN-03` and `TXN-D1` to `TXN-D3` ([approval status](../design/DESIGN_APPROVAL_STATUS.md)). Then approve the Stage 08 plan the agent will propose.
2. Optional: keep, restore, or adjust the test roles and employees created during the combined acceptance (T11, T14 to T17, T28, T29); the agent never deletes them.
3. Optional: a single uninterrupted `test:e2e` run needs about 1.5 GB free throughout; the suite passes in sequential parts (63 of 63).
4. Confirm the OI-09 reading: a new recovery link is allowed within 5 minutes once the earlier one was used or removed ([closure report §5](../reports/STAGE_04_FINAL_CLOSURE_REPORT.md#5-for-the-owner)).
5. Optional: inspect the "Someone is signed in on this browser" screen (R3-13).
6. Complete the legacy credential remediation and confirm it ([closure report §21](../reports/STAGE_01_CLOSURE_REPORT.md#21-owner-actions-required); required before any publication).
7. Before any deployment: decide the compromised-password source ([S4-9](STAGE_04_DECISION_REGISTER.md#s4-9--blocklist-source-and-format)); apply the Node.js 24.x security release once published (pre-announced for 2026-12-09).
8. Before Stage 10: R4-2 (audit action for a session replaced at sign-in), or accept.
9. Optional: restrict the permissions of `<dev-root>` ([closure §7](../reports/STAGE_04A_FINAL_CLOSURE_REPORT.md#7-remaining-risks-and-open-items)).

## Agent

1. Next: Stage 10, then Stage 11, only on the owner's authorization, from the [handoff 2026-12-06](SESSION_HANDOFF_2026-12-06_STAGES_10_11.md). Stage 09 closed 2026-12-05. Stage 08 closure done 2026-12-05. Earlier: Stage 08: **after owner acceptance only**, write the owner acceptance and final closure reports and the local closure commit; do not push; do not start Stage 09. (Done 2026-12-04: 08.5 to 08.8 and G3.) Former order: 08.5 ledger-based demo-data command (tested on `bankmanager_test` only; not run on development without approval); 08.1 design delta and independent design review; 08.6 client `features/transactions/` (TXN-01 to 03, TXN-D1 to D3, unresolved warning, CUS-04, account actions, ACC-03 links); 08.7 component, end-to-end, visual tests and gate G2; 08.8 full regression G3, reports, manual checklist, then stop at the owner gate.
2. Done 2026-12-04: 08.0 (decisions and specifications), 08.2 to 08.4 (backend, G1). Earlier: Stage 08 plan written (PROPOSED). Next: on approval, sub-stage 08.0 (record decisions, amend specifications, baseline gates). Previously: write the **Stage 08 plan** (`STAGE_08_PLAN.md`, PROPOSED) from the [handoff](SESSION_HANDOFF_2026-12-03.md) and wait for its approval and the decisions above. Do not implement Stage 08 before then. No push.

## Maintenance

- Optional cleanup: `<dev-root>\tools\verify-stage04a` and `verify-stage04a-lock` (superseded).
- Remove the `ajv` override when [npm/cli#10086](https://github.com/npm/cli/issues/10086) is fixed ([details](../reports/STAGE_04A_DEPENDENCY_PROPOSAL.md#5-npm-ls-root-cause-and-resolution)).

## Carried to later stages

- All Stage 03B limitations with their assigned stages: [final closure §5](../reports/STAGE_03B_FINAL_CLOSURE.md#5-remaining-limitations-and-where-they-belong).
- Stage 04 notes for later stages: [stage report §5](../reports/STAGE_04_REPORT.md#5-notes-for-later-stages).
- Stage 05 (done 2026-12-03): protected-role and last-administrator rules, protected and assigned role removal refused, OI-27 (T-SEC-27), one owning deactivation service (R2-6), in-flight requests (R3-9, I-04). Recorded limits: [final closure §1](../reports/STAGE_05_FINAL_CLOSURE_REPORT.md#1-result).
- Stage 06 (closed 2026-12-03): customer management (FR-CUS-01..04, API-09..13). Open: P6-01 search optimization DEFERRED; R-B3 accepted.
- Stage 07 (closed 2026-12-03): bank accounts (API-14, 16..22). Open: R7-B9 account identifier exhaustion not tested end to end; populated-history filters with Stage 08.
- Stage 08 (from Stage 07): money actions on account pages (D7-10), TXN-02 links from ACC-03 (D7-09), the ACC-D4 balance view with API-10 data.
- Stage 08: store normalized descriptions; HTTP idempotency replay; recovery for an unknown transaction outcome.
- Stage 10: profile and password pages; the bank name; AUTH-01 `password-changed`.
- After the first push, if ever approved: verify the GitHub Actions jobs; they have never run.

## Deferred

- Human accessibility audit, screen readers, zoom, other browsers, and physical devices: Stage 11 at the latest.
- Route-level code splitting when real pages arrive (AC-PERF-04).
- Optional download of the Playwright Chromium build, about 349 MB (closure report §10).
