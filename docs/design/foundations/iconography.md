# Iconography

Status: **APPROVED** library (Lucide only); usage mapping **APPROVED** (visual design, 2026-11-28).

Source: `lucide-static` 1.82.0 (ISC, licence in `prototype/vendor/lucide`); the used subset is in `prototype/js/icons.js`. The production client would use `lucide-react`, whose installation needs dependency approval.

| Size | Use |
|---|---|
| 14px | Inside badges |
| 16px | Inline with text, buttons, table sort |
| 20px | Navigation, icon buttons, alerts |
| 40px | Empty and error states, success mark |

Stroke 1.75 at a 24px view box, `currentColor`, round caps. Decorative icons are `aria-hidden`; icon-only buttons have an accessible name and a tooltip.

| Meaning | Icon |
|---|---|
| Overview, Customers, Accounts, Transactions | layout-dashboard, users, wallet, arrow-left-right |
| Employees, Roles, Reports, Audit, Settings | briefcase, shield-check, chart-column, scroll-text, settings |
| Add, edit, delete, copy, search, filter | plus, pencil, trash-2, copy, search, filter |
| Freeze, unfreeze | snowflake, sun |
| Warning, error, information, success | triangle-alert, circle-alert, info, circle-check |
| Loading | loader-circle (rotating; static with reduced motion) |

One meaning per icon; an icon never replaces the word of a status or a destructive action.
