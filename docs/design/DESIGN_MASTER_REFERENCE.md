# BankManager design master reference

| Item | Value |
|---|---|
| Version | 0.2.0 |
| Date | 2026-11-28 |
| Status | Visual design **APPROVED** by the owner on 2026-11-28, as inspected in package 0.1.0; the 0.2.0 financial safety change (`TXN-03`, `TXN-D1` to `TXN-D3`) is **not yet approved**; undecided items are in the [approval status](DESIGN_APPROVAL_STATUS.md) |
| Open the design | [`prototype/index.html`](prototype/index.html) (Design Studio; works from disk, no server) |
| Machine-readable index | [`DESIGN_MANIFEST.json`](DESIGN_MANIFEST.json) |

This is the entry point to the design and the **authoritative visual reference**: every frontend task must follow it ([implementation guide](handoff/IMPLEMENTATION_GUIDE.md)). Business rules, permissions, and API contracts stay authoritative in [docs/specifications](../specifications/); where the design and a specification disagree, stop and report it.

## Identity

Premium Hybrid, Midnight Indigo ([ADR-012](../decisions/ADR-012-premium-hybrid-design-system.md)): midnight sidebar, indigo primary actions, cool light canvas, white surfaces, Inter with tabular figures, Lucide icons, light theme only.

## Map

| Subject | Reference |
|---|---|
| Principles | [foundations/design-principles.md](foundations/design-principles.md) |
| Colors, type, spacing, icons, motion, accessibility | [foundations/](foundations/) |
| Tokens (authoritative values) | [tokens/design-tokens.json](tokens/design-tokens.json), generated [CSS](tokens/design-tokens.css) |
| Research and moodboard | [references/](references/research-report.md), [moodboard](references/visual-moodboard.html) |
| Sitemap, screens, navigation, journeys | [information-architecture/](information-architecture/sitemap.md) |
| Components | [component-catalog/](component-catalog/README.md) |
| Interaction, dialogs, financial flows | [interaction-specifications/](interaction-specifications/global-interaction.md) |
| Responsive behaviour and captures | [responsive-layouts/](responsive-layouts/README.md) |
| Wireframes | [wireframes/index.html](wireframes/index.html) |
| High fidelity | [high-fidelity/index.html](high-fidelity/index.html), saved captures in [screenshots/](screenshots/) |
| Folder guide and approval process | [README.md](README.md) |
| Page specifications | [page-specifications/](page-specifications/README.md) |
| Implementation | [handoff/IMPLEMENTATION_GUIDE.md](handoff/IMPLEMENTATION_GUIDE.md), [page matrix](handoff/PAGE_IMPLEMENTATION_MATRIX.md), [component matrix](handoff/COMPONENT_IMPLEMENTATION_MATRIX.md) |
| Quality | [QA](quality/DESIGN_QA_MATRIX.md), [responsive](quality/RESPONSIVE_TEST_MATRIX.md), [accessibility](quality/ACCESSIBILITY_REVIEW.md) |

## Source of truth

| Fact | Lives in | Derived files (do not edit) |
|---|---|---|
| Token values | `tokens/design-tokens.json` | `design-tokens.css` |
| Screens, states, per-page specification, wireframe blocks | `prototype/js/screens/*.js` | manifest, page specifications, wireframes, galleries, screen inventory, page matrix, usage, responsive matrix |
| Component appearance | `prototype/css/`, `prototype/js/ui.js` | captures |

Commands, from the repository root:

```text
node docs/design/prototype/tools/build-tokens.mjs
npx prettier --write docs/design/tokens
node docs/design/prototype/tools/smoke.mjs
node docs/design/prototype/tools/interaction.mjs
node docs/design/prototype/tools/audit.mjs layout --reset
node docs/design/prototype/tools/audit.mjs axe --reset
node docs/design/prototype/tools/audit.mjs shots --reset
node docs/design/prototype/tools/audit.mjs touch --reset
node docs/design/prototype/tools/generate.mjs
npx prettier --write docs/design
node docs/design/prototype/tools/check-links.mjs
```

The tools use the repository's `@playwright/test` with an installed Microsoft Edge. Run one command at a time. An audit that exits with code 3 is unfinished: run it again without `--reset` until it exits with 0. `interaction.mjs` also accepts a list of groups, to run in small batches. Saved results of older sources are discarded automatically. `axe` needs `AXE_PATH` (see [accessibility review](quality/ACCESSIBILITY_REVIEW.md)). 

## Essentials

- **Navigation:** Workspace, Administration, System; items filtered by permission; drawer below 768px, rail to 1023px, sidebar above.
- **Interaction:** modal first; lists keep filters in the URL; unsaved changes are protected.
- **Money:** review, confirm once, receipt; an unknown outcome is never shown as a failure.
- **Responsive:** 320px to UltraWide; container-driven tables; content capped and centered.
- **Accessibility:** WCAG 2.2 AA is the target; see the review for what was and was not verified.

## Prototype limits

Synthetic data; simulated actions; no network, database, or authentication. Client-side permission filtering illustrates behaviour only. Its code is not production code.

## Change control

1. Describe the change, the reason, and the affected page IDs.
2. A change that alters layout, behaviour, tokens, wording of a financial or destructive step, or navigation is **material** and needs owner approval before implementation.
3. Edit the source of truth, regenerate, re-run the checks, and record the change in the approval status file with a new version.
4. Never create an independent visual variant during implementation.
