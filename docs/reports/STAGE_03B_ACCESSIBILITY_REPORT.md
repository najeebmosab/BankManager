# Stage 03B — accessibility report

Date: 2026-11-29. Final code. Target: WCAG 2.2 AA ([requirements](../design/foundations/accessibility.md)). **No conformance claim is made**: screen readers, other browsers, physical devices, and a human audit were not part of this stage.

## 1. Status

The 11 failures of the earlier run are resolved. The final axe run reports **no blocking violation**. No rule was disabled, no assertion weakened, and no artificial landmark added.

## 2. The earlier failures

| Rules | Cause | Fix |
|---|---|---|
| `aria-hidden-focus`, `landmark-one-main`, `page-has-heading-one` (select list) | The modal Radix Select hid the page | Native `select`, as in the prototype; same component API |
| `region` (menus, tooltips) | Popups portaled to the end of `body` | `popup-container.ts` places them in the landmark around the trigger; menus in a dialog go into the dialog; tooltips in a dialog stay in `body` |

A defect found while fixing: a tooltip portaled into a dialog made the focus trap take focus on Tab. Fixed and covered by `popups.spec`.

## 3. Automated checks (installed Microsoft Edge, headless)

| Check | Result |
|---|---|
| axe, `a11y.spec` | PASS, 101/101 (includes one warm-up) |
| Popup placement, hidden elements cannot keep focus, focus return | PASS, `popups.spec` |
| Tab order, visible focus, no trap outside dialogs | PASS, `keyboard.spec` |
| Target sizes with a coarse pointer | PASS, `touch.spec` |
| Layout from 320 to 3840 wide and short heights | PASS, `responsive.spec`, `shell.spec` |
| Reduced motion | PASS, `motion.spec` |
| Record-list sorting by keyboard, with axe | PASS, `sorting.spec` |

axe summary ([data](evidence/stage-03b/final/axe-summary.json)): 106 scans of 54 states.

| Item | Finding |
|---|---|
| Blocking violations | None |
| Advisory (recorded, not failing) | `color-contrast-enhanced` (AAA); `focus-order-semantics` (experimental or best practice), 22 nodes in 14 scans |
| "Incomplete" (axe could not decide), counted per scan | `hidden-content` 66, `color-contrast` 21, `aria-hidden-focus` 21, `color-contrast-enhanced` 16, `aria-valid-attr-value` 6. **Not reviewed node by node** |
| Lowest contrast the suite measured where axe could not decide | 6.59:1 |

## 4. Scripted keyboard walk in a visible Edge window

One script drove a visible window ([log](evidence/stage-03b/final/keyboard-walk.json)). It is **not a human accessibility audit**. Page keys were sent by Playwright; Escape on an open native list was sent by the operating system.

| Area | Observed |
|---|---|
| Shell | Skip link first; 2px focus ring on every stop visited |
| User menu | Enter opens on the first item; ArrowDown, End, Home; Escape returns focus |
| Row menu, tooltip | Focus moves and returns; Escape hides the tooltip and focus stays |
| Form dialog | Focus on the first field, trapped, returned on Escape |
| Native select | ArrowDown changes the value of the closed control; the open list is readable; disabled options are distinct; a placeholder does not make options look disabled |
| Select inside a dialog | The first Escape (list open) leaves the dialog open with focus on the select; the second closes the dialog |
| Record-list sort at 390 | "Sort by" and "Direction" work by keyboard; focus is kept; the address changes |
| Short height (844×390) with a refused submission | The dialog scrolls; six following Tab stops were fully visible (separate check) |
| Console | No errors or warnings |

## 5. Accessibility tree

The trees recorded by `popups.spec` (25 open states) were sampled: user menu, menu in a dialog, native select, tooltips, and rail tooltip show popups inside the expected landmark or dialog with names and roles. The sample was taken from the run before the last fixes; the same specification passed on the final code. The remaining trees were not read one by one.

## 6. Remaining limitations

The owner's visual approval of 2026-11-29 is not an accessibility audit. Assigned stages: [final closure](STAGE_03B_FINAL_CLOSURE.md#5-remaining-limitations-and-where-they-belong).

| Item | State |
|---|---|
| Screen readers (NVDA, JAWS, VoiceOver) | NOT_TESTED |
| Human keyboard and visual audit | NOT_TESTED — owner inspection recommended |
| Browser zoom 200–400%, forced colours | NOT_TESTED (320 CSS px reflow is tested) |
| Safari, Firefox, WebKit, physical touch devices | NOT_TESTED |
| Native option list | Drawn by the platform; not inspectable by axe; look differs per platform |
| Arrow keys on a closed native select apply at once (Windows) | The sort control therefore requests each step; consider when real requests exist |
| Radix tooltip may not reopen if focus returns within about 40ms | Low; open |
| Weaker scroll cue in the short-height error dialog | Low; scrolling verified |
| Sort control stays over empty and error states | Kept so focus is not lost |
| A skeleton inserted with its text may not be announced | NOT_TESTED |
