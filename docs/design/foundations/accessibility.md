# Accessibility requirements

Target: **WCAG 2.2 Level AA**. This is a requirement, not a compliance claim; what was checked is recorded in the [accessibility review](../quality/ACCESSIBILITY_REVIEW.md).

| Area | Requirement |
|---|---|
| Contrast | 4.5:1 text, 3:1 large text, control boundaries, focus indicator, chart marks ([pairs](colors.md#verified-pairs)) |
| Keyboard | Every function without a pointer; logical order; skip link first; no trap outside dialogs and the drawer |
| Focus | 2px ring, 2px offset (lilac on the sidebar); not hidden behind the header or a footer |
| Targets | At least 24×24px; 44px for buttons and inputs on coarse pointers |
| Names | Every control named; icon buttons by `aria-label`; row links name the record |
| Forms | Visible label; optional fields marked; error linked with `aria-describedby`; `aria-invalid`; error summary and focus to the first problem |
| Announcements | Results and background changes through live regions; errors `alert`, progress and success `status` |
| Structure | One `h1`; header, nav, and main landmarks; tables with caption and header cells; `aria-sort` |
| Dialogs | Labelled and described; focus moved in, trapped, and returned; Escape closes unless a request is running; background inert |
| Menus | Button with `aria-expanded`; arrows, Home, End, Escape |
| Reflow and zoom | Usable at 320 CSS px and at 200% and 400% zoom without page-level horizontal scrolling |
| Color independence | Icon and text for status; patterns and a data table for charts |
| Motion | Honour reduced motion |
| Language | `lang="en"`; left to right |

Production components must use Radix primitives for dialog, menu, tabs, and tooltip behaviour; the prototype's hand-written behaviour is a reference, not the implementation. Selects are native controls (owner decision of 2026-11-29: the modal Radix Select hid the page while open).
