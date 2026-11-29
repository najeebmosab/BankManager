# Typography

Status: sizes **APPROVED** where listed in [04 §3](../../specifications/04_DESIGN_SYSTEM.md#3-typography); line heights and the additions **APPROVED** on 2026-11-28 (OI-25).

Family: **Inter** variable, self-hosted from `prototype/vendor/inter` (OFL 1.1, `@fontsource-variable/inter` 5.3.0, latin and latin-ext subsets; the latter holds the shekel sign U+20AA). Fallback: system UI stack. The interface is Latin script only; names in other scripts fall back to system fonts.

| Style | Token | Size / line | Weight |
|---|---|---|---|
| Amount under review (added) | `font-size-4xl` | 36 / 44 | 600 |
| Page title | `font-size-3xl` | 28 / 36 | 600 |
| Page title below 640px (added) | `font-size-2xl` | 22 / 28 | 600 |
| Statistic value (added) | fluid between `xl` and `3xl` by card width | — / 1.25 | 600 |
| Auth card and mobile section title | `font-size-xl` | 20 / 28 | 600 |
| Card and dialog title | `font-size-lg` | 16 / 24 | 600 |
| Body | `font-size-md` | 14 / 20 | 400 |
| Compact (added) | `font-size-sm` | 13 / 20 | 400–500 |
| Secondary | `font-size-xs` | 12 / 20 | 400 |
| Navigation group, axis (added) | `font-size-2xs` | 11 / 20 | 600 |

Secondary 12px and 11px text uses a 20px line (`font-leading-md`), as the approved prototype renders it (**APPROVED** by the owner on 2026-11-29; it replaces the earlier 16px entry). Compact exceptions keep 16px (`font-leading-xs`): the tooltip, and the two-line name and role in the header user button. A later component that needs the 16px line is added to this list. A line inside a fixed-height element, such as a chart label, takes that height.

Spec 04 names a 20px section title. Headings inside cards use the 16px card title; this reading was approved with the visual design.

Rules: sizes are in `rem`; inputs use 16px on touch devices to avoid automatic zoom; paragraphs stop at 68 characters; `font-variant-numeric: tabular-nums` for money, identifiers, counts, and dates in tables; identifiers do not wrap in tables.

Large displays: the root size becomes 112.5% from 2560×1200 CSS pixels and 125% from 3400×1700, so the whole rem scale grows while user font settings still apply (**APPROVED**).

Formats: money `₪1,250.00` (negative `−₪1,250.00`, signed credit `+₪1,250.00`); dates `27 Nov 2026, 14:05` in Asia/Jerusalem; native date inputs follow the browser locale.
