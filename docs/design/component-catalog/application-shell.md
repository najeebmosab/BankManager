# Application shell

## AppLayout, AppSidebar, AppHeader, NavigationDrawer

| Aspect | Specification |
|---|---|
| Anatomy | Skip link; sidebar (brand, grouped navigation, collapse button); header (menu button or breadcrumbs, user menu); main with page container |
| Variants | Expanded 248px, collapsed or tablet rail 72px, phone drawer |
| Tokens | `sidebar`, `sidebar-hover`, `sidebar-text`, `sidebar-muted`, `sidebar-accent`, `layout-*`, `z-header`, `z-sidebar`, `duration-sidebar` |
| States | Item: default, hover, focus, current (`aria-current`, lilac bar). Loading: product name until settings load. Disabled and validation: not applicable |
| Accessibility | `aside` and `nav` landmarks, group lists named by their label, item names kept for assistive technology in the rail |
| Keyboard | Skip link first; Tab through items; drawer traps focus, Escape closes and returns focus |
| Responsive | Below 768 drawer; 768–1023 rail; 1024 and above collapsible sidebar; rail scrolls under 640px height |
| Use | Every authenticated page |
| Do not | Show items without permission; add badges or counters; place page actions in the header |
| Implementation | `AppLayout`, `AppSidebar`, `AppHeader` in the client shell; Radix Dialog (Sheet) for the drawer, Tooltip for the rail |

## Breadcrumbs, PageHeader

| Aspect | Specification |
|---|---|
| Anatomy | Breadcrumb list; header with optional back link, `h1`, status badges, subtitle, actions |
| Variants | List page, detail page, form page |
| Tokens | `font-size-3xl` and `2xl`, `text-muted`, `space-*` |
| States | Links only |
| Accessibility | `nav` named Breadcrumb, `aria-current="page"`; the `h1` receives focus after navigation |
| Responsive | Breadcrumbs from 768; actions wrap and fill rows below 480 |
| Do not | Use more than one primary action; truncate the title of a record |
| Implementation | `PageHeader`, `Breadcrumbs` |

## UserMenu

| Aspect | Specification |
|---|---|
| Anatomy | Avatar initials, name and role (from 640), chevron; menu with identity block, My profile, Change password, Sign out |
| Accessibility | Trigger named with the employee name; `aria-expanded` |
| Keyboard | Enter or Space opens on the first item; arrows, Home, End, Escape |
| Do not | Add preferences or other items not approved |
| Implementation | Radix DropdownMenu |

## AuthLayout

| Aspect | Specification |
|---|---|
| Anatomy | Brand panel (from 1024) and centered card of at most 400px |
| Responsive | Single column below 1024 with brand above the card |
| Do not | Add registration, social sign-in, or marketing content |
| Implementation | Public route layout |
