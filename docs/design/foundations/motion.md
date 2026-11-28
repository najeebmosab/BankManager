# Motion

Status: durations **APPROVED** as starting values ([04 §9](../../specifications/04_DESIGN_SYSTEM.md#9-motion-motion-for-react-and-css)); easing and triggers **APPROVED** as the design intent (2026-11-28); motion is verified at implementation.

| Interaction | Duration token | Easing | Trigger | Movement |
|---|---|---|---|---|
| Page transition | `duration-page` 250ms | `ease-enter` | Route change | Fade, 8px rise |
| Sidebar and drawer | `duration-sidebar` 250ms | `ease-standard` / `ease-enter` | Collapse, open | Width; slide from left |
| Dialog | `duration-modal` 220ms | `ease-enter` | Open | Sheet rise or fade-rise; scrim fade |
| Menu, tooltip, filter panel | `duration-dropdown` 150ms | `ease-enter` | Open | Fade, 8px |
| Dashboard cards | `duration-stagger-step` 50ms, about 300ms total | `ease-enter` | First render | Stagger |
| Chart bars | `duration-chart` 600ms | `ease-enter` | First render and range change | Grow from baseline |
| Counter | `duration-counter` 600ms | `ease-standard` | Dashboard first load only | **Not implemented in the prototype**; never in a financial review or receipt |
| Button feedback | `duration-feedback` 150ms | `ease-standard` | Press | 1px move, color |
| Success mark | `duration-success` 400ms | `ease-enter` | Receipt | Scale and fade |

Exit uses `ease-exit` and is not animated in the prototype. Table updates are never animated. Motion never delays input: controls are usable on the first frame.

`prefers-reduced-motion: reduce`: animations collapse to 1ms, transitions are removed, delays are removed, and spinners do not repeat; every state change stays visible through text.
