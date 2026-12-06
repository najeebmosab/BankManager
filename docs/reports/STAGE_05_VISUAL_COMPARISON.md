# Stage 05 — visual comparison and browser verification (gate G2)

Date: 2026-12-03, updated the same day after the owner's final corrections (§6). Scope: EMP-01, EMP-D0 to EMP-D5, ROL-01 to ROL-03, ROL-D1 to ROL-D3, rendered by the real client against the real API and the isolated test database (`npm run test:e2e`, Microsoft Edge), compared with the approved references in `docs/design/screenshots/` (prototype of 2026-11-28).

## 1. Method

- `tests/e2e/administration-visual.spec.ts` signs in as a holder of the protected role, seeds synthetic employees (active, awaiting activation, inactive), opens every screen and dialog, and at **1440×900, 820×1180 and 390×844**:
  - captures the screen;
  - runs axe-core with **every rule enabled** (level AAA, experimental, and deprecated results are recorded, not failing);
  - checks for page overflow and cut-off controls (`inspectLayout`).
- The same file checks the keyboard path: opening a dialog with Enter, focus on the first field, Escape, return of focus to the trigger, and the row action menu.
- `tests/e2e/administration.spec.ts` runs the complete flow (§4).
- The captures (39 PNG files) and `report.jsonl` are kept outside the repository at `<dev-root>\tools\verify-stage05\g2\`. They contain synthetic data only.
- Comparison was done by eye, pair by pair, with the reference. No pixel-difference tool is installed, and none was added. Automation is not a WCAG conformance claim.

## 2. Results

| Check | Result |
|---|---|
| axe, blocking rules, 13 states × 3 widths (39 scans) | **PASS** — 0 violations |
| axe, advisory | `color-contrast-enhanced` (AAA) on every screen, which is the existing design-system level; `focus-order-semantics` (experimental) on ROL-D1 and ROL-D2, from the permission fieldsets |
| Page overflow, cut-off controls | **PASS** — 0 at all widths |
| Keyboard: dialog open, initial focus, Escape, focus return; row menu | **PASS** |
| End-to-end flow (§4) | **PASS** |

## 3. Comparison with the references

Layout, tokens, typography, spacing, table columns, badges, dialog structure and copy match the references at the three widths. The table below lists every difference found.

| # | Screen | Difference | Status |
|---|---|---|---|
| V1 | EMP-01, ROL-01 | No "1–10 of 10" range. The pager showed "Page 1" without "of N", because `lib/api-client.ts` did not pass on the `pagination` object of the response | **Fixed** (owner P5-01 a): the approved `Pagination` shows "1–4 of 4" and "Page 1 of 1" from the server totals |
| V2 | ROL-03 | The header breadcrumb showed "Roles & Permissions", not "Roles & Permissions / Permission matrix" | **Fixed** (C-05, I-12): breadcrumb views on the route handle; asserted in the browser at 1440 and 820 |
| V3 | ROL-01 | The search placeholder read "Role name" | **Fixed**: now "Search roles", as in the reference |
| V4 | EMP-01, ROL-01 at 390 | Record cards put the status badges beside the name, and a "Sort by / Direction" pair appears above the list | Behaviour of the approved Stage 03B `DataTable` (badge columns, sort control for card view); not a Stage 05 change |
| V5 | EMP-01 at 390 | A name next to two badges ("Active" and "Awaiting activation") broke inside a word ("Hadda / d"). The cause was the shared record card, whose title had a minimum width of one character | **Fixed** in `components/data-table/DataTableRecords.tsx`: the title keeps at least `min(100%, 10rem)`, so the badges wrap to a second line first. This is a one-line defect fix in a Stage 03B component; the layout is unchanged when everything fits |
| V6 | ROL-D1, ROL-D2 | The permission group heading was drawn as a fieldset legend on the border, and the "0 of 4" count was lighter than in the reference | **Fixed** (C-05): the legend sits inside the border with a semibold muted count; groups align to the top with the reference gap. The capture now matches the reference |
| V7 | ROL-03 | The column header cells and check marks differed from the reference (success colour) | **Fixed** (C-05): the shared table header and body cells of Stage 03B, neutral check marks, no border under the last row |
| V8 | All | Product name "BankManager" and the footer "Educational project · simulated money…" instead of the prototype's "BankManager Demo" and "Design prototype…" | Expected: the production shell of Stage 03B |

| V9 | ROL-02 | The reference crumb is "Roles & Permissions / <role name>"; the implementation shows "Roles & Permissions / Role details" (the shell does not know the role's name; the name is the page heading) | **Accepted as implemented** by the owner (2026-12-03) |
| V10 | EMP-D0, ROL-02 | The prototype's notice "Read-only for your role" is now "View only" with a neutral explanation (owner instruction C-04: the client must not guess the reason) | **Accepted as implemented** by the owner (2026-12-03) |
| V11 | EMP-02 | The reference crumb is "Employees / Activation status"; the implementation shows "Employees" (EMP-02 is opened through history state, not a search parameter) | **Accepted as implemented** by the owner (2026-12-03) |

No difference changes a financial, security or permission behaviour. V4, V8 to V11 remain; The owner accepted V9 to V11 as implemented on 2026-12-03, together with the whole Stage 05 UI ([owner acceptance](STAGE_05_OWNER_ACCEPTANCE_REPORT.md#4-visual-decisions)).

## 4. End-to-end flow on the real system

`tests/e2e/administration.spec.ts` (PASS):

1. A protected-role holder creates a custom role through ROL-D1.
2. They create an employee through EMP-D1, which shows EMP-02 "Waiting for the employee to activate the account". The database has a pending account with a link.
3. The activation mail is read from the development outbox. The employee sets a password in their own browser context.
4. The employee signs in and sees exactly Customers and Accounts.
5. The administrator removes "View customers" from the role. On the employee's next request the navigation shows only Accounts (OI-20).
6. The administrator deactivates the employee through EMP-D4. Every session is revoked with `employee_deactivated`, and the employee's next navigation returns to Sign in (T-SEC-02).

## 5. Not verified

| Item | Status |
|---|---|
| Loading, error, no-results and permission-restricted states in a real browser | NOT_TESTED in the browser; covered by client component tests (`client/src/features/{employees,roles}`) with mocked API answers |
| Error dialogs (duplicate email, escalation, concurrent change, outcome unknown) in a real browser | NOT_TESTED in the browser; component tests and the database API tests cover them |
| Screen-reader behaviour | NOT_TESTED (no assistive technology run) |
| Widths other than the three above, touch input | NOT_TESTED for the Stage 05 screens; the shared components were verified at 16 widths in Stage 03B |

## 6. Final regression after the owner's corrections (2026-12-03)

`npm run test:e2e` on the final source, after the owner freed memory (one gate at a time, memory monitor active, minimum 1.7 GB free): **43 of 43 PASS**, including T-SEC-19, which had timed out once under load in WP4. The visual spec alone also passed (5 of 5).

| Check | Result |
|---|---|
| axe, blocking rules: 14 states × 3 widths, plus ROL-03 at 320 px (43 scans) | **PASS**: 0 violations |
| axe, advisory | `color-contrast-enhanced` (AAA) on every screen; `focus-order-semantics` (experimental) on EMP-02, ROL-D1, ROL-D2 |
| Page overflow, cut-off controls | **PASS**: 0, including ROL-03 at 320 px |
| EMP-02 (activation status) captured and scanned at three widths (G3 F2) | **PASS** |
| Totals on EMP-01 and ROL-01; breadcrumbs of ROL-03 and ROL-02 (at 1440 and 820) | **PASS** (asserted) |
| Keyboard path | **PASS** |

Captures (43 PNG) and `report.jsonl`: `<dev-root>\tools\verify-stage05\final3\captures` (synthetic data only). The ROL-D1, ROL-03, EMP-01 and ROL-02 captures were compared with the references by eye after the corrections.
