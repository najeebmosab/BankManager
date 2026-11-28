# Design principles

Status: **APPROVED** (visual design, 2026-11-28). Built on the approved Premium Hybrid identity ([ADR-012](../../decisions/ADR-012-premium-hybrid-design-system.md), [04](../../specifications/04_DESIGN_SYSTEM.md)).

| # | Principle | What it means here | Reason |
|---|---|---|---|
| 1 | Money first | The amount is the largest element of a review; amounts are tabular, right-aligned in tables, never abbreviated or animated in a financial flow | Reading errors are costly |
| 2 | One primary action per region | One filled indigo button in a header, dialog, or card | Predictability |
| 3 | Say the consequence | Confirm buttons name the action and amount; destructive dialogs name what changes and what does not | Error prevention |
| 4 | Never overstate certainty | An unknown outcome is its own state; it is never shown as failure or success | Duplicate-payment safety |
| 5 | Absent beats disabled | Actions a role lacks are not shown; a disabled control always explains itself | Low cognitive load |
| 6 | Calm surfaces | White surfaces on a cool canvas, 1px borders, one soft shadow; no gradients, glass, or decorative cards | Data stays prominent |
| 7 | Same pattern, same place | List pages: header, filters, table, pagination. Detail pages: back link, header with status and actions, tabs or cards | Consistency |
| 8 | Progressive disclosure | Lists show what identifies and decides; the rest is one activation away | Density without clutter |
| 9 | Meaning without color | Status is icon plus word; chart series differ by fill pattern | WCAG 1.4.1 |
| 10 | Recoverable errors | Every error says what happened, what did not happen, and what to do; retry is offered only when it is safe | Recovery |

## Identity signature

The midnight sidebar with a thin lilac indicator on the active item; the soft-indigo **amount block** that frames every financial value under review; uniform icon-and-word status pills; tabular figures throughout. The product mark is an original monogram (letter M in a rounded indigo square), **PROPOSED**.

## Not adopted

Dark mode; row selection and bulk actions (none approved); a table density switch (one density of 52px rows keeps targets comfortable); export; notification center; global search; charts beyond bars and proportion bars.
