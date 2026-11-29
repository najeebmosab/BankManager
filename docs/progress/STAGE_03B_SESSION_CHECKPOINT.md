# Stage 03B — session checkpoint

**Superseded** on 2026-11-29: the closure was resumed and finished. Current state: [final closure](../reports/STAGE_03B_FINAL_CLOSURE.md). The text below is kept as the record of the pause; only the test rows of section 7 were appended during the resumed session.

Saved 2026-11-29 at the owner's request, during **Stage 03B final stabilization and closure**. The stage is **not closed**: PARTIAL. Next steps are in the [resume plan](STAGE_03B_RESUME_PLAN.md).

## 1. Exact stopping point

All implementation and both independent reviews are done, and their fixable findings are fixed. The **final browser verification** was running in batches: batch 1 (accessibility, 101/101) and batch 2 (interaction, 58/58) passed on the current code. The owner paused work before batch 3. No command was interrupted. No file is half edited. All sub-agents had finished and reported.

## 2. Repository

| Item | Value |
|---|---|
| Branch / HEAD | `rebuild/v2` / `61ccc34` |
| Working tree | Everything since the design checkpoint is **uncommitted** (all Stage 03B work). Exact counts: section 12 |
| Commit, push, fetch, merge, rebase | None |
| Server code, database, secrets | Not touched; no database process was started |
| Stage 04 | Not started |

## 3. Owner decisions of 2026-11-29 (closure instruction) — APPROVED

| # | Decision | Implemented |
|---|---|---|
| A | Resolve the 11 accessibility failures; no disabled rules, weaker assertions, artificial landmarks, or global Radix replacement; native select where appropriate; document and ask for acceptance of anything unresolvable | Yes |
| B | 20px line height for secondary 11px and 12px text, with documented compact exceptions; update tokens, specifications, styles, tests, approval records | Code, `typography.md`, spec 04 done; approval record pending |
| C | Reusable sorting controls for the mobile record list (TanStack state, server controlled, no duplicate state) | Yes |
| D | Standardize wording with professional banking terms; prefer "Transaction status unconfirmed"; never imply failure, cancellation, or safe replacement | Yes; documentation pending |
| E | Resolve L9 now: safe, allowlisted error reporting with tests | Yes |
| F | Analyze, then optimize the bundle without raising the warning limit; measure before and after | Yes; final re-measurement pending |
| — | Second independent review; re-review material fixes; sequential testing with one worker; update five reports, add three; permanent evidence; Arabic summary; no commit before owner approval | In progress |

## 4. Implemented in the closure

**Accessibility**
- Root cause of `aria-hidden-focus`, `landmark-one-main`, `page-has-heading-one`: the modal Radix Select hid the page. Replaced by a styled native `select` (`components/ui/select.tsx`, `forms/SelectInput.tsx`), as in the prototype. Same `SelectInput` API. An unknown value shows nothing instead of another option.
- Root cause of `region`: popups were portaled to the end of `body`. `components/ui/popup-container.ts` portals them into the outermost landmark around the trigger; **menus** inside a dialog go into the dialog; **tooltips** inside a dialog stay in `body`.
- Defect found and fixed during this work: a tooltip portaled into a dialog made the focus trap steal focus on Tab.
- No axe rule disabled and no artificial landmark. Result: no blocking axe violation (batch 1).
- New `tests/ui/popups.spec.ts` (placement, hidden elements cannot keep focus, focus return, accessibility-tree dump).

**Mobile sorting:** `data-table/DataTableSortControl.tsx` ("Sort by", "Direction"), shown under 40rem of table width, uses the existing TanStack sort state and URL path, stays mounted in loading, empty, error, and updating states. Unit tests and `tests/ui/sorting.spec.ts`; showcase demo added.

**Typography:** `--text-xs` and `--text-2xs` use the 20px line. Compact exceptions at 16px: tooltip, header user button name and role. `typography.md` and spec 04 updated. No token value changed.

**Wording**

| Place | Final text |
|---|---|
| Unconfirmed outcome badge | Transaction status unconfirmed |
| Placeholder page | Not available yet / This page will be added in a later stage. |
| Profile placeholder | Profile details and password changes will be added in a later stage. |
| Sign-out toast | Sign-out is not available yet. |
| Unchanged after review (match the prototype or are neutral) | Discard dialog; "Something went wrong" page; shell footer; "From:" and "To:" chips; "Loading"; "Updating results — showing previous rows"; empty states |

No financial execution or recovery logic was added.

**L9:** `lib/error-reporting.ts` is the only console writer; it builds a report from allowlisted values and never reads messages, causes, or stacks. Wired to React root handlers, `RouterProvider onError`, query and mutation caches, window `error` and `unhandledrejection`, forms and confirm dialogs. The `onError` props were removed. ESLint forbids other console use in `client/src`. `ApiError` moved to `lib/api-error.ts`. 4xx refusals are not reported by the query caches.

