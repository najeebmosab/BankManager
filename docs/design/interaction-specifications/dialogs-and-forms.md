# Dialogs and forms (modal first)

Status: presentation **APPROVED** with the visual design (2026-11-28); behaviour follows the specifications. Basis: [05 §6](../../specifications/05_UI_UX_SPECIFICATION.md#6-modal-first).

## Sizes

| Size | Width from 640px | Below 640px | Use |
|---|---|---|---|
| sm | 400px | Bottom sheet | Confirmations |
| md | 560px | Bottom sheet | Forms, deposit, withdrawal, details |
| lg | 800px | Full screen | Transfer, role permissions |

Height: at most the viewport minus 48px (16px on mobile); header and footer fixed, body scrolls. At 420px viewport height or less the whole dialog scrolls so no control is trapped.

## Behaviour

- Opening: focus to the first field; without a field (review, result), to the title. Background inert and not scrollable.
- Tab and Shift+Tab cycle inside. Escape, the close button, and Cancel close. A click outside closes too, except on a financial review, unknown outcome, unresolved match, or receipt.
- Dirty form: "Discard unsaved changes?" with Keep editing (focused) and Discard.
- Submitting: the submit button shows progress, a second activation is ignored, close controls are removed or ignored.
- Closing returns focus to the control that opened the dialog (the row menu button when it was opened from a row menu). If that control is gone or hidden, focus goes to another visible trigger, else to the page heading.
- Progress and results are written into a live region that exists before the content changes; a region that is inserted already filled is often not announced.

## Form rules

- One column in sm; more columns appear when the container allows (fields of at least 224px).
- Label above control. Optional fields say "(optional)"; the rest are required.
- Validate on submit; clear an error as soon as the value becomes valid. Server errors appear in the same places.
- One validation pass covers every field, including account pickers. Two or more problems: summary on top with links; focus to the first invalid field.
- Actions at the end: Cancel, then primary. Destructive confirmations use the destructive variant and name the action.
- Values are never silently changed and are kept after an error.

## Justified exceptions to modal first

Unresolved-transaction recovery is a page (`TXN-03`) because it must survive navigation and reload. Transfer and role permissions use a full screen on phones.
