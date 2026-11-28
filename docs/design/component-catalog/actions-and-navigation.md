# Actions and navigation

## Button

| Aspect | Specification |
|---|---|
| Anatomy | Optional 16px icon, label |
| Variants | primary, secondary, ghost, destructive |
| Sizes | md 40px, sm 32px; 44px on coarse pointers; block |
| Tokens | `c-button-*`, `primary*`, `danger*`, `control-border` |
| States | All shared states; loading keeps the width as far as the label allows and announces progress |
| Accessibility | Native `button`; label states the action; icon hidden |
| Keyboard | Enter, Space |
| Responsive | Fills the row in phone headers and dialog footers |
| Use | "Open account"; "Withdraw ₪250.00" |
| Do not | Use "OK" or "Yes" for a consequential action; put two primary buttons together |
| Implementation | shadcn `Button` with these variants and tokens |

## IconButton and Tooltip

| Aspect | Specification |
|---|---|
| Sizes | 40px, small 32px, 44px on touch |
| Accessibility | `aria-label` required; tooltip on hover and keyboard focus, never the only source of information |
| Do not | Use for the main action of a page or any destructive action |
| Implementation | shadcn `Button` icon size with Radix Tooltip |

## Link

| Aspect | Specification |
|---|---|
| Variants | Inline, back link, row link |
| Rules | Navigation is a link, an action is a button; row links name the record |
| Implementation | React Router `Link` |

## Menu (row actions)

| Aspect | Specification |
|---|---|
| Anatomy | Icon trigger; items with icon and label; destructive item in danger tone |
| Rules | Only permitted actions; no trigger when none remain |
| Keyboard | As UserMenu |
| Do not | Hide the only way to open a record inside a menu |
| Implementation | Radix DropdownMenu |

## Tabs

| Aspect | Specification |
|---|---|
| Variants | Link tabs that change the address, optional count |
| Accessibility | `nav` with `aria-current="page"`. If implemented as ARIA tabs without navigation, follow the Radix Tabs keyboard pattern instead |
| Responsive | Wrap to further lines; never scroll horizontally out of sight |
| Do not | Show a tab the user may not open |

## Pagination

| Aspect | Specification |
|---|---|
| Anatomy | Range text, rows per page (20, 50, 100), previous, page of pages, next |
| States | Previous and next disabled at the ends; updating handled by the list |
| Accessibility | `nav` named Pagination |
| Responsive | Wraps |
| Implementation | Server parameters `page`, `pageSize` |

## QuickActions, PermissionGate

Quick actions are buttons filtered by permission (BR-RPT-05). `PermissionGate` renders nothing without the permission; it is a usability aid, never a security control.
