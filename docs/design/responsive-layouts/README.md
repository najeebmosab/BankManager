# Responsive and adaptive behaviour

Status: **APPROVED** (visual design and breakpoints, 2026-11-28; OI-25). Coverage: 320 to 3840 CSS pixels and wider. Per-page behaviour is in each [page specification](../page-specifications/README.md); captures are in `captures/`; results are in the [test matrix](../quality/RESPONSIVE_TEST_MATRIX.md).

A CSS viewport is not the screen resolution: a 3840×2160 panel at 200% scaling presents 1920×1080 CSS pixels. All sizes here are CSS pixels.

## Bands

Bands describe coverage. Only the widths in **bold** change the layout through viewport media queries; the rest is fluid grid or container query.

| Band | Width | Shell | Content |
|---|---|---|---|
| Extra-small mobile | 320–374 | Drawer | One column; record lists; stacked actions |
| Mobile | 375–479 | Drawer | Same; page actions share rows below **480** |
| Large mobile | **480**–639 | Drawer | Form grids and stats may reach two columns |
| Small tablet | **640**–767 | Drawer | Dialogs center instead of sheets; user name in header; larger titles |
| Tablet | **768**–1023 | 72px icon rail, breadcrumbs, menu button for the labelled drawer | Filters inline; priority columns or record lists by container |
| Laptop | **1024**–1279 | 248px sidebar, collapsible | Columns return as space allows |
| Desktop | 1280–1535 | Sidebar | Dashboard splits 2:1 from a 68rem content width |
| Large desktop | 1536–1919 | Sidebar | All columns from an 80rem table |
| Full HD and QHD | 1920–2559 | Sidebar | Content capped at 1440px or 1792px, centered |
| UltraWide and 4K | **2560** (height 1200) and **3400** (height 1700) | Sidebar | Root font 112.5% and 125%; maxima scale with it |

## Rules

| Subject | Behaviour |
|---|---|
| Page width | Never stretched past the maximum; extra space becomes margin |
| Reading width | Text at most 68 characters; forms at most 40rem |
| Stat cards | As many columns as fit at 216px; value size follows card width |
| Tables | Container under 40rem: labelled record list with every column. Under 62rem: priority-2 columns hidden. Under 80rem: priority-3 hidden. Hidden values are in the detail view |
| Filters | Inline from 768px; behind a "Filters" disclosure below it; search always visible |
| Actions | Header actions wrap; below 480px they fill rows |
| Dialogs | Sheets or full screen below 640px; footer reachable; whole-dialog scroll at 420px height or less |
| Charts | Bars flex to width; axis labels thin out; under 28rem a series longer than 14 periods draws the last 7 and says so; the data table is always available and complete |
| Sticky | Header; sidebar full height. Table headers are not sticky: pages hold 20 rows by default and a second sticky layer would risk obscuring focus |
| Scrolling | The document scrolls; inner scroll only in dialog bodies, chart data table, and wide tables |
| Touch | 44px controls on coarse pointers; 16px input text |
| Landscape | Same rules by width; short heights scroll the rail and dialogs |

## Table behaviour per list

| List | Record title | Notes |
|---|---|---|
| Customers | Customer | National ID masked at every width |
| Accounts | Account number | Balance and status never hidden |
| Transactions | Transaction number | Amount, type, date never hidden |
| Employees | Employee | Status never hidden |
| Roles | Role name | Assigned count never hidden |
| Reports | Employee or date | Amount columns never hidden |
| Audit logs | Action | Time never hidden |

The exact column priorities of each list are in its page specification, which prevails over this summary.
