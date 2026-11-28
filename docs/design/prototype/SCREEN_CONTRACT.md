# Prototype screen contract

Every screen is defined once in `js/screens/*.js`. The definition drives the prototype, the
design manifest, the page specifications, and the wireframes, so it must be complete.

## Rules

1. Build only what specs 03, 05, 09, and 10 approve. No new feature, field, endpoint, or
   permission. Record an idea in your hand-back instead.
2. Use `BM.ui` components and the classes in `css/components.css`. No inline `style`
   attributes, no hex colors, no new visual language. If a missing style is unavoidable, add it
   to your own CSS file named in the task, using tokens only.
3. Escape every data value with `BM.esc` (the `ui` helpers already escape their text options;
   options ending in `Html` and `render()` results are trusted markup).
4. Classic script wrapped in an IIFE, starting with `/* global window */` (add other browser
   globals you use). Must pass `npx eslint` and `npx prettier --check`. No imports, no network.
5. Synthetic data only, from `BM.data`. Never invent real-looking personal data.
6. Gate actions with `ctx.can(...)`. An action the role cannot perform is absent, not disabled,
   except where spec 05 requires a disabled control with an explanation.
7. Icons: only names present in `js/icons.js`.

## Definition

```js
BM.screen({
  id: 'CUS-01',              // stable, given in your task
  name: 'Customer list',
  area: 'Customers',
  kind: 'page',              // page | dialog | state
  layout: 'app',             // app | auth | bare   (dialogs inherit their parent's)
  route: '/customers',       // dialogs: 'dialog on /customers'; states: where it appears
  parent: null,              // dialogs: id of the page underneath (required)
  nav: 'CUS-01',             // active navigation item
  breadcrumbs: [['Customers', 'CUS-01']],   // or (ctx) => [...]; last entry is the current page
  permissions: ['customers.view'],          // all required
  roles: undefined,                         // never; use permissions
  states: ['default', 'loading', 'empty'],  // first is the default; ?state= selects
  stateNotes: { loading: 'Skeleton rows', empty: '...' },  // one line for EVERY state
  width: undefined,          // 'wide' (table-heavy) or 'form'
  render(ctx) { return html; },             // pages and states
  dialog(ctx) { return { size: 'sm'|'md'|'lg', title, description, body, footer, alert, busy,
                         form: { success, successState, toast } }; },   // dialogs only
  onInput(control, current) {},             // optional live behaviour
  onSubmit(form, current) {},               // optional; return false to stop the default
  on: { actionName(element, current) {} },  // for [data-action="actionName"]
  spec: { ... see below },
  wire: { ... see below },
});
```

`ctx`: `{ state, params, roleKey, roleName, user, can, data, ui, screen }`.

## Behaviour provided by `app.js`

| Markup | Effect |
|---|---|
| `ui.button({go:'ID', goState, params})` / `ui.link` | Navigate. A dialog target opens over the current page |
| `ui.cancelButton()` | Close the dialog (asks first when the form is dirty) |
| `dialog.form` | The footer's `ui.submit()` validates, shows a busy state 900 ms, then goes to `success`/`successState` (or closes) and shows `toast` |
| `<form data-sim novalidate data-guard>` | Same simulation on a page; `data-guard` adds unsaved-change protection. Attributes `data-success`, `data-success-state`, `data-toast` |
| `ui.field({validate})` | `nationalId`, `email`, `phone`, `amount`, `pastDate`, `password`; also `required`, `min`, `max`, `match` |
| `ui.errorSummary()` | Place first in a long form |
| `data-require-one="message"` on a container | At least one checkbox inside must be checked |
| `[data-retry]`, `[data-clear-filter]`, `[data-sort]`, `[data-page]`, `[data-toast]`, `[data-action]`, `[data-copy]` | Simulated feedback or your hook |

## `ui` summary

`button, iconButton, link, menu, pageHeader, card, statCard, details, text, mono, money, copyable,
badge, status(kind, value), employeeStatus, alert, emptyState, errorState, skeleton, field,
checkbox, radioGroup, switchControl, errorSummary, formGrid, tabs, filterBar, dateRange, table,
pagination, listState, barChart, distribution, steps, review, diff, cancelButton, submit, subject,
icon`. Read `js/ui.js` for the exact options. Layout classes: `stack`, `stack--lg`, `row`,
`grid grid--stats|grid--2`, `split`, `split--even`, `form-actions`, `muted`, `cell`/`cell__meta`,
`clip` (add `title`), `permission-matrix`, `permission-group`, `quick-actions`, `center`.

Standard list page: `pageHeader` → `filterBar` → `ui.listState(ctx.state, …)` or
`table` + `pagination`. Page size 20; filters reset to page 1; filter changes keep rows with
`filterBar({updating:true})` (state `updating`).

## `spec` (used verbatim in the page specification; plain, concise English)

