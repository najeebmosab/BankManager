# Stage 03B — Production design system and application shell: report

Date: 2026-11-29. Branch `rebuild/v2`, base commit `61ccc34`. Local commit only; **nothing is pushed.**

## 1. Status

**CLOSED — visually approved by the owner on 2026-11-29**, with recorded limitations. The approved scope and the closure decisions are implemented; applicable local checks pass. Screen readers, other browsers, physical devices, and a human accessibility audit are NOT_TESTED. Verification figures, decisions, and remaining items are in the [final closure](STAGE_03B_FINAL_CLOSURE.md).

| Companion report | Content |
|---|---|
| [Final closure](STAGE_03B_FINAL_CLOSURE.md) | Final status and owner actions |
| [Test matrix](STAGE_03B_TEST_MATRIX.md) | Commands, counts, NOT_TESTED items |
| [Accessibility](STAGE_03B_ACCESSIBILITY_REPORT.md) | Findings and limitations |
| [Visual comparison](STAGE_03B_VISUAL_COMPARISON.md) | Evidence and every known deviation |
| [Code review](STAGE_03B_CODE_REVIEW.md) | Findings and their state |
| [Dependency report](STAGE_03B_DEPENDENCY_REPORT.md) | Versions, licences, audit |
| [Bundle analysis](STAGE_03B_BUNDLE_ANALYSIS.md) | Sizes before and after |

## 2. Scope delivered

| Area | Delivered | Location (`client/src/`) |
|---|---|---|
| Foundation | Tailwind theme mapped to the approved tokens, token equality test, local Inter, Lucide, motion helpers, money and date formatting, permission context, safe error reporting | `styles/`, `lib/` |
| Primitives | Button, icon button, link, badge, status badge, card, statistic card, alert, tooltip, dropdown and action menu, tabs, skeleton, spinner, toast, live region, permission gate, native select | `components/ui/` |
| Forms | Form, field, error summary, submit button, form grid and actions, text, textarea, select, checkbox, radio group, money, search, date range, unsaved-change guard; duplicate-submit prevention | `components/forms/` |
| Dialogs | Dialog, alert dialog, sheet, form dialog, confirmation, discard confirmation; focus management, busy state, phone and short-height layouts | `components/ui/`, `components/dialogs/` |
| Data display | DataTable (server-controlled pagination, sorting, filtering; all states; row actions; column priority; phone record list with sort control), pagination, filter bar, URL parameters, money and summary components | `components/data-table/`, `components/data-display/` |
| Feedback | Banners, empty, filtered-empty, error with request ID, permission denied, success mark, loading skeleton | `components/feedback/` |
| Shell | Sidebar, tablet rail, phone drawer, header, user menu, breadcrumbs, page header, skip link, route focus, 403, 404, route error, placeholder pages | `layouts/`, `features/system/`, `app/` |
| Showcase | 13 sections at `/showcase`, development only, synthetic data | `showcase/` |
| Browser verification | Playwright with installed Microsoft Edge and axe-core | `tests/ui/`, `playwright.ui.config.ts` |

Boundaries kept: no authentication, banking endpoint, business page, server or database change, or financial behaviour. `ReviewSummary` and the unresolved-operation warning are presentational only and prove no financial guarantee. Navigation permissions come from a synthetic fixture and are **not a security control**.

Not built (later stages or no approved use): PasswordInput, AuthLayout, Switch, AccountPicker, PermissionMatrix, charts, change diff, step indicator, QuickActions.

## 3. Behaviour notes for the next stages

- `FormDialog`, `ConfirmDialog`, and `UnsavedChangesGuard` require a React Router data router; one navigation blocker is active at a time.
- A request completing after its form or dialog was removed is ignored.
- A busy dialog refuses to close and refuses navigation inside the application.
- Callers of `DataTable` keep previous rows while updating. Several paginations on one page need distinct `label` values.
- Pass `returnFocusRef` where browsers do not focus buttons on click (Safari; NOT_TESTED).
- Menus are non-modal. Selects are native; an unknown value shows nothing.
- Report unexpected errors only through `lib/error-reporting.ts`; add new API codes to its allowlist; keep personal data out of query keys.
- The synthetic session fixture stays in the production bundle until Stage 04 replaces it. The permission preview and showcase do not.

## 4. Acceptance criteria

| Criterion | Status | Basis |
|---|---|---|
| AC-UI-01 | PASS | Contrast tests, comparison, owner visual approval; deviations recorded |
| AC-UI-02 | PASS (installed Edge) | Automated layout checks; physical devices NOT_TESTED |
| AC-UI-03 | PARTIAL | Component states pass; feature pages and T-UI-12 continue through Stage 10 |
| AC-A11Y-01, 02 | PARTIAL | Automated keyboard, focus, touch, motion, and axe checks pass; scripted visible-window walk; human audit and screen readers NOT_TESTED |
| AC-PERF-04 | PARTIAL | Size limit met; no route-level splitting |

## 5. Gate

Passed by the owner's approval of 2026-11-29, with the instruction to create a local commit. Stage 04 is not started and needs its own approval.
