# Navigation

Status: groups, items, and permission rules **APPROVED**; presentation **APPROVED** (visual design, 2026-11-28).

## Structure and visibility

| Group | Item | Permission | Admin | Manager | Teller | CSO | Auditor |
|---|---|---|:-:|:-:|:-:|:-:|:-:|
| Workspace | Overview | `dashboard.view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| Workspace | Customers | `customers.view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| Workspace | Accounts | `accounts.view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| Workspace | Transactions | `transactions.view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| Administration | Employees | `employees.view` | ✓ | ✓ | | | |
| Administration | Roles & Permissions | `roles.view` | ✓ | | | | |
| System | Reports | `reports.view` | ✓ | ✓ | | | ✓ |
| System | Audit Logs | `auditLogs.view` | ✓ | ✓ | | | ✓ |
| System | Settings | `settings.manage` | ✓ | | | | |

Navigation is computed from permission keys, never role names. Empty groups disappear. Landing page: the first permitted item, otherwise the profile.

## Surfaces

| Width | Navigation |
|---|---|
| Below 768px | Header menu button opens a drawer with the same groups; the header shows the bank name |
| 768–1023px | Icon rail; item names as tooltips and accessible names |
| 1024px and above | Full sidebar; collapsible, remembered for the tab session |

## Context

- Breadcrumbs from 768px: section, record, subview. The last entry is the current page and is not a link.
- Detail pages carry a back link in the page header, which replaces breadcrumbs on phones.
- Back goes to the parent list with its filters; browser Back does the same.
- Active item: lilac bar, darker background, `aria-current="page"`; detail pages keep their section active.
- User menu: name, email, role, My profile, Change password, Sign out.
