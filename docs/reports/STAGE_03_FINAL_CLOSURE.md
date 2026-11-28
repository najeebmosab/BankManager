# Stage 03 — Final closure

Date: 2026-11-28. Branch `rebuild/v2`. Scope: record the owner's visual approval, resolve the financial safety inconsistency (D-13), verify the design package, and plan Stage 03B. No production frontend, server, API, or database change.

## 1. Status

| Item | Status |
|---|---|
| Visual design | **PASS**: approved by the owner on 2026-11-28, as inspected in package 0.1.0 ([record](../design/DESIGN_APPROVAL_STATUS.md)) |
| Safety change made after the owner's inspection (`TXN-03`, `TXN-D1` to `TXN-D3`) | **OWNER_ACTION_REQUIRED**: not yet seen by the owner |
| Design record and automated verification | PASS, with the limits in §6 |
| Stage 03 against its [original plan](../specifications/12_DEVELOPMENT_PLAN.md#stage-03--design-system-and-application-shell) | **PARTIAL**: no production shell, component, or component test; carried to [Stage 03B](../progress/STAGE_03B_PLAN.md) |
| Financial safety in documents and prototype | PASS (static review and simulated checks) |
| Financial safety guarantee in production | **NOT_TESTED**, and not achievable across a closed tab without a decision on [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md) |
| Production implementation | NOT_APPLICABLE in this closure |

## 2. Package, reconciled with the files

| Item | Count | Change from 0.1.0 |
|---|---:|---|
| Product screens (39 pages and subviews, 24 dialogs, 2 state views) | 65 | none |
| Reference screens | 6 | none |
| Product states | 431 (218 in dialogs) | −1: `TXN-03` `confirm-found` removed |
| Components in page specifications | 58 | none |
| Wireframes | 130 | regenerated |
| Screenshots, of which 84 touch captures | 597 | −2 (the removed state) |
| Responsive captures | 280 | regenerated |
| Images in total | 877 | −2 from 879 |
| Manifest | 61 `VISUAL_APPROVED`, 4 `VISUAL_APPROVED_THEN_CHANGED`; QA 65 `PASS`; no missing reference | approval recorded |

Tokens, page and interaction specifications, responsive rules, component catalog, implementation matrices, Design Studio, and [master reference](../design/DESIGN_MASTER_REFERENCE.md) are present and linked.

## 3. Financial safety (D-13)

The approved text allowed ending an unresolved operation by hand: 05 §7 had an abandonment path and resolution "found in history", and T-FIN-27 named abandonment. The owner's instruction forbids this.

| Change | Where |
|---|---|
| Only a transaction the server returns for the same key resolves an operation; history informs only | 05 §7, BR-IDM-07 |
| New rule: time, absence from history, a similar record, reload, closed tab, sign-out, or interrupted session never authorize a new key or replacement | BR-IDM-08 |
| The entry is durably stored before sending, or nothing is sent | 05 §7, BR-IDM-07 |
| Closed tab declared a known gap, no longer an accepted discard | 05 §7 |
| Tests and acceptance updated | T-FIN-27, AC-UI-04, AC-FUN-07 |
| Server-side recovery proposal, **not approved** | [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md) |
| Prototype: "Found it" and its confirmation removed; history shows that it settles nothing | `TXN-03`, `TXN-D1` to `TXN-D3` |

OI-24 is unchanged and consistent: the two-minute wait only escalates guidance.

**Prototype against production:** the [table](../design/interaction-specifications/financial-flows.md#prototype-behaviour-and-production-guarantees) lists what the prototype does not model (real execution, other devices, employee binding, storage failure, server proof). Nothing in it is evidence of a production guarantee.

**Stage 08 requirements:** decide ADR-014 (or accept the gap in writing); durable entry or no request; entry bound to one employee; server-side idempotent execution and replay; T-FIN-27 as amended; D-08, D-12, the recovery access rule of D-07, Q-11, and Q-12.

## 4. Decisions

Full classification: [approval status](../design/DESIGN_APPROVAL_STATUS.md).

| Class | Items |
|---|---|
| Approved visual decision | D-01 to D-06, D-09, D-11, the warning placement of D-07 |
| Resolved engineering decision | D-13 |
| Deferred to a stage | D-10; Q-01 to Q-10 (Q-03 also needs the owner to say which rule holds) |
| Requires explicit owner approval | D-07 access rule, D-08, D-12, Q-11, Q-12, ADR-014 |

Recorded in the register: OI-17 approved; the breakpoint and line-height parts of OI-25 approved. The rest of OI-25, including the language direction, stays proposed.

## 5. Reviews and fixes

Independent static reviews on 2026-11-28 by separate agents; neither ran the prototype.

| Review | Findings | Disposition |
|---|---|---|
| Financial logic | 4 High and 2 Medium or Low gaps in the first ADR-014 text (incomplete payload, bypass of registration, unknown registration, pending entry after a rejection, second device, key exposure) | Proposal rewritten; it stays PROPOSED and was not re-reviewed |
| | No fail-closed rule for storage | Added to 05 §7 and BR-IDM-07 |
| | Prototype: shared receipt number per operation kind; rejection address could say "No money moved" over a sent request; resolved address could show the example as completed | Fixed; interaction checks added |
| | Prototype does not bind entries to an employee and ignores storage failure | Recorded as prototype limits; production rule stands |
| | Wording on closing the tab | Fixed |
| | Optional: re-check replacement in the confirm handler | Not done; prototype only. Required of production by BR-IDM-08 |
| Frontend and design | D-07 access rule and language direction recorded as approved | Corrected to undecided |
| | Stale statuses in specification 04 and hand-written design files; dropped attribution rules | Fixed |
| | Wrong stage numbers in the page matrix; old inspection records would survive a change; Stage 03B scope and dependency list inconsistencies | Fixed |

No finding was rated Critical. The fixes were verified by the checks below, not by a second review.

## 6. Verification

Prototype source `d5cc80d60061a589`, Windows 11, installed Microsoft Edge, headless. Details: [QA matrix](../design/quality/DESIGN_QA_MATRIX.md), [accessibility](../design/quality/ACCESSIBILITY_REVIEW.md).

| Check | Result |
|---|---|
| Token contrast pairs | PASS: 35, 0 failing |
| Smoke | PASS: 71 screens, 1,584 renders, 0 problems |
| Interaction | PASS: 398 checks, 0 failed, 0 script errors |
| Responsive layout | PASS: 5,052 renders; only 112 intended table scrolls |
| axe 4.14.1 | PASS: 874 scans, 0 violations. Undetermined, not reviewed one by one: 245 color-contrast nodes, 1 skip-link node |
| Touch emulation | PASS: 862 renders; only 12 intended table scrolls |
| Captures | PASS: 877 images; 875 equal by pixel comparison with the run before token formatting, 2 differences on `DS-01`, which prints color codes |
| Links | Recorded in the [checkpoint report](GIT_CHECKPOINT_REPORT.md) after all reports exist |
| Visual inspection of changed screens | PASS: by the main agent on reduced contact sheets; not at full size and not by a person |

Corrected during verification: one check expected the old tab-closing sentence; a new check first compared two separate sessions; results had been bound to the source before formatting, so all checks were repeated on the formatted source.

| Not tested | Status |
|---|---|
| WCAG 2.2 AA conformance, screen readers, manual keyboard use, zoom, forced colors | NOT_TESTED |
| Real devices and browsers other than Edge | NOT_TESTED |
| Owner inspection of the safety change | NOT_TESTED |
| Production components, T-UI-01 to 12, T-FIN-27 | NOT_TESTED |

## 7. Remaining risks

| Risk | Note |
|---|---|
| Unresolved operation lost with the tab; refused retries never end | ADR-014 undecided; blocks acceptance of Stage 08 for BR-IDM-07 and 08 |
| A changed amount is not blocked as a replacement | D-12 |
| A same-key cash retry may perform the operation without a further confirmation | Q-12 |
| ADR-014 rewrite not independently re-reviewed | Review before approval or at Stage 08 design |
| Generated captures add about 52 MB per regeneration to history | Storage strategy in the [checkpoint report](GIT_CHECKPOINT_REPORT.md) |
| The accessibility tool is kept outside the repository | `AXE_PATH` must point to a local copy |

## 8. Changed files

| Area | Files |
|---|---|
| Specifications | 03, 04, 05, 09, 10, 12, 13 |
| Decisions | ADR-007 note, new ADR-014 (PROPOSED), index |
| Design | The package under `docs/design/`, including approval status, master reference, financial flows, implementation guide, prototype source and tools |
| Progress and project | `CLAUDE.md` (mandatory design reference), project status, next tasks, Stage 03 records, Stage 03B plan, README status |
| Reports | This report; pointer in the Stage 03 design report; security checkpoint |

## 9. Next stage

**Stage 03B — Production design system and application shell**, on the owner's instruction only. Stage 04 has not started.
