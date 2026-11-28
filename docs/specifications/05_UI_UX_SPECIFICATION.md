# 05 — UI/UX Specification

Status: **APPROVED** direction; items citing an OI marked PROPOSED in the register are **PROPOSED**. Nothing is implemented. Visual tokens are in [04](04_DESIGN_SYSTEM.md); endpoints in [10](10_API_CONTRACTS.md).

Permission gates are a usability feature. The server enforces every rule independently.

Page wireframes and high-fidelity designs are produced in Stage 03 and kept in [`docs/design/`](../design/README.md). The Stage 01 development landing page and its not-found and error pages are temporary and are not part of this design.

## 1. Application shell

Dark sidebar, light content area, header with breadcrumbs and user menu, page header with title and primary actions. The user menu (every authenticated employee, G11) contains **My profile**, **Change password**, and **Sign out**. The shell shows the bank name from settings; until API-48 is delivered in Stage 10 it shows the product name.

## 2. Navigation

| Group | Item | Route | Visible with |
|---|---|---|---|
| Workspace | Overview | `/` | `dashboard.view` |
| Workspace | Customers | `/customers` | `customers.view` |
| Workspace | Accounts | `/accounts` | `accounts.view` |
| Workspace | Transactions | `/transactions` | `transactions.view` |
| Administration | Employees | `/employees` | `employees.view` |
| Administration | Roles & Permissions | `/roles` | `roles.view` |
| System | Reports | `/reports` | `reports.view` |
| System | Audit Logs | `/audit-logs` | `auditLogs.view` |
| System | Settings | `/settings` | `settings.manage` |

Empty groups are hidden. An employee without `dashboard.view` lands on the first permitted item, otherwise `/profile`.

### Default role visibility

| Item | Admin | Manager | Teller | CSO | Auditor |
|---|:-:|:-:|:-:|:-:|:-:|
| Overview, Customers, Accounts, Transactions | ✓ | ✓ | ✓ | ✓ | ✓ |
| Employees | ✓ | ✓ | | | |
| Roles & Permissions | ✓ | | | | |
| Reports, Audit Logs | ✓ | ✓ | | | ✓ |
| Settings | ✓ | | | | |

## 3. Page inventory

| Page | Route | Access | Stage |
|---|---|---|---|
| Login | `/login` | Public | 04 |
| Forgot password | `/forgot-password` | Public | 04 |
| Reset password / activate | `/reset-password` | Public with token | 04 |
| Dashboard | `/` | `dashboard.view` | 09 |
| Customers | `/customers` | `customers.view` | 06 |
| Customer profile | `/customers/:id` | `customers.view` | 06 |
| Accounts | `/accounts` | `accounts.view` | 07 |
| Account details | `/accounts/:id` | `accounts.view` | 07 |
| Transactions | `/transactions` | `transactions.view` | 08 |
| Employees | `/employees` | `employees.view` | 05 |
| Roles & Permissions | `/roles` | `roles.view` | 05 |
| Reports | `/reports` | `reports.view` | 09 |
| Audit Logs | `/audit-logs` | `auditLogs.view` | 10 |
| Settings | `/settings` | `settings.manage` | 10 |
| My profile and password | `/profile` | Any active employee | 10 |
| Access denied | `/403` | Authenticated | 03 |
| Not found | `*` | Any | 03 |

## 4. Page layouts

**Login.** Centered card: email, password with show/hide, Remember Me, forgot-password link. Errors are generic. No self-registration.

**Reset password / activate.** New password and confirmation, policy hints including the byte-limit message, generic invalid-or-expired state with a link to request another. The token is read from the URL fragment, removed from the address bar immediately, and sent only in the request body.

**Forgot password.** Centered card with an email field; after submission it always shows the same neutral confirmation and a link back to sign-in.

**Access denied.** Short explanation and a link to the first permitted page. **Not found.** Short explanation and the same link.

