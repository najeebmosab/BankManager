# Feedback and overlays

## Alert and Banner

Tones info, success, warning, danger; icon, title, text, optional actions. `alert` for errors that appear after an action, `status` for progress. Page banners (offline, permissions changed, unresolved operation) sit above the page header.

## Toast

Bottom right (full width on phones), icon, text, dismiss; success and information 6s, errors persistent; polite live region; never carries the only action. Implementation: shadcn `Sonner` or Radix Toast.

## Popup placement (menus and tooltips)

`components/ui/popup-container.ts` places a popup in the outermost landmark around its trigger. Inside a dialog a menu goes into the dialog and a tooltip stays in `body` (a tooltip inside the dialog made the focus trap take focus on Tab). No artificial landmark is added. Selects are native and open no page popup.

## EmptyState and ErrorState

Icon, title, explanation, permitted primary action. Filtered-empty differs from no data. Error state adds the request ID and Try again; non-retryable errors offer navigation instead.

## LoadingSkeleton

Shapes of stats, table rows, details, chart; one hidden "Loading" status; pulse stops with reduced motion. No spinner-only pages.

## FormDialog

| Aspect | Specification |
|---|---|
| Anatomy | Title, description, close, scrolling body, footer |
| Sizes | 400, 560, 800px; sheet or full screen on phones |
| States | default, dirty, submitting, server error, success (closes with toast) |
| Accessibility | `dialog`, labelled and described, focus management, inert background |
| Implementation | Radix Dialog |

## ConfirmDialog

400px, names the record in a subject block, states consequences and permanence, destructive variant where data access is lost or permanent. `alertdialog` for destructive confirmation, discard changes, and unknown outcome. Implementation: Radix AlertDialog.