**Bundle:** `lib/env.ts` rewritten without zod (differential check against the old parser reported by the agent: no accept or result differences); `react` and `router` chunk groups in `vite.config.ts`. No route-level lazy loading (negligible saving for placeholder pages).

**Design review fixes:** options of a select with a placeholder no longer look disabled; the disabled search field no longer stretches in a column. **Neither is visually verified yet.**

## 5. Bundle measurements (interim: taken before the two design fixes)

Same method both sides: file bytes, Node `zlib` gzip.

| | Before closure | After |
|---|---|---|
| Initial JavaScript, raw / gzip (bytes) | 687,865 / 216,246 (1 file) | 610,590 / 195,758 (4 files) |
| Total JavaScript | same as initial | same as initial |
| Largest chunk | 687,865 / 216,246 | `index` 293,713 / 96,408 |
| Other chunks | — | `react` 218,754 / 67,530; `router` 97,524 / 31,452; runtime 599 / 368 |
| CSS | 48,377 / 10,523 | 48,055 / 10,516 |
| Lazy chunks | none | none |
| Vite 500 kB warning | yes | no |

Largest remaining option, **not done, owner decision**: replace Motion with CSS (about 87 kB raw, 30 kB gzip, estimated by stubbing). AC-PERF-04: size limit met; route-level splitting not done. No speed improvement was measured or claimed.

## 6. Independent reviews

**Second code review** (static): Critical 0, High 0, Medium 1, Low 3.

| Finding | Disposition |
|---|---|
| M: native select showed another option for an unknown value | Fixed, with tests |
| L: duplicate reports, refusals reported | Refusals fixed with a test; a route render error is still reported twice (`react-caught`, `route`), a rejected mutation inside a form possibly twice. No data exposure. Document |
| L: TanStack development-only console message can include a query key | Not interceptable. Document; keep personal data out of query keys |
| L: stale bundle figure | Re-measure on resume |
| Note: an open native option list cannot be inspected automatically; Escape with it open in a dialog is untested | NOT_TESTED. Document |

**Design consistency review:** High 0, Medium 2, Low 2.

| Finding | Disposition |
|---|---|
| M: options looked disabled while the placeholder showed | Fixed; visual check pending (native popup needs a headed browser) |
| M: disabled search field stretched (existed before the closure) | Fixed; visual check pending |
| L: sort control also shows over empty and error states | Kept so that focus is not lost; document |
| L: weaker scroll cue in the short-height error dialog | Document; verify scrolling (layout and keyboard specs) |

**Other Low:** a Radix tooltip may not reopen when focus returns to it within about 40ms (reproduced with and without the closure change; tests now press at human pace). The router renders after the address changes, so tests wait for the page.

The fixes made **after** these reviews (select fallback, refusal reporting, option colour, search layout) have **not been re-reviewed**.

## 7. Test results

On the current code:

| Check | Result |
|---|---|
| Type check, ESLint, format check | PASS |
| Client tests | PASS 380/380 (then one line of `AppProviders.test.tsx` changed for lint; that file re-run 5/5) |
| Server tests without database | PASS 337/337 in five consecutive runs. One earlier run **failed**; its output was not captured and the cause is unknown. Server code is unchanged |
| `npm audit` (also `--omit=dev`), signatures, `npm ls` | PASS: 0 vulnerabilities; 497 signatures, 211 attestations. No dependency changed in the closure |
| Browser batch 1 `a11y.spec` | **PASS 101/101** |
| Browser batch 2 `dialogs overlays forms-table motion fonts-network` | **PASS 58/58** |
| Browser batch 3 `responsive shell` (resumed session, same code) | **PASS 56/56** |
| Browser batch 4 `touch` | **PASS 57/57** |
| Browser batch 5 `keyboard` | **PASS 55/55** |
| Browser batch 6 `popups sorting` | **PASS 39/39** |
| Browser batch 7 production and smoke | **PASS 15/15** |
| Browser batch 8 `captures` | **PASS 98/98** (all 472 listed tests ran and passed across batches 1 to 8) |
| Re-review of the post-review fixes (resumed session) | 0 Critical, 0 High, 1 Medium, 3 Low; all four fixed, with a table header height fix |
| **All eight batches re-run after those fixes (final code)** | **PASS: 479 runs, 472 unique tests, 0 failed or skipped**; client 391/391, server 337/337, type check, lint, format PASS |

Passed earlier, **before later changes — must be re-run**: `popups.spec` 26/26, `sorting.spec` 14/14, `captures.spec` 98/98.

**NOT_TESTED in the closure:** `responsive`, `shell`, `touch`, `keyboard`, `production` (includes showcase exclusion), smoke tests; final bundle measurement; visual measurement and comparison sheets; manual keyboard and accessibility-tree review; headed-browser check of the native select. Never run in this stage: `test:db`, database end-to-end tests, other browsers, physical devices, screen readers, performance, GitHub Actions.

Previous result before the closure: browser 423/434 (11 failed), client 300/300.

