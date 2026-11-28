# Component implementation matrix

Status: component design **APPROVED** visually (2026-11-28); foundations and packages are **PROPOSED**. Nothing is implemented. Adding any listed package needs dependency approval.

| Component | Foundation | Stage first needed | Prototype source |
|---|---|---|---|
| Tokens in Tailwind | Tailwind CSS 4 theme variables | 03B | `tokens/design-tokens.css` |
| AppLayout, Sidebar, Header, Drawer, Breadcrumbs | Radix Dialog, Tooltip | 03B | `js/shell.js` |
| UserMenu, row Menu | Radix DropdownMenu | 03B | `ui.menu` |
| Button, IconButton, Link | shadcn Button; React Router | 03B | `ui.button` |
| FormField, inputs, Checkbox, Radio, Select | shadcn Form with Zod | 03B | `ui.field` |
| PasswordInput, ErrorSummary, AuthLayout | shadcn | 04 | auth screens |
| Alert, Toast, EmptyState, ErrorState, Skeleton | shadcn; Sonner or Radix Toast | 03B | `ui.alert` |
| DataTable, Pagination, FilterBar | shadcn Table; TanStack Query | 03B base; data in 05 | `ui.table` |
| FormDialog, ConfirmDialog, unsaved changes | Radix Dialog, AlertDialog | 03B | `js/app.js` |
| PermissionMatrix | Checkbox groups | 05 | `roles.js` |
| StatusBadge, DescriptionList, Card, Tabs | shadcn; Radix Tabs where not navigation | 03B | `ui.status` |
| AccountPicker | Radix RadioGroup | 07–08 | `transactions.js` |
| MoneyInput, Money, ReviewSummary, Steps | Custom with tests | 08 | `ui.review` |
| StatCard, charts, DateRange | Custom or approved chart library | 09 | `ui.barChart` |
| ChangeDiff | Custom | 10 | `ui.diff` |
