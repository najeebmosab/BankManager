# Accessibility review

Target: WCAG 2.2 Level AA ([requirements](../foundations/accessibility.md)). **This is not a conformance claim.** Results of 2026-11-28 for prototype source `d5cc80d60061a589` in installed Microsoft Edge.

## Running the checks

`axe` is not a repository dependency. Set `AXE_PATH` to a local `axe.min.js` (version 4.14.1 was used, kept outside the repository), then run `node docs/design/prototype/tools/audit.mjs axe --reset`.

## Automated

| Area | What ran | Result |
|---|---|---|
| axe rules (WCAG 2.0 to 2.2 A and AA, best practice) | 874 scans: every state of 71 screens at 1440×900 and 390×844 | 0 violations |
| axe undetermined | Items axe could not decide | `skip-link`: 1 nodes, `color-contrast`: 245 nodes. Not reviewed one by one |
| Contrast of token pairs | `build-tokens.mjs` luminance calculation ([pairs](../foundations/colors.md#verified-pairs)) | All listed pairs pass |
| Names, duplicate IDs, one `h1`, 24px targets | Layout audit | No finding |
| 44px targets on coarse pointers | Touch emulation | No finding |
| Reflow | 320px wide; 320×256 and 640×360 as 400% and 200% equivalents | No page overflow |
| Focus visible and not obscured | First 60 Tab stops of 11 screens or states at 1440 and 390 | No finding |
| Dialogs | Initial focus, Tab containment, inert background, name, Escape for every dialog | Pass |
| Menu, drawer, skip link, focus return | Interaction checks | Pass |
| Forms | Refusal message and focus to the problem | Pass |
| Live regions | Content written for processing and result | Pass (content only) |
| Reduced motion | Animations and transitions collapse | Pass |

Disabled control text is exempt from contrast requirements; reasons are given in normal text.

## Inspected by eye

Status shown by icon and text, chart patterns and table alternatives, visible focus in captures, and text wrapping, on reduced contact sheets (see [QA matrix](DESIGN_QA_MATRIX.md#visual-inspection)).

## Not tested

| Item | Status |
|---|---|
| Screen readers (NVDA, JAWS, VoiceOver, TalkBack), including announcements | NOT_TESTED |
| Keyboard use by a person through every task | NOT_TESTED |
| Focus order and visibility beyond the sampled screens and stops | NOT_TESTED |
| Browser zoom and text spacing overrides | NOT_TESTED |
| Forced colors and high contrast | NOT_TESTED |
| Real devices, assistive touch, voice control | NOT_TESTED |
| Contrast of every rendered combination beyond axe and the token pairs | NOT_TESTED |
| Review by a person with a disability or an accessibility specialist | NOT_TESTED |

## For implementation

Use Radix primitives for dialog, menu, tabs, select, and tooltip, as the requirements state; the prototype's hand-written behaviour is a reference only. Repeat these checks on the production components and add the manual checks above before any conformance statement.
