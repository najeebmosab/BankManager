# Design QA matrix

Results of 2026-11-28 for prototype source `d5cc80d60061a589` (`prototype/tools/source-hash.mjs`). A change to the prototype or its tokens makes them outdated. Environment: Windows 11, installed Microsoft Edge, headless, from disk. Per-screen status: [DESIGN_MANIFEST.json](../DESIGN_MANIFEST.json); widths: [responsive matrix](RESPONSIVE_TEST_MATRIX.md); accessibility: [review](ACCESSIBILITY_REVIEW.md).

## Automated checks

| Check | Coverage | Result | Evidence |
|---|---|---|---|
| Smoke | Every registered screen and state at 1440 and 320, five other roles: script errors and page overflow | PASS: 71 screens, 1,584 renders, 0 problems | Console output; not saved in the repository |
| Interaction | 398 checks in 11 groups | PASS: 0 failed, 0 script errors | [results](results/interaction.json) |
| Layout | 65 product screens, 5,052 renders | PASS: no finding except 112 intended sideways scrolls inside table regions | [results](results/layout.json) |
| axe 4.14.1 | 71 screens including the design reference pages, every state at 1440 and 390, 874 scans | PASS: 0 violations; undetermined items in the accessibility review | [results](results/axe.json) |
| Touch emulation | 65 product screens, 862 renders at 390×844 and 820×1180, 44px targets | PASS: no finding except 12 intended table scrolls | [results](results/touch.json) |
| Captures | 71 screens | 513 screenshots, 280 responsive captures, 84 touch captures (877 images) | [results](results/shots.json) |

| Interaction group | Checks | Failed |
|---|---:|---:|
| recovery | 108 | 0 |
| financial | 48 | 0 |
| dialogs | 120 | 0 |
| shell | 11 | 0 |
| focusVisibility | 22 | 0 |
| forms | 38 | 0 |
| fixes | 10 | 0 |
| review | 15 | 0 |
| studio | 8 | 0 |
| permissions | 16 | 0 |
| motion | 2 | 0 |

## Visual inspection

Method: captures reviewed by the main agent as reduced contact sheets, not at full size and not by a person.

| Set | Coverage |
|---|---|
| Default state at 1440 and 390 | Every screen |
| Every other state at 1440 | Every screen |
| Transaction states at 390 with touch emulation | All |
| Every viewport | The 14 representative screens |
| Roles | Dashboard for five non-administrator roles |
| Landscape, Design Studio, selected tall phone and desktop pages | Samples |

The sheets were inspected on earlier sources during this stage; after the last changes they were rebuilt and compared pixel by pixel with a tolerance for JPEG noise, changed sheets were inspected again, and unchanged sheets were not reopened. Landscape, Studio, and tall samples were inspected on the earlier source `a60b9684ca33f036`.

After the financial safety change of 2026-11-28, the changed screens were inspected again on reduced contact sheets: every 1440 state of `TXN-D1` to `TXN-D3` and `TXN-03`, the default 390 captures, the 390 touch captures of the unresolved states and of `TXN-03`, and every responsive width of `TXN-D3` and `TXN-03`. The other screens rely on the earlier inspection; their source did not change except for status wording outside the captured screens and the token file formatting. A pixel comparison of the final captures with the run before token formatting found 875 of 877 equal and differences only on the token reference page `DS-01`, which prints color codes.

Run `build-tokens.mjs` and then Prettier before the checks: the generator writes uppercase color codes, formatting lowercases them, and results are bound to the formatted source.

All 130 wireframes (65 screens, desktop and mobile) were inspected; overlapping wrapped tabs in the mobile wireframes were found and fixed.

`PASS` for a screen in the manifest means: automated layout, touch, and axe checks found nothing, and every state at 1440 and the default at 390 were inspected in this way.

## Independent review

Findings and dispositions: [review findings](../../progress/STAGE_03_REVIEW_FINDINGS.md). The final closure added financial logic and frontend reviews ([closure](../../reports/STAGE_03_FINAL_CLOSURE.md)). Reviews were static reading; no reviewer ran the prototype.

## Not tested

| Item | Status |
|---|---|
| Real phones and tablets, real touch | NOT_TESTED |
| Browsers other than Edge (Chrome, Firefox, Safari) | NOT_TESTED |
| Screen readers | NOT_TESTED |
| Browser zoom controls (200% and 400% were checked as equivalent viewport sizes) | NOT_TESTED |
| Windows high contrast and forced colors | NOT_TESTED |
| Usability with bank employees | NOT_TESTED |
| Performance | NOT_TESTED |
| Behaviour against a real API | NOT_APPLICABLE: no production implementation |

## Known limitations

- The prototype simulates the server. A retry always returns a transaction; the other retry answers are static states.
- Unresolved entries of sent requests are kept in the browser tab session; states opened by their address show example entries.
- On phones, long charts draw the last 7 periods and say so; thin bars remain on dense desktop charts. Each chart has a table.
- At 1024px some tables show fewer columns than the phone record list; the detail view holds the values.
- At very wide viewports the header controls sit at the edges while content is centred.
