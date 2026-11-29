# Forms and selection

## FormField (text, number, date, tel, email)

| Aspect | Specification |
|---|---|
| Anatomy | Label, optional marker, control, hint, error |
| Sizes | 40px; 44px with 16px text on touch |
| Tokens | `c-input-*`, `danger-text`, `text-muted` |
| States | default, hover, focus, disabled, read-only, invalid; loading not applicable |
| Accessibility | `label for`; hint and error in `aria-describedby`; `aria-invalid` |
| Responsive | Fills its grid cell; grids add columns from 224px per field |
| Do not | Use placeholder as the label; validate before submit |
| Implementation | shadcn `Form`, `Input`, `Label` with Zod |

## PasswordInput

Show and hide button with `aria-pressed`; `autocomplete` `current-password` or `new-password`; paste allowed; policy hint states 15 characters and the 72-byte limit; no strength meter and no composition rules.

## MoneyInput

| Aspect | Specification |
|---|---|
| Anatomy | ₪ prefix, right-aligned 20px tabular input, ILS suffix |
| Behaviour | Text input with decimal keypad; accepts digits, grouping commas, at most two decimals; converted to agorot from the string |
| Do not | Use `type="number"`; reformat while typing; accept a sign or exponent |
| Implementation | Custom input; shared parser with unit tests |

## TextArea, Select, SearchInput

Select is a native control in the prototype and in production (`SelectInput`, owner decision of 2026-11-29): the platform draws the open list and nothing on the page is hidden or trapped. An empty value means nothing is selected; a value that no option has also shows nothing, and the form keeps the value, so a schema that depends on membership must check it. A custom list needs a case that a native control cannot serve, and owner approval. Search is labelled, limited to 100 characters, debounced about 300ms; customer search text stays out of the URL.

## AccountPicker (combobox role)

| Aspect | Specification |
|---|---|
| Anatomy | Search by account number; radio list of results with number, owner (with `customers.view`), type, balance, status |
| States | selected, disabled with reason (frozen or closed account; customer status is not in API-16, so the server decides it, Q-01), no match, loading, invalid |
| Accessibility | `fieldset` with legend; each option a radio; "no match" announced |
| Keyboard | Tab to search, Tab to the group, arrows between options |
| Responsive | Balance and status move under the number in narrow dialogs; the list scrolls at 224px |
| Data | API-16; at most one page of results, with the search refining it |
| Implementation | Radix RadioGroup plus query; a Combobox is acceptable if the same information is shown |

The customer picker in "Open account" (`ACC-D1`) is a search field with a native select of the matches.

## DateRange

Two native date inputs, From and To, interpreted as Asia/Jerusalem business dates, inclusive; From not after To; reports at most 366 days. A custom calendar is not introduced. The native control types dates in the browser's locale order (for example month/day/year); displayed dates always read like "27 Nov 2026".

## Checkbox, RadioGroup, Switch

Native inputs with `accent-color` in the prototype, Radix in production. Radio cards for two or three explained choices. Switch is catalogued but has **no approved product use**.

## ErrorSummary

Shown for two or more problems at the top of the form, `role="alert"`, links move focus to fields.

## FilterBar

Search, selects, date range; active filter chips with remove and Clear all; "updating" line; below 768 the selects sit behind a Filters button that shows the number of active filters.

## PermissionMatrix

Permissions grouped by module in cards that reflow from one to several columns. Permissions the actor lacks are disabled with an explanation; the protected role is read-only. Implementation: checkboxes in `fieldset` per module.
