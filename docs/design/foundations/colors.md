# Colors

Status: **APPROVED**: identity (Midnight Indigo) and, on 2026-11-28, the accessible variants (OI-17).
Values: [design-tokens.json](../tokens/design-tokens.json) (authoritative).

## Architecture

| Layer | Example | Rule |
|---|---|---|
| Primitive | `--p-indigo-500` | Raw values. Components never use them. |
| Semantic | `--primary`, `--danger-text` | What a color means. The names of spec 04 are kept. |
| Component | `--c-button-primary-bg` | A decision of one component, pointing at a semantic token. |

## Approved palette

All twelve approved values are used unchanged.

## OI-17 resolution (approved 2026-11-28)

The approved `--success` (3.77:1 on white) and `--warning` (3.19:1) do not reach 4.5:1 for text. Resolution: keep them for icons, fills, and chart series (they pass the 3:1 non-text requirement on white) and use the variants below wherever they carry text.

| Variant | Value | Replaces | Use |
|---|---|---|---|
| `success-text` | `#047857` | `#059669` as text | Success text |
| `success-strong` | `#065F46` | — | Success alert body |
| `warning-text` | `#B45309` | `#D97706` as text | Warning text |
| `warning-strong` | `#92400E` | — | Warning badge and alert body |
| `danger-text` | `#B91C1C` | `#DC2626` on tints | Error text, destructive hover |
| `info-text` | `#1D4ED8` | `#2563EB` on tints | Information text |
| `primary-text` | `#4F46E5` | `#635BFF` as text on canvas | Links |
| `primary-active`, `primary-soft-text` | `#4338CA` | — | Pressed button, selected text |
| `control-border` | `#808A9D` | `#E5E7EB` on controls | Control boundaries (3:1) |
| `text-secondary` | `#475569` | — | Secondary text and table headers |

Values added by this design and not listed in spec 04 §2.3: `success-strong`, `warning-strong`, `danger-strong`, `text-secondary`, `primary-active`, the soft and border tints of the status colors, `sidebar-hover`, and `neutral-soft`.

### Findings made during design

- A sunken surface tone `#F3F4F8` was rejected: muted text reached only 4.33:1 on it. `surface-sunken` and `surface-hover` equal the canvas `#F8F9FC`.
- `--primary` `#635BFF` is used for button fills with white text (4.70:1) and decoration, never as text on canvas (4.46:1).

## Verified pairs

Computed by `prototype/tools/build-tokens.mjs` (WCAG relative luminance). The script exits with an error if a pair fails.

