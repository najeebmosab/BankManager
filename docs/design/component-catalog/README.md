# Component catalog

Status: visual design **APPROVED** on 2026-11-28; no production component exists. Live previews: [Design Studio](../prototype/index.html), screens `DS-01` to `DS-06`; captures in [screenshots](../screenshots/). Reference implementation: `prototype/js/ui.js`, `js/shell.js`, `css/components.css`, `css/shell.css`.

| Catalog | Components |
|---|---|
| [Application shell](application-shell.md) | AppLayout, AppSidebar, AppHeader, Breadcrumbs, UserMenu, NavigationDrawer, AuthLayout, PageHeader |
| [Actions and navigation](actions-and-navigation.md) | Button, IconButton, Link, Menu, Tabs, Pagination, QuickActions, PermissionGate |
| [Forms and selection](forms-and-selection.md) | FormField and its inputs, AccountPicker, DateRange, Checkbox, RadioGroup, Switch, ErrorSummary, FilterBar, PermissionMatrix |
| [Data display](data-display.md) | DataTable, StatCard, Card, DescriptionList, StatusBadge, Charts, Money |
| [Feedback and overlays](feedback-and-overlays.md) | Alert, Toast, EmptyState, ErrorState, LoadingSkeleton, FormDialog, ConfirmDialog |
| [Financial and audit](financial-and-audit.md) | Steps, ReviewSummary, ChangeDiff, SubjectSummary |

Where each component is used: [usage](USAGE.md). Production mapping and order of work: [component implementation matrix](../handoff/COMPONENT_IMPLEMENTATION_MATRIX.md).

## States shared by every interactive component

| State | Treatment |
|---|---|
| Default | Token colors of the variant |
| Hover | Background step or underline; pointer cursor |
| Focus | 2px `focus-ring`, 2px offset; lilac on dark surfaces |
| Active | Darker step, 1px press on buttons |
| Disabled | Neutral fill, muted text, not-allowed cursor; reason in text when not obvious |
| Loading | Spinner and progress wording, `aria-busy`, second activation ignored |
| Validation | Inputs only: error border, icon and message, `aria-invalid` |

"Not applicable" below means the component has no such state.
