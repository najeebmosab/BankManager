# Implementation guide

Status: visual design **APPROVED** on 2026-11-28 ([approval status](../DESIGN_APPROVAL_STATUS.md)); items listed there as undecided stay **PROPOSED**. Production implementation has not started and is not authorized.

## Required workflow for every frontend task

1. Recover the project context ([CLAUDE.md](../../../CLAUDE.md), progress files, latest report).
2. Read the approved business specification for the page.
3. Read the [design master reference](../DESIGN_MASTER_REFERENCE.md) and check the [approval status](../DESIGN_APPROVAL_STATUS.md). The approved design is binding; undecided items are proposals.
4. Find the page in [DESIGN_MANIFEST.json](../DESIGN_MANIFEST.json).
5. Open the wireframes, high-fidelity captures, and responsive references it lists, and the live screen in the Design Studio.
6. Read the page specification and the interaction specifications it lists.
7. Reuse tokens and catalog components; do not invent values or variants.
8. Implement the layout and behaviour as specified.
9. Compare the rendered page with the approved reference at 390×844, 768×1024, and 1440×900, and at any width where the specification says behaviour changes. The comparison is mandatory, and its result is recorded.
10. Verify responsive and accessibility requirements, including keyboard use and the listed states.
11. Report every deviation. Material changes follow change control and need owner approval.

## Financial safety (applies to every money screen)

Source: [05 §7](../../specifications/05_UI_UX_SPECIFICATION.md#7-financial-review-flow), BR-IDM-01 to 08 and OI-24 in [09](../../specifications/09_BUSINESS_RULES.md) and [03](../../specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register), and the [financial flows](../interaction-specifications/financial-flows.md).

1. An operation with no definitive result is **unresolved**. Never present it as failed, not sent, or without money movement.
2. Its key and payload are stored before the first request and released only by a transaction the server returns for that key, or by a definitive rejection while no attempt is unresolved.
3. Elapsed time, absence from history, a similar history record the employee selects, an error on a retry, a reload, tab closure, sign-out, or session interruption release nothing: no abandonment, no new key, no replacement operation.
4. The two-minute threshold of OI-24 changes guidance only.
5. A retry is not a lookup. Say before it that it performs the operation if it was not completed.
6. Each entry has its own identity, never reused. It blocks its own replacement and is resolved on its own. A receipt is shown only for its own request. Opening an address, a reload, or browser history resolves nothing and never returns to an unsent review of a confirmed operation.

**Production guarantee not yet designed:** the approved API cannot recover an unresolved key after the browser tab is closed, and cannot state that a key will never execute. [ADR-014](../../decisions/ADR-014-server-side-financial-recovery.md) (**PROPOSED**) must be decided before Stage 08. Consequence today: an operation that was never recorded, and that a retry keeps refusing, stays unresolved.

## Tokens to Tailwind CSS and shadcn/ui

`design-tokens.json` is authoritative; `design-tokens.css` is generated. When approved, import the CSS variables once in `client/src/styles/globals.css` and map them in the Tailwind theme, for example:

```css
@theme inline {
  --color-canvas: var(--canvas);
  --color-primary: var(--primary);
  --color-danger-text: var(--danger-text);
  --radius-card: var(--border-radius-card);
}
```

shadcn/ui variables point at the same tokens (`--background: var(--canvas)`, `--card: var(--surface)`, `--ring: var(--focus-ring)`, `--destructive: var(--danger)`, `--input: var(--control-border)`). Do not keep the shadcn default palette, radii, or shadows. No dark theme.

## What to take from the prototype, and what not

| Take | Do not copy |
|---|---|
| Layout, hierarchy, spacing, states, wording, responsive rules, token use | The HTML-string rendering, hand-written focus management, hash router, simulated validation and data |
| Accessibility behaviour as acceptance reference | Client-side permission logic as security |

## Dependencies likely to need approval

`lucide-react`, Radix primitives through shadcn/ui, Motion for React, a self-hosted Inter package, and optionally a chart library. None is installed by this stage.

## Open decisions affecting implementation

See [approval status](../DESIGN_APPROVAL_STATUS.md).