| Foreground | Background | Ratio | Required | Result | Use |
|---|---|---:|---:|---|---|
| `text` #111827 | `surface` #FFFFFF | 17.74 | 4.5 | PASS | Body text |
| `text` #111827 | `canvas` #F8F9FC | 16.85 | 4.5 | PASS | Body text on canvas |
| `text-secondary` #475569 | `surface` #FFFFFF | 7.58 | 4.5 | PASS | Secondary text |
| `text-secondary` #475569 | `surface-sunken` #F8F9FC | 7.20 | 4.5 | PASS | Table headers |
| `text-muted` #64748B | `surface` #FFFFFF | 4.76 | 4.5 | PASS | Muted text |
| `text-muted` #64748B | `canvas` #F8F9FC | 4.52 | 4.5 | PASS | Muted text on canvas |
| `text-muted` #64748B | `surface-sunken` #F8F9FC | 4.52 | 4.5 | PASS | Muted text on sunken surface |
| `text-on-soft` #475569 | `primary-soft` #EEECFF | 6.52 | 4.5 | PASS | Muted text on soft primary |
| `text-inverse` #FFFFFF | `primary` #635BFF | 4.70 | 4.5 | PASS | Primary button label |
| `text-inverse` #FFFFFF | `primary-hover` #4F46E5 | 6.29 | 4.5 | PASS | Primary button hover |
| `text-inverse` #FFFFFF | `primary-active` #4338CA | 7.90 | 4.5 | PASS | Primary button active |
| `text-inverse` #FFFFFF | `danger` #DC2626 | 4.83 | 4.5 | PASS | Destructive button label |
| `text-inverse` #FFFFFF | `danger-text` #B91C1C | 6.47 | 4.5 | PASS | Destructive button hover |
| `primary-text` #4F46E5 | `surface` #FFFFFF | 6.29 | 4.5 | PASS | Links |
| `primary-text` #4F46E5 | `canvas` #F8F9FC | 5.97 | 4.5 | PASS | Links on canvas |
| `primary-soft-text` #4338CA | `primary-soft` #EEECFF | 6.80 | 4.5 | PASS | Selected state text |
| `success-text` #047857 | `success-soft` #ECFDF5 | 5.21 | 4.5 | PASS | Success badge and alert |
| `success-text` #047857 | `surface` #FFFFFF | 5.48 | 4.5 | PASS | Credit amounts |
| `warning-text` #B45309 | `warning-soft` #FFFBEB | 4.84 | 4.5 | PASS | Warning badge and alert |
| `warning-strong` #92400E | `warning-soft` #FFFBEB | 6.84 | 4.5 | PASS | Warning alert body |
| `danger-text` #B91C1C | `danger-soft` #FEF2F2 | 5.91 | 4.5 | PASS | Error alert |
| `danger-text` #B91C1C | `surface` #FFFFFF | 6.47 | 4.5 | PASS | Field error text |
| `info-text` #1D4ED8 | `info-soft` #EFF6FF | 6.16 | 4.5 | PASS | Info badge and alert |
| `neutral-text` #475569 | `neutral-soft` #EDEFF4 | 6.59 | 4.5 | PASS | Neutral badge |
| `sidebar-text` #D1D5DB | `sidebar` #111827 | 12.04 | 4.5 | PASS | Navigation text |
| `sidebar-muted` #9CA3AF | `sidebar` #111827 | 6.99 | 4.5 | PASS | Navigation group labels |
| `sidebar-text-active` #FFFFFF | `sidebar-hover` #1F2937 | 14.68 | 4.5 | PASS | Active navigation item |
| `sidebar-accent` #A5A0FF | `sidebar` #111827 | 7.66 | 3 | PASS | Active indicator and focus ring on dark |
| `control-border` #808A9D | `surface` #FFFFFF | 3.48 | 3 | PASS | Input boundary |
| `control-border` #808A9D | `canvas` #F8F9FC | 3.30 | 3 | PASS | Input boundary on canvas |
| `focus-ring` #4F46E5 | `surface` #FFFFFF | 6.29 | 3 | PASS | Focus indicator |
| `focus-ring` #4F46E5 | `canvas` #F8F9FC | 5.97 | 3 | PASS | Focus indicator on canvas |
| `chart-deposit` #059669 | `surface` #FFFFFF | 3.77 | 3 | PASS | Chart series |
| `chart-withdrawal` #D97706 | `surface` #FFFFFF | 3.19 | 3 | PASS | Chart series |
| `chart-transfer` #635BFF | `surface` #FFFFFF | 4.70 | 3 | PASS | Chart series |

35 pairs, 0 failing

Disabled control text is exempt from contrast requirements; where a disabled control needs an explanation, the explanation is normal text.

## Financial status mapping

| Meaning | Tone | Icon |
|---|---|---|
| Customer active / suspended / inactive | success / warning / neutral | circle-check / circle-pause / circle-minus |
| Account active / frozen / closed | success / info / neutral | circle-check / snowflake / circle-minus |
| Employee active / awaiting activation / inactive | success / warning / neutral | circle-check / hourglass / circle-minus |
| Deposit / withdrawal / transfer | success / warning / primary | arrow-down-to-line / arrow-up-from-line / arrow-left-right |
| Unknown transaction outcome | warning, never danger | triangle-alert |

A withdrawal is not an error: amber identifies the type, and amounts in lists stay in the text color. Light theme with a dark sidebar only; no dark mode.