**Dashboard.** Stat cards (total customer balances, customer count, active accounts, today's activity), activity chart with 7/30/90-day range, recent transactions, quick actions. Each element follows BR-RPT-05; unauthorized elements are absent and the grid reflows.

**Customers.** Search, status filter, table (number, name, national ID masked per OI-10, phone, status, created). Create and edit dialogs. Status change through a confirmation dialog that offers only allowed transitions and explains blocked ones (open accounts). Row opens the profile.

**Customer profile.** Header with name, number, status, actions. Sections: personal information; linked accounts (`accounts.view`); transaction history (`transactions.view` and `customers.view`); activity history (`auditLogs.view`, G12). Sections without permission are omitted and their requests are not sent.

**Accounts.** Table (account number, customer when permitted, type, balance, status). Open-account dialog (needs `accounts.create` and `customers.view` to search customers). Freeze, unfreeze, and close confirmations; close explains the active and zero-balance requirement. Details page shows balance, status, and history (`transactions.view`).

**Transactions.** Table (number, type, source, destination, amount, employee, date), type and date filters, details dialog. Deposit, withdrawal, and transfer actions appear only with the matching permission **and** `accounts.view`, which account selection needs.

**Employees.** Table (number, name, email, role, status including awaiting activation). Create dialog only with both `employees.create` and `employees.assignRole` (G1), role options from the assignable mode (G13). Edit, activate/deactivate, and role change appear only when the target is within the actor's authority (the server returns `allowedActions`).

**Roles & Permissions.** Role list with assigned counts, details, create/edit dialog (800px) with permissions grouped by module. Permissions the actor does not hold are disabled with an explanation. The protected role is read-only (OI-04). Delete is disabled for assigned roles.

**Reports.** Tabs: financial, customers, accounts, employee activity. Date range interpreted in Asia/Jerusalem, labelled as such. Volume and balances are labelled distinctly.

**Audit Logs.** Read-only table with entity, action, employee, and date filters; safe change summaries in a details panel.

**Settings.** Bank name (editable); currency and timezone shown read-only. No General Preferences.

**My profile.** Edit first name, last name, phone. Email, employee number, role, status are read-only. Change password with current password; success signs the employee out.

## 5. Tables and filters

Server-side pagination (20 default, 100 maximum), filtering, and sorting. Search debounced about 300ms. Search, filters, sort, and page live in URL search parameters, except customer search text, which may contain personal data and stays in component state. Changing a filter returns to page 1. Filter changes keep previous rows visibly marked as updating rather than flashing empty.

## 6. Modal First

Create and edit use dialogs; complex information uses pages. Dialogs trap focus, label their title and description, close on Escape, and return focus to the trigger. Closing a dirty form asks for confirmation (unsaved-change protection). While submitting, the submit control is disabled and Escape or overlay click does not discard the request. On mobile, dialogs fit the viewport with scrollable content and a reachable footer.

## 7. Financial review flow

```mermaid
stateDiagram-v2
  [*] --> Entry
  Entry --> Review: valid input
  Review --> Entry: back (key discarded if data changes)
  Review --> Submitting: confirm (one Idempotency-Key)
  Submitting --> Success: 201 or replayed result
  Submitting --> Rejected: business error while no attempt is unresolved
  Submitting --> Unknown: network error, timeout, 5xx
  Unknown --> Submitting: retry with the SAME key
  Unknown --> Success: transaction returned for the same key
  Rejected --> Entry: new key on next confirmation
  Success --> [*]
```

- Amounts are typed as decimal ILS and converted to agorot by string parsing, never floating-point arithmetic; more than two decimals is rejected.
- Review shows operation, account number(s), customer name(s) when permitted, formatted amount, and description. It never presents a predicted balance as a result.
- One key is created per reviewed payload and kept until a definitive outcome. In the Unknown state the dialog explains that the outcome is uncertain, offers retry with the same key, and links to transaction history for information. It never silently creates a new key. If the durable write of the entry cannot be confirmed, the request is not sent.
- Once an attempt is unresolved, only a transaction returned by the server for the same key resolves it (BR-IDM-07). `CONCURRENT_MODIFICATION`, `RATE_LIMITED`, 401, 403, or any other error on a retry keeps the same key. A history check resolves nothing, and no action abandons or completes the entry by hand.
- The key, payload, and employee ID are stored for the browser tab session **before the first request is sent**. Any stored entry without a definitive result is unresolved, including after a reload or crash during that first request.
- A stored entry is bound to its employee. It is never shown or submitted under another identity, and it is kept, hidden, until that employee resolves it; sign-out, identity change, and the cache clearing in §8 do not remove it.
- Elapsed time, absence from history, a similar historical record, a reload, a closed tab, sign-out, or session interruption never authorize a new key or a replacement operation (BR-IDM-08). Two minutes after the last attempt the guidance escalates; nothing else changes (OI-24).
- The tab-session store does not survive closing the tab, and the approved API cannot recover the key afterwards. This is a **known gap, not an accepted release of the operation**: it must be settled before Stage 08 ([ADR-014](../decisions/ADR-014-server-side-financial-recovery.md), **PROPOSED**). The interface warns that closing the tab cancels nothing.
- Duplicate submission is prevented in the UI; safety does not depend on it.

Amended on 2026-11-28 by the owner's financial safety instruction: the abandonment path and resolution by a history check were removed.

## 8. Interaction states

| State | Treatment |
|---|---|
| Loading | Skeletons matching final layout; no spinner-only pages |
| Empty | Explanation and, when permitted, the primary action; filtered-empty differs from no-data |
| Error | ErrorState with retry and request ID |
| Permission denied | 403 page for routes; hidden sections inside pages |
| Disabled | Visible reason where not obvious |
| Validation | Inline messages linked to fields, focus moved to the first error |
| Success | Toast and updated data through query invalidation |
| Session expired | One redirect to login preserving the intended route; no refresh loop |
| Uncertain non-financial save | On `TRANSACTION_OUTCOME_UNKNOWN`, refetch and verify before offering to resubmit |

On a 403 from an action, the client reloads current permissions so the interface catches up with role changes. All user-specific caches are cleared on sign-out or identity change.

## 9. Responsive behavior and keyboard

Desktop full sidebar; tablet collapsible icon sidebar; mobile drawer. All functions are keyboard operable: skip-to-content link, logical tab order, menus and dialogs following Radix keyboard patterns, sortable headers as buttons, row actions reachable without a pointer.

The interface language is English with left-to-right layout (PROPOSED; localization is not in scope).