Browser counts include one warm-up test per batch where the project uses it.

## 8. Reports and evidence

| Item | Location | State |
|---|---|---|
| Five Stage 03B reports | `docs/reports/STAGE_03B_*.md` | **Describe the pre-closure state**; update on resume |
| `STAGE_03B_FINAL_CLOSURE.md`, `_ACCESSIBILITY_REPORT.md`, `_BUNDLE_ANALYSIS.md` | `docs/reports/` | Not created |
| Permanent evidence | `docs/reports/evidence/stage-03b/` | Pre-closure sheets and measurements only |
| Batch logs and JSON | `test-results/ui-reports/closure/` (ignored by Git) | Current |
| Screenshots | `test-results/ui-captures/` (ignored) | Taken before the design fixes |
| Backup archive | `.local/stage-03b-closure-evidence.zip` (ignored, 57 MB): pre-closure sources, build, and screenshots; reports; closure screenshots; helper scripts (`closure-batch.sh`, `measure.cjs`, `sheet.cjs`, `linkcheck.cjs`, `bundle-analyze.mjs`, `bundle-after.json`) | Do not extract inside a linted folder; extract outside the repository |

A Playwright run clears `test-results/ui-output` only; `npm run test:e2e` or deleting `test-results` loses the local evidence.

## 9. Documentation still to change

Five reports; three new reports; `COMPONENT_IMPLEMENTATION_MATRIX.md`; `DESIGN_APPROVAL_STATUS.md` (typography, native select, sort control, wording); component catalog (data display sorting, forms select, popups); accessibility foundations if affected; relevant ADRs or `07_PROJECT_STRUCTURE.md`; `README.md` if needed; reconcile `PROJECT_STATUS.md`, `NEXT_TASKS.md`, `STAGE_03B_PLAN.md`; Node.js risk and isolated-runtime recommendation for Stage 04 readiness.

## 10. Pending decisions

- Final approval of Stage 03B after the owner's visual inspection; whether to commit.
- Optional: replace Motion with CSS.
- Acceptance of the remaining Low findings (section 6).
- Unchanged earlier items: `TXN-03` safety change, ADR-014, D-07, D-08, D-12, Q-11, Q-12.

## 11. Risks and blockers

No technical blocker. Open: Node.js 24.8.0 advisories; local database credential rotation and legacy credential remediation (owner); publication BLOCKED; 8 GB memory (about 2 to 2.5 GB free during runs).

## 12. Files

Changed or added during the closure (all under the repository root):

- `client/vite.config.ts`, `eslint.config.js`
- `client/src/app/`: `AppProviders.test.tsx`, `query-client.ts`, `routes.tsx`, `routes.test.tsx`; `main.tsx`
- `client/src/components/data-display/data-display.test.tsx`
- `client/src/components/data-table/`: `DataTable.tsx`, `DataTableSortControl.tsx`\*, `DataTableSortControl.test.tsx`\*, `FilterBar.tsx`, `FilterBar.test.tsx`, `Pagination.test.tsx`, `data-table-features.ts`, `data-table-view.ts`, `showcase.test.tsx`
- `client/src/components/dialogs/`: `ConfirmDialog.tsx`, `FormDialog.tsx`, `dialogs.test.tsx`
- `client/src/components/forms/`: `Form.test.tsx`, `SearchInput.tsx`, `SelectInput.tsx`, `SelectInput.test.tsx`\*, `submit-failure.ts`, `use-form-submission.ts`
- `client/src/components/ui/`: `badge-variants.ts`, `dropdown-menu.tsx`, `popup-container.ts`\*, `popup-context.ts`\*, `select.tsx`, `status-badge-map.ts`, `tooltip.tsx`
- `client/src/features/system/PlaceholderPage.tsx`; `layouts/`: `AppLayout.tsx`, `NavList.tsx`, `UserMenu.tsx`, `layouts.test.tsx`
- `client/src/lib/`: `api-client.ts`, `api-error.ts`\*, `env.ts`, `env.test.ts`, `error-reporting.ts`\*, `error-reporting.test.tsx`\*, `error-reporting-startup.test.tsx`\*
- `client/src/showcase/sections/`: `32-filter-controls.tsx`, `41-data-table-states.tsx`; `styles/theme.css`
- `tests/ui/`: `forms-table.spec.ts`, `overlays.spec.ts`, `production.spec.ts`, `shell.spec.ts`, `states.ts`, `touch.spec.ts`, `popups.spec.ts`\*, `sorting.spec.ts`\*
- `docs/`: `design/foundations/typography.md`, `specifications/04_DESIGN_SYSTEM.md`, `progress/STAGE_03B_CLOSURE_CHECKPOINT.md`\*, this file\*, `STAGE_03B_RESUME_PLAN.md`\*, `PROJECT_STATUS.md`, `NEXT_TASKS.md`; `CLAUDE.md`

\* new

Whole working tree when saved: see the last line of the resume plan.
