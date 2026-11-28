# Design

Status: Stage 03 design package, visual design **APPROVED** on 2026-11-28 ([approval status](DESIGN_APPROVAL_STATUS.md)). Binding for frontend work. No production frontend has been implemented from it.

**Start here:** [DESIGN_MASTER_REFERENCE.md](DESIGN_MASTER_REFERENCE.md). To view the design, open `docs/design/prototype/index.html` in a current Microsoft Edge or Chrome.

| Folder | Content |
|---|---|
| `references/` | Research, sources, moodboard |
| `foundations/` | Principles, color, type, layout, icons, motion, accessibility |
| `tokens/` | Design tokens (JSON authoritative, CSS generated) |
| `information-architecture/` | Sitemap, screen inventory, navigation, journeys |
| `wireframes/` | Low-fidelity SVG blueprints (generated) |
| `high-fidelity/`, `screenshots/` | Rendered designs (generated) |
| `responsive-layouts/` | Responsive rules and per-viewport captures |
| `component-catalog/` | Component specifications |
| `page-specifications/` | One specification per page ID (generated) |
| `interaction-specifications/` | Global, dialog, and financial interaction |
| `prototype/` | Design Studio, prototype, and tools |
| `handoff/` | Implementation guide and matrices |
| `quality/` | QA, responsive, and accessibility results |

## Approval process

Sequence (ADR-012): wireframes, high-fidelity prototypes, **owner approval**, then implementation.

1. The owner reviews the Design Studio and the decisions in [DESIGN_APPROVAL_STATUS.md](DESIGN_APPROVAL_STATUS.md).
2. Approval, or requested changes, is recorded there with the version and date.
3. Only approved screens may be implemented, following the [implementation guide](handoff/IMPLEMENTATION_GUIDE.md).

## Rules

- Design with synthetic data only.
- No assets, branding, or layouts copied from reference products.
- Attribute every external reference, and do not commit third-party material whose terms do not allow it; link to it instead.
- Never include real personal data, credentials, or screenshots of private systems.
- Generated files are never edited by hand.
- An item that has not been rendered and inspected is not reported as passed.
