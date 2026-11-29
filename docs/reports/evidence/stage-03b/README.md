# Stage 03B evidence

All images are synthetic data. Each image is labelled with its source: `<ID>/…` is an approved capture from `docs/design/screenshots/`; `<size>/…` is a React capture; `shots/…` is from the visible-window keyboard walk.

## `final/` — final code (2026-11-29)

The permanent record of the implementation the owner visually approved on 2026-11-29. The binding design references remain under `docs/design/`.

| File | Content |
|---|---|
| `01-shell-desktop.jpg` | Expanded and collapsed sidebar against SHL-01, SHL-02 |
| `02-shell-phone-system.jpg` | Phone shell, drawer, 403, 404 |
| `03-tablet-rail-wide.jpg` | React only: 768, 1920, 2560 |
| `04-typography-forms-data.jpg` | Forms and data display against DS-03, DS-04 (reduced scale) |
| `05-dialogs.jpg` | Dialog default, errors, submitting against CUS-D1 |
| `06-tables.jpg` | Desktop table against CUS-01 |
| `07-record-list-sorting.jpg` | Phone record list and sort control, including empty and error states |
| `08-feedback.jpg` | Alerts, banners, toasts against SHL-05 |
| `09-menus-select.jpg` | Menus, tooltip, open native select, short-height dialog |
| `visual-measurements.json` | Computed styles, prototype and React, 1440 and 390 |
| `axe-summary.json` | Summary of the final axe run |
| `keyboard-walk.json` | Scripted keyboard walk in a visible Edge window |

## This folder — **pre-closure, historical**

The six sheets `01`–`06` and `visual-measurements.json` outside `final/` show the application before the closure changes. They are kept as a record and do not describe the final code.

## Local only (ignored by Git)

`test-results/ui-captures/` (194 captures) and `test-results/ui-reports/closure/` (batch logs and JSON; `before-review-fixes/` holds the earlier round). Archive of earlier states: `.local/stage-03b-closure-evidence.zip`.
