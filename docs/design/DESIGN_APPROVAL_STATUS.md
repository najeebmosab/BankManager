# Design approval status

| Item | Status |
|---|---|
| Visual design | **APPROVED** by the owner on 2026-11-28, as inspected in package 0.1.0. The 0.2.0 safety change is **not yet approved** (below) |
| Inspected by the owner | Package 0.1.0, opened as [`prototype/index.html`](prototype/index.html) |
| Changed after that inspection | Financial safety behaviour and wording on `TXN-03` and `TXN-D1` to `TXN-D3` ([change history](#change-history)): **not yet seen by the owner** |
| Stage 08 financial design (2026-12-04) | FD-05: the owner **delegated** the refinement of the financial screens (0.2.0 plus the ADR-014 B+ delta) to the team, keeping Midnight Indigo and the shell, with an independent visual and UX review before the production screens and the owner's **final visual acceptance on the running application**. Delta: [STAGE_08_FINANCIAL_DESIGN_DELTA.md](STAGE_08_FINANCIAL_DESIGN_DELTA.md) (reviewed; G2 findings resolved). Comparison: [STAGE_08_VISUAL_COMPARISON.md](../reports/STAGE_08_VISUAL_COMPARISON.md). The owner did **not** inspect or approve the 0.2.0 prototype; the final visual acceptance is **pending** (manual checklist, check 25). D-07 (access: authentication only for cancel, FD-03), D-08 (wording, through FD-05), and D-12 (replaced by FD-02: one pending operation per employee blocks every new one) are decided in the [Stage 08 register](../progress/STAGE_08_DECISION_REGISTER.md) |
| Verification | [QA matrix](quality/DESIGN_QA_MATRIX.md), [accessibility](quality/ACCESSIBILITY_REVIEW.md), [final closure](../reports/STAGE_03_FINAL_CLOSURE.md) |
| Production implementation | Design system, application shell, shared components, and reusable DataTable of Stage 03B: **visually APPROVED** by the owner on 2026-11-29 ([below](#owner-approval-of-the-stage-03b-implementation-2026-11-29)); no business page. Stage 03 against its original plan stays **PARTIAL** as recorded at its closure; its production part was delivered as Stage 03B |
| Previously approved inputs | Identity and palette, Inter, Lucide, modal first, light theme only (ADR-012, spec 04) |

## What the approval covers

The owner's words of 2026-11-28: satisfied with the current visual design, approves its visual direction, and asks to preserve its **colors, typography, layout, navigation, components, responsive behavior, and visual identity**.

It does **not** approve unresolved security, financial, or architectural decisions, API changes, proposed features, or any production claim. The manifest records each screen as `VISUAL_APPROVED` or `VISUAL_APPROVED_THEN_CHANGED`.

Binding for implementation: no independent redesign; a material change needs owner approval ([change control](DESIGN_MASTER_REFERENCE.md#change-control)).

## Decisions D-01 to D-13

| # | Subject | Classification | Outcome or what is needed |
|---|---|---|---|
| D-01 | Visual direction and screens | Approved visual decision | Approved |
| D-02 | Accessible color variants and tones ([colors](foundations/colors.md)) | Approved visual decision | Approved; closes OI-17 |
| D-03 | Type additions, line heights, breakpoints, large-screen scaling, content maxima | Approved visual decision | Approved; closes the line-height and breakpoint parts of OI-25 |
| D-04 | `₪1,250.00`, `27 Nov 2026, 14:05`, signed amounts in account history | Approved visual decision | Approved presentation; money stays integer agorot |
| D-05 | A valid date range applies immediately | Approved visual decision | As prototyped |
| D-06 | One table density, 52px rows | Approved visual decision | Approved |
| D-07 | Persistent warning on every page; recovery page needs authentication only | Warning placement: approved visual decision. Access rule: **requires explicit owner approval** (Stage 08, with Q-11 and ADR-014) | Placement approved. The prototype shows the recovery page to any signed-in role, with each action permission gated; this authorization rule is not approved by the visual approval |
| D-08 | Financial and unknown-outcome wording | **Requires explicit owner approval** (Stage 08) | Wording changed after the inspection; please read `TXN-03` and the unknown state of `TXN-D2` |
| D-09 | Employee details as a dialog without a route | Approved visual decision | Matches 05 §3 |
| D-10 | Addresses of tabs and subviews (`?section=`, `?role=`, `?view=matrix`) | Deferred to the implementing stages (06 onwards) | Proposal kept |
| D-11 | M monogram | Approved visual decision | Part of the approved identity; not a trademark claim |
| D-12 | While an operation is unresolved, block only a replacement (same operation, accounts, amount); allow others after an acknowledgement | **Requires explicit owner approval** (Stage 08) | A changed amount is not blocked. Stricter alternative: block every new financial operation |
| D-13 | Ending an unresolved operation by hand | Resolved engineering decision, by the owner's closure instruction | No abandonment and no history-based resolution. BR-IDM-07, BR-IDM-08, 05 §7, and T-FIN-27 amended on 2026-11-28 |

## Questions Q-01 to Q-12

| # | Question | Classification | Responsible stage |
|---|---|---|---|
| Q-01 | The account response lacks customer status; the server decides (`CUSTOMER_NOT_ACTIVE`). Only account details, history tab, and close dialog read it (API-10, `customers.view`) | Deferred; any API change needs approval | 07–08 |
| Q-02 | No date filter on the account list; customer filtering arrives through links | Deferred | 07 |
| Q-03 | BR-EMP-04 and API-31 differ on an administrator editing their own name and phone; the design follows the API | **Resolved** (2026-12-03): own name and phone allowed through API-31; self role and status refused ([register](../progress/STAGE_05_DECISION_REGISTER.md)) | 05 |
| Q-04 | `LAST_ADMINISTRATOR` appears reachable only through concurrent changes | **Resolved** (2026-12-03): kept and enforced; the UI shows the error if it occurs | 05 |
| Q-05 | May a role have no permissions | **Resolved** (2026-12-03): no, at least one permission is required | 05 |
| Q-06 | Shapes of the daily arrays of the reports (API-43, API-44) are assumed | Deferred | 09 |
| Q-07 | The audit employee filter needs `employees.view`; otherwise filter from an event; first 100 employees listed | Deferred | 10 |
| Q-08 | No audit-entry-by-ID endpoint; the dialog uses list data | Deferred | 10 |
| Q-09 | The shape of audit `changes` is assumed | **Resolved** (Stage 04A, 2026-11-30): per field `{from?, to}`; personal fields `"[REDACTED]"`; `null` when nothing changed ([register](../progress/STAGE_04_DECISION_REGISTER.md#q-09--shape-of-audit-changes)) | 04, 10 |
| Q-10 | Copy relies on OI-02, OI-09, OI-13, OI-23 | **Resolved** (Stage 04A, 2026-11-30): those items are approved. Open: while S4-9 is deferred the pages must not claim that common or breached passwords are refused; interim wording **APPROVED** on 2026-11-30 ([D4](../progress/STAGE_04_DECISION_REGISTER.md#owner-decisions-d1-to-d4)): the production pages describe only the length and context rules. The prototype and generated page specifications are unchanged | 04 |
| Q-11 | A holder of a financial permission without views, or who lost the permission, may be unable to resolve an entry | **Requires explicit owner approval**, with [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md) | 08 |
| Q-12 | A same-key retry performs the operation if the first attempt was not recorded. Should a cash retry need a confirmation? | **Requires explicit owner approval** | 08 |

## Financial recovery: what remains open

[ADR-014](../decisions/ADR-014-server-side-financial-recovery.md) is **PROPOSED**. With the approved API, an unresolved key is lost when the tab closes, and an operation that retries keep refusing never ends. The design claims no production guarantee ([prototype and production](interaction-specifications/financial-flows.md#prototype-behaviour-and-production-guarantees)).

## Owner decisions of 2026-11-29 (Stage 03B closure)

**APPROVED** as instructions for the production client, before the result was inspected (the approval of the result is recorded below). They change nothing in the prototype.

| Subject | Decision |
|---|---|
| Secondary 12px and 11px text | 20px line; documented compact exceptions at 16px ([typography](foundations/typography.md)) |
| Select | Native control where appropriate; no global replacement of Radix |
| Record list sorting | Reusable "Sort by" and "Direction" controls on the shared table state, server controlled |
| Wording | Professional banking terms; prefer "Transaction status unconfirmed"; never imply failure, cancellation, or safe replacement. This is badge wording only: D-08 (financial and unknown-outcome wording of the financial screens) stays open |
| Client error reporting | Safe, allowlisted reports only |
| Bundle size | Optimize without raising the warning limit |

## Owner approval of the Stage 03B implementation, 2026-11-29

The owner's record: inspected the running React application and the component showcase, and approved the **visual design, application shell, shared components, and reusable DataTable**. The owner also instructed to keep Motion and the existing approved dependencies.

| Covered | Not covered |
|---|---|
| The appearance and behaviour seen in the running application and showcase | The 0.2.0 financial safety change on `TXN-03` and `TXN-D1` to `TXN-D3`; ADR-014; the access rule of D-07; D-08; D-12; Q-11; Q-12 |
| The Stage 03B shell, shared components, and DataTable as the base for later stages | Any security or financial guarantee; anything recorded as NOT_TESTED (screen readers, human accessibility audit, other browsers, physical devices, zoom, performance) |
| | Business pages, which do not exist yet |

The approval did not decide the [recorded deviations](../reports/STAGE_03B_VISUAL_COMPARISON.md#5-deviations-recorded-at-approval) one by one. They remain recorded as part of the approved result; reopening one is a change request. V16 was computed from the styles and is visible only with a coarse pointer.

## Proposed features, not part of the approved scope

The visual approval does not add these to the scope.

| Item | Where it appears | Note |
|---|---|---|
| Account distribution on the dashboard | `DSH-01`, state `proposed-distribution` only | The dashboard API does not return it; it exists in the account report |
| Activation-specific wording | `AUTH-04` | Needs a purpose hint in the link; otherwise use the reset wording of `AUTH-03` |
| Custom example roles | Mock data "Branch Support", "Unassigned Trial" | Demonstrate dynamic roles; not seed data |

## Stage 04 production additions (not in the approved design)

Built from approved components and tokens. Decided by the agent under the owner's delegation of 2026-12-01. On 2026-12-02 the owner approved the tested authentication flows and their visual presentation ([owner acceptance](../reports/STAGE_04_OWNER_ACCEPTANCE_REPORT.md)), which covers the additions shown in those flows. The "Someone is signed in on this browser" screen was not among the owner's checks and **remains uninspected by the owner**. Comparison and reasons: [Stage 04 visual comparison](../reports/STAGE_04_VISUAL_COMPARISON.md).

| Addition | Where |
|---|---|
| New screen "Someone is signed in on this browser", with "Sign out and continue", "Go to the application", and a failure alert | After leaving the reset or activation page where an employee is signed in (finding R3-13) |
| "Signing out…" banner | Application shell while sign-out runs |
| Footer on bare pages; busy retry label "Trying again…"; new field and failure messages | Authentication and restore screens |
| Screen-reader only: the notice is read with the sign-in heading; a failed restore retry is announced | AUTH-01, AUTH-05, SYS-503 |

## Stage 06 accepted deviations (owner decisions of 2026-12-03)

| ID | Deviation | Where | Decision |
|---|---|---|---|
| S6-01 | The customer profile shows the Personal information section only; Accounts (Stage 07), Transactions (Stage 08), and Activity (Stage 10) arrive with their APIs. Until Stage 07 the blocked deactivation dialog shows the blocked message without the open-account list | CUS-02 to CUS-05, CUS-D5 `blocked-open-accounts` | Accepted as temporary ([register](../progress/STAGE_06_DECISION_REGISTER.md)) |
| S6-05 | The breadcrumb reads "Customers / Customer profile" instead of "Customers / <customer name>"; the application shell is not changed for this | CUS-02 | Accepted |

## Plan deviation

Stage 03 of the [development plan](../specifications/12_DEVELOPMENT_PLAN.md) included the production shell and base components. The Stage 03 request was design only. The owner's instruction of 2026-11-28 places that work in **Stage 03B**, delivered and closed on 2026-11-29 ([plan](../progress/STAGE_03B_PLAN.md), [final closure](../reports/STAGE_03B_FINAL_CLOSURE.md)).

## Change history

| Version | Date | Change | Approval |
|---|---|---|---|
| 0.1.0 | 2026-11-27 | First complete design package | — |
| 0.1.0 | 2026-11-28 | Review findings fixed; abandonment removed; unresolved entries, receipts, and recovery corrected | Visual design inspected and approved |
| 0.2.0 | 2026-11-28 | "Found it" and its confirmation removed (`TXN-03` state `confirm-found`); history shown as information only, with a notice on `history-viewed`; related wording on the unknown, held-elsewhere, and recovery states; studio and gallery status lines | Mandated by the owner's safety instruction; **visual inspection of the change pending** |
