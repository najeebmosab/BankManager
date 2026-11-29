# Component implementation matrix

Status: component design **APPROVED** visually (2026-11-28). Stage 03B implemented the rows marked Built; the owner **visually approved** the shell, shared components, and DataTable on 2026-11-29 ([approval](../DESIGN_APPROVAL_STATUS.md#owner-approval-of-the-stage-03b-implementation-2026-11-29); paths are under `client/src/`; [report](../../reports/STAGE_03B_REPORT.md), [deviations](../../reports/STAGE_03B_VISUAL_COMPARISON.md#5-deviations-recorded-at-approval)). Rows marked Partial or Not built are not covered. Package approval for 03B: [dependency report](../../reports/STAGE_03B_DEPENDENCY_REPORT.md). Packages for later stages still need approval.

| Component | Foundation | Stage first needed | Prototype source | Implementation (2026-11-29) |
|---|---|---|---|---|
| Tokens in Tailwind | Tailwind CSS 4 theme variables | 03B | `tokens/design-tokens.css` | Built: `styles/`, token test |
| AppLayout, Sidebar, Header, Drawer, Breadcrumbs | Radix Dialog, Tooltip | 03B | `js/shell.js` | Built: `layouts/`, `app/` |
| UserMenu, row Menu | Radix DropdownMenu | 03B | `ui.menu` | Built: `layouts/UserMenu`, `ui/dropdown-menu` (non-modal) |
| Button, IconButton, Link | shadcn Button; React Router | 03B | `ui.button` | Built: `components/ui/` |
| FormField, inputs, Checkbox, Radio, Select | shadcn Form with Zod; native select | 03B | `ui.field` | Built: `components/forms/`, `components/ui/` (React Hook Form, Zod); Select is native |
| PasswordInput, ErrorSummary, AuthLayout | shadcn | 04 | auth screens | Partial: ErrorSummary built; the others in 04 |
| Alert, Toast, EmptyState, ErrorState, Skeleton | shadcn; Sonner or Radix Toast | 03B | `ui.alert` | Built: `components/ui/`, `components/feedback/` (Radix Toast) |
| DataTable, Pagination, FilterBar | shadcn Table; TanStack Query | 03B base; data in 05 | `ui.table` | Built: `components/data-table/` (TanStack Table) with record-list sorting; synthetic data only |
| FormDialog, ConfirmDialog, unsaved changes | Radix Dialog, AlertDialog | 03B | `js/app.js` | Built: `components/dialogs/`, `forms/UnsavedChangesGuard` |
| PermissionMatrix | Checkbox groups | 05 | `roles.js` | Not built |
| StatusBadge, DescriptionList, Card, Tabs | shadcn; Radix Tabs where not navigation | 03B | `ui.status` | Built: `components/ui/`, `components/data-display/` |
| AccountPicker | Radix RadioGroup | 07–08 | `transactions.js` | Not built |
| MoneyInput, Money, ReviewSummary, Steps | Custom with tests | 08 | `ui.review` | Partial: MoneyInput, Money, presentational ReviewSummary; Steps in 08 |
| StatCard, charts, DateRange | Custom or approved chart library | 09 | `ui.barChart` | Partial: StatCard and DateRange built; charts not built |
| ChangeDiff | Custom | 10 | `ui.diff` | Not built |
