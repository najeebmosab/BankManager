# Stage 03B — Production design system and application shell: plan

Status: **CLOSED on 2026-11-29 with the owner's visual approval** ([final closure](../reports/STAGE_03B_FINAL_CLOSURE.md)). Authorized by the owner on 2026-11-29, who also moved TanStack Table into this stage. The text below is the plan as written beforehand. Stage 04 (authentication) is not part of it.

## 1. Objective and boundaries

Build, in `client/`, an accessible shell and component base that matches the approved Design Studio.

| In scope | Out of scope |
|---|---|
| Tokens, theme, shell, navigation, layouts, reusable components, states, motion, 403 and 404, a component showcase route for development | Sign-in, sessions, permission enforcement, API calls, business pages and their data, server or database changes, financial flows (Stage 08) |

Navigation and permission-aware presentation use a typed local fixture; it is not a security control.

## 2. Mandatory design reference

The approved design is binding for this and every later frontend task ([implementation guide](../design/handoff/IMPLEMENTATION_GUIDE.md), [master reference](../design/DESIGN_MASTER_REFERENCE.md), [manifest](../design/DESIGN_MANIFEST.json), [approval status](../design/DESIGN_APPROVAL_STATUS.md)). Preserve colors, typography, layout, navigation, components, responsive behaviour, and identity. No independent variant; a material change stops work and goes to the owner. Prototype code is not copied.

## 3. Prerequisites

| Item | Owner action |
|---|---|
| Start instruction for Stage 03B | Required |
| New dependencies: shadcn/ui source components with Radix primitives (including its toast primitive, or Sonner: choose one), `lucide-react`, Motion for React, a self-hosted Inter package, a class-variance helper, an automated accessibility test package. Tailwind CSS, `@tailwindcss/vite`, `clsx`, and `tailwind-merge` are already installed | Approval of an exact list with versions, licences, and audit result before installation |
| Chart library | Not needed until Stage 09 |
| Node.js 24.8.0 advisories | Reconfirm the temporary decision before dependency work |
| Browser binaries for tests beyond installed Edge | Approval |
| Inspect the safety change on `TXN-03` and the financial dialogs | Requested, not blocking this stage |

## 4. Work packages

Each ends with type check, lint, format check, component tests, and a visual comparison.

| # | Package | Content | Reference |
|---|---|---|---|
| 1 | Foundation | Client structure per [07](../specifications/07_PROJECT_STRUCTURE.md); import `design-tokens.css`; Tailwind theme and shadcn variables mapped to tokens; a check that tokens and CSS stay equal; Inter; icons; remove the temporary development page | `tokens/`, `foundations/` |
| 2 | Primitives | Button, icon button, link, badge, status badges, card, alert, tooltip, menu, tabs, skeleton, spinner | Component catalog |
| 3 | Forms | Field, input, money input (presentation and string parsing only), textarea, select, checkbox, radio, date range, error summary, unsaved-change guard | `dialogs-and-forms.md` |
| 4 | Dialogs | Dialog, confirmation and destructive confirmation, bottom sheet and full-screen variants, focus trap and return, busy state | `dialogs-and-forms.md` |
| 5 | Data display | Reusable DataTable (server-driven props, sorting, pagination, column priority, row actions, phone record layout), filter bar, details list, money and date formatting, empty state | `responsive-layouts/` |
| 6 | Feedback | Loading, empty, filtered-empty, error with request ID, permission denied, success, toasts, live announcements | `global-interaction.md` |
| 7 | Shell | Sidebar, rail, drawer, header, user menu, breadcrumbs, page header and layouts, skip link, route focus, 403, 404 | `navigation.md`, reference screens |
| 8 | Motion | Durations and easing from tokens; every animation honours reduced motion | `motion.md` |
| 9 | Verification and report | Below | `quality/` |

`ReviewSummary` and the unresolved-operation warning are built only as presentational components; their behaviour belongs to Stage 08.

## 5. Component inventory

Take the list from the [component matrix](../design/handoff/COMPONENT_IMPLEMENTATION_MATRIX.md) and [usage](../design/component-catalog/USAGE.md). Stage 03B builds the generic bases of work packages 2 to 7, including forms, dialogs, and the DataTable; feature-specific components (account picker, permission matrix, change diff, charts, money review) belong to the stage that first uses them.

## 6. Verification

| Check | Requirement |
|---|---|
| Responsive (T-UI-01) | 320, 360, 390, 430, 640, 768, 820, 1024, 1280, 1440, 1920, 2560, 3440, 3840 CSS pixels, plus landscape and short height for dialogs; no overflow or clipped dialog |
| Visual comparison | Shell, reference screens, and each component state against the approved captures at 390×844, 768×1024, 1440×900, 1920×1080, and 2560×1440; deviations listed with a reason; unapproved material deviations block the gate. Compare by overlay review; pixel-diff tooling only if approved |
| Keyboard and focus (T-UI-02, 03) | Automated and manual |
| Labels, contrast, reduced motion (T-UI-04 to 06) | Automated checks plus a manual pass; no WCAG conformance claim from automation alone |
| States (T-UI-07, 08) | Component tests |
| Browsers and devices | Report exactly what ran; others stay NOT_TESTED |
| Regression | `npm run test`, `build`, `test:e2e`, dependency audit |
| Reviews | Independent frontend, accessibility, and QA review |

## 7. Agents

Main agent (integration, shared configuration, lockfile), frontend, UI/UX and accessibility, QA. No two agents edit the same files; one dependency installation at a time; one browser process at a time on this computer.

## 8. Risks

| Risk | Mitigation |
|---|---|
| shadcn defaults drift from the identity | Map tokens first; compare early |
| DataTable grows into a framework | Only features the page specifications require |
| Large-screen root scaling and container queries behave differently in production | Verify at 2560 and above in package 1 |
| Visual comparison by eye misses detail | Fixed viewport list, side-by-side record, owner review of representative screens |
| 8 GB memory | Run checks one category at a time |

## 9. Acceptance and gate

AC-UI-01 to 03 and AC-A11Y-01, 02 with recorded evidence for the shell and components; a report with deviations and NOT_TESTED items; stop for owner approval. Stage 04 does not start automatically.
