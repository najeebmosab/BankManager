# Stage 03B — visual comparison

Date: 2026-11-29, final code. Reference: the approved Design Studio and `docs/design/screenshots/`.

## 1. Method and limits

1. Side-by-side sheets of approved and React captures, reviewed by eye by the main agent.
2. Computed-style measurement of matching elements at 1440×900 and 390×844 ([data](evidence/stage-03b/final/visual-measurements.json)).

No pixel-difference tooling. Product pages are not built, so shell pages show a placeholder and components use synthetic fixtures. Long pages are reduced in the sheets (typography, forms, phone record list): fine detail there was not judged from the sheet. Approved captures exist mainly at 1440 and 390; 768, 1920, and 2560 were reviewed against the responsive specification. The owner gave visual approval on 2026-11-29 (§5).

## 2. Evidence

[Index of the nine final sheets](evidence/stage-03b/README.md): [desktop shell](evidence/stage-03b/final/01-shell-desktop.jpg), [phone shell](evidence/stage-03b/final/02-shell-phone-system.jpg), [tablet and wide](evidence/stage-03b/final/03-tablet-rail-wide.jpg), [forms and data](evidence/stage-03b/final/04-typography-forms-data.jpg), [dialogs](evidence/stage-03b/final/05-dialogs.jpg), [tables](evidence/stage-03b/final/06-tables.jpg), [record list sorting](evidence/stage-03b/final/07-record-list-sorting.jpg), [feedback](evidence/stage-03b/final/08-feedback.jpg), [menus and select](evidence/stage-03b/final/09-menus-select.jpg). Sheets outside `final/` are pre-closure.

## 3. Measured results

| Element | Result |
|---|---|
| Header, sidebar width, navigation item and group label, page heading | Match (the sidebar background is painted by a child element; same appearance) |
| Buttons, search input, dialog input, field label | Match |
| Dialog width, radius, background, shadow, title | Match |
| Card radius, colours, shadow, padding | Match |
| Table header cell, row height, row menu button | Match |
| Status badge | Match; "full" radius expressed differently, same shape |

Table body cell padding and the phone record list were compared by eye only.

## 4. Typography

Resolved by the owner on 2026-11-29: 12px and 11px secondary text uses a 20px line, with 16px exceptions for the tooltip and the header user name and role ([typography](../design/foundations/typography.md)). The change made sortable table headers 42.5px instead of 40.5px; fixed in the closure and measured as matching.

## 5. Deviations recorded at approval

The owner inspected the running application and showcase and approved the visual result on 2026-11-29 ([approval](../design/DESIGN_APPROVAL_STATUS.md#owner-approval-of-the-stage-03b-implementation-2026-11-29)). No item below was decided individually; V16 is visible only with a coarse pointer.

| # | Deviation | Reason |
|---|---|---|
| V2 | Checkbox and radio are Radix components (select is now native) | Approved library approach |
| V3 | Product pages show "Not available yet"; shell footer reads "Educational project …"; breadcrumbs show real routes | No business pages |
| V4 | Menus and tooltips use a higher layer than the dropdown token | They may open inside a dialog |
| V5 | Tooltip fade 220ms, prototype 150ms | Implementation choice |
| V6 | No tooltip on the dialog close button | It would take the first Escape |
| V7 | Error summary entries are links; CUS-D1 shows plain lines (DS-03 shows links) | Keyboard access |
| V8 | Confirmation dialogs close on an outside click while idle | Consistency |
| V9 | Date filter chips read "From: …" and "To: …" | Not defined by the design |
| V10 | Password field, switch, account picker, charts, permission matrix absent | Later stages |
| V11 | First column is a row header, medium weight | Accessibility; matches prototype `tbody th` |
| V12 | System wording written during implementation ([final closure §4](STAGE_03B_FINAL_CLOSURE.md#4-implemented-and-fixed-in-the-closure)) | Owner decision on professional wording; review |
| V13 | Drawer close button shows no ring when opened by pointer | Browser focus-visible behaviour |
| V14 | The record-list "Sort by" and "Direction" control has no prototype counterpart | Requested by the owner on 2026-11-29; part of the approved DataTable |
| V15 | The sort control also shows over empty and error states | Keeps focus |
| V16 | With a coarse pointer a sortable header row is about 60px (44px target); the prototype has no coarse-pointer rule for it. Computed from the styles, not measured | Target size |

V1 (line height) and the missing sort control of the earlier report are resolved.

## 6. Mismatches fixed during Stage 03B

Collapsed-sidebar group lines; phone record title overlap at 320; navigation group label line height; select options looking disabled while a placeholder showed; stretched disabled search field; sortable header height.
