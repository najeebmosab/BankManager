# Data display

## DataTable

| Aspect | Specification |
|---|---|
| Anatomy | Caption (hidden), header row, rows, row link in the first column, optional row menu, pagination below |
| Variants | Table; record list under 40rem of container width |
| Tokens | `c-table-*`, `size-row-height`, `border-subtle`, `primary-soft` hover |
| Sorting | Header buttons only for allowlisted fields; `aria-sort`; server side. Under 40rem the record list has "Sort by" and "Direction" selects using the same sort state and address (owner decision of 2026-11-29); they stay mounted in loading, empty, error, and updating states |
| Search and filtering | FilterBar above; server side; filter change returns to page 1 |
| Selection | None approved |
| Sticky header | No (see responsive rules) |
| Alignment | Text left; money and counts right, tabular |
| Long values | Wrap by default; clipped cells carry the full value in `title` and in the detail view |
| States | loading (skeleton), updating, empty, no results, error |
| Accessibility | Native table; scroll region named and focusable; list variant is a list of labelled values |
| Responsive | Priority 2 hidden under 62rem, priority 3 under 80rem; nothing is lost in the list variant |
| Do not | Hide the amount, status, or identifier; sort on the client |
| Implementation | shadcn `Table`; one column definition rendering both variants |

## StatCard

Label with icon, value in tabular figures sized by card width, optional caption stating the period or "as of now". Omitted entirely without permission. No trend arrows (no approved data).

## Card, DescriptionList, SubjectSummary

Cards group one subject and have a title when they are a region. Description lists use two or more columns, or one with right-aligned values in reviews. Empty values show an em dash.

## StatusBadge

Icon plus word in the tone of the [status mapping](../foundations/colors.md#financial-status-mapping). Not interactive.

## Charts

| Aspect | Specification |
|---|---|
| Types | Grouped bars for daily activity; proportion bar with list for distributions |
| Distinction | Solid, hatched, outlined fills plus legend |
| Accessibility | Graphic hidden from assistive technology; "View as table" holds the values |
| Responsive | Bars flex; about seven axis labels; 90 days become thin bars with the table for exact values |
| Do not | Use pie or donut charts; animate values that could be read as final |
| Implementation | Recharts or CSS bars; adding a library needs approval |

## Money and CopyableValue

`formatMoney` from integer agorot; never wraps inside a table cell; large review amounts may wrap. Identifiers offer a copy button.
