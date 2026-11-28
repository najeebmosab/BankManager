# Global interaction

Status: presentation **APPROVED** with the visual design (2026-11-28); behaviour follows the specifications. Basis: [05](../../specifications/05_UI_UX_SPECIFICATION.md).

## Input methods

| Input | Behaviour |
|---|---|
| Keyboard | Tab order follows reading order. Enter activates links and buttons; Space activates buttons and toggles. Escape closes the topmost menu, drawer, or dialog |
| Pointer | Hover changes background or underline only; nothing essential appears only on hover. A click anywhere on a clickable row follows its link; the link stays the keyboard and screen-reader route |
| Touch | 44px controls; nothing depends on a hover tooltip (the tablet icon rail has a menu button that opens the labelled drawer); no swipe-only actions |
| Focus | A route change moves focus to the page `h1`; closing an overlay returns focus to its trigger |

## Navigation

- Sidebar, drawer, breadcrumbs, tabs, and row links change the URL. Back and Forward work.
- Search, filters, sort, and page live in the URL, except customer search text (personal data).
- Dialogs are state over a page. Deep links address pages, not form dialogs.
- A dirty page form asks before in-app navigation; dirty dialogs ask before closing.

## Loading, updating, errors

| Situation | Treatment |
|---|---|
| First load | Skeleton shaped like the result |
| Filter or page change | Previous rows stay, marked as updating |
| Load failure | Error state with Try again and request ID |
| Action failure | Alert inside the dialog; the form keeps its values |
| 403 on an action | Message; permissions reloaded; actions disappear |
| Session expired | One redirect to sign-in preserving the intended route |
| Uncertain non-financial save | Refetch and verify before offering to submit again |
| Offline | Persistent warning banner; no queued changes |

## Feedback

Toast: confirmation of a completed change; polite; success and information leave after 6 seconds because no action exists only in a toast. Errors stay until dismissed. Errors and unknown outcomes are never toast-only.

Motion: see [motion](../foundations/motion.md).
