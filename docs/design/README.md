# Design References

Status: structure **APPROVED** for Stage 03. No visual design has been produced yet.

This directory holds the visual design record that guides user interface implementation. It does not replace the specifications: tokens and rules stay in [04 Design System](../specifications/04_DESIGN_SYSTEM.md), and behavior stays in [05 UI/UX Specification](../specifications/05_UI_UX_SPECIFICATION.md). If a design and a specification disagree, stop and report it.

The approved identity is unchanged: **Premium Hybrid, Midnight Indigo** ([ADR-012](../decisions/ADR-012-premium-hybrid-design-system.md)). Default shadcn/ui styling is not the product design.

## Planned structure

Created in Stage 03, each only when it receives its first real file.

| Directory | Expected contents |
|---|---|
| `references/` | Professional fintech and enterprise visual research. One entry per reference: source URL, owner, date accessed, what is learned from it, and the usage terms of any stored file. |
| `wireframes/` | Page-level wireframes for every page in [05 §3](../specifications/05_UI_UX_SPECIFICATION.md#3-page-inventory), including loading, empty, error, and permission-denied states. |
| `high-fidelity/` | High-fidelity page designs using the approved tokens. |
| `component-catalog/` | Reusable components with variants, interactive states, accessibility notes, and the pages that use them. |
| `responsive-layouts/` | Desktop, tablet, and mobile layouts per page, based on [04 §10](../specifications/04_DESIGN_SYSTEM.md#10-responsive-principles). |

File names use `kebab-case` and start with the page or component name, for example `customers-list-tablet.png`. Data shown in any design is synthetic.

## Ownership

| Role | Responsibility |
|---|---|
| Project owner | Approves the visual direction and later changes to it. |
| Main agent | Integrates, keeps this record and the specifications consistent. |
| UI/UX agent | Research, wireframes, high-fidelity designs, component catalog, responsive layouts. |
| Reviewer (UI/UX or QA) | Accessibility and responsive design review. |

## Approval process

1. **Research** — collect and attribute references.
2. **Wireframes** — structure and flows; review against requirements.
3. **Visual direction** — high-fidelity designs of representative pages.
4. **Review** — accessibility (WCAG 2.2 AA, contrast, keyboard, reduced motion) and responsive review.
5. **Owner approval of the visual direction.** Final UI implementation does not start before this.
6. **Completion** — remaining designs and the component catalog, consistent with the approved direction.

Each approved item is recorded here with its date. A later change to an approved direction needs new approval.

| Date | Approved item |
|---|---|
| — | Nothing approved yet |

## Rules

- Attribute every external reference.
- Inspiration is limited to quality and patterns. Never copy proprietary branding, assets, or entire third-party interfaces.
- Do not commit third-party material whose terms do not allow it; link to it instead.
- Never include real personal data, credentials, or screenshots of private systems.