```js
spec: {
  purpose: 'One sentence.',
  entry: 'How the user gets here.',
  anatomy: ['ordered list of regions'],
  hierarchy: 'What the eye should read first, second, third.',
  layout: { desktop: '', tablet: '', mobile: '', wide: '' },   // wide = 1920px and above
  components: ['PageHeader', 'DataTable', 'StatusBadge'],
  data: ['DTO and fields used'],
  actions: ['Action — permission — result'],
  validation: ['rule'],             // [] when none
  interaction: ['behaviour, focus, keyboard, motion'],
  success: 'What success looks like (or "Not applicable: read-only").',
  a11y: ['page-specific accessibility requirement'],
  rules: ['BR-CUS-01'],
  api: ['API-09'],
  acceptance: ['testable implementation criterion'],
}
```

## `wire` (hand-authored low-fidelity blueprint, independent of the CSS)

`{ desktop: [blocks], mobile: [blocks] }`. A block is an array:

| Block | Meaning |
|---|---|
| `['header', 'Title', ['Primary action']]` | Page header |
| `['filters', ['Search', 'Status']]` | Filter bar |
| `['table', ['Col', 'Col'], rows]` | Table |
| `['cards', n]` | Stacked record cards (mobile list) |
| `['stats', ['Label', 'Label']]` | Stat cards |
| `['chart', 'Title']` | Chart |
| `['panel', 'Title', ['Field label', ...]]` | Card with labelled rows |
| `['columns', [blocks], [blocks]]` | Two columns (desktop only; ratio 2:1) |
| `['tabs', ['A', 'B']]` | Tabs |
| `['form', ['Label', ...], ['Cancel', 'Save']]` | Fields and actions |
| `['dialog', 'sm'|'md'|'lg', 'Title', [blocks], ['Cancel', 'Confirm']]` | Dialog over the page |
| `['alert', 'Text']` | Message banner |
| `['state', 'Title', ['Action']]` | Centered empty or error state |
| `['text', 'Line']` | Paragraph |
| `['steps', ['Entry', 'Review', 'Result']]` | Step indicator |
| `['auth', 'Title', [blocks]]` | Authentication card |

## Verify your work

`node docs/design/prototype/tools/smoke.mjs ID[,ID...]` renders the screens, every state, every
role, at 320 and 1440 px in installed Edge and reports script errors and horizontal overflow.
Options: `--shot <folder>` saves PNGs of each default state so you can look at them.

## Optional hook

`onMount(root, current)` runs after each render, for example to open the mobile drawer or a
menu so that the state can be previewed.

## Screen identifiers (fixed; link only to these)

| IDs | Screens | File |
|---|---|---|
| AUTH-01..05 | Sign in; Forgot password; Reset password; Account activation; Session expired | `auth-system.js` |
| SHL-01..05 | Shell with expanded sidebar; collapsed sidebar; navigation drawer; user menu; global feedback | `auth-system.js` |
| SYS-403, SYS-404, SYS-500, SYS-503, SYS-NET, SYS-LOAD, SYS-STATES | Forbidden; Not found; Unexpected error; Server unavailable; Network failure; Session restore loading; Shared state patterns | `auth-system.js` |
| DSH-01 | Overview | `dashboard.js` |
| CUS-01..05 | List; Profile (personal information); Profile accounts tab; Profile transactions tab; Profile activity tab | `customers.js` |
| CUS-D1..D5 | Add; Edit; Suspend; Reactivate; Deactivate (dialogs) | `customers.js` |
| ACC-01..04 | List; Details; Account transaction history; Unavailable-state explanations | `accounts.js` |
| ACC-D1..D4 | Open account; Freeze; Unfreeze; Close | `accounts.js` |
| TXN-01 | Transactions list | `transactions.js` |
| TXN-02 | Transaction details dialog (`params.id`) | `transactions.js` |
| TXN-D1..D3 | Deposit; Withdrawal; Transfer (`params.account` preselects) | `transactions.js` |
| TXN-03 | Unresolved transaction recovery | `transactions.js` |
| EMP-01, EMP-02 | List; Activation status | `employees.js` |
| EMP-D0..D5 | Details; Add; Edit; Assign role; Deactivate; Activate (dialogs) | `employees.js` |
| ROL-01..03 | List; Role details; Permission matrix | `roles.js` |
| ROL-D1..D3 | Create; Edit; Delete (dialogs) | `roles.js` |
| RPT-01..04 | Reports: financial; customers; accounts; employee activity | `reports-audit.js` |
| AUD-01, AUD-02 | Audit log list; Entry details with change comparison (dialog) | `reports-audit.js` |
| SET-01 | Bank settings | `settings-profile.js` |
| PRF-01, PRF-02 | My profile; Change password | `settings-profile.js` |

Detail screens read `ctx.params.id` and fall back to an item of `BM.data.example` (or the first
record). Link with `{ go: 'CUS-02', params: { id } }`.
