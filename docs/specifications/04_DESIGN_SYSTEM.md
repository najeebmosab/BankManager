# 04 — Design System: Midnight Indigo

Status: identity **APPROVED** (Premium Hybrid: premium fintech aesthetics with enterprise usability). Accessible color variants are **APPROVED** (OI-17, 2026-11-28). The visual design is approved and recorded in the [design master reference](../design/DESIGN_MASTER_REFERENCE.md), which is binding for implementation. No component is implemented; Stage 03B builds them.

Inspiration is limited to the quality level of modern financial products; proprietary interfaces and branding are not copied. Unmodified component-library defaults are not the final design.

Stage 03 records research, wireframes, high-fidelity pages, the component catalog, and responsive layouts in [`docs/design/`](../design/README.md). The owner approves the visual direction before final UI implementation.

## 1. Principles

1. Financial information is the most prominent content; decoration and motion never compete with it.
2. Clear hierarchy, restrained shadows, generous but efficient spacing.
3. Meaning is never carried by color alone.
4. Reuse components where justified; do not build a custom UI framework.

## 2. Color tokens

### 2.1 Approved palette

| Token | Value | Use |
|---|---|---|
| `--sidebar` | `#111827` | Sidebar background |
| `--primary` | `#635BFF` | Primary button fill, brand accents, chart series |
| `--primary-hover` | `#4F46E5` | Hover; primary-colored text |
| `--primary-soft` | `#EEECFF` | Selected and soft backgrounds |
| `--canvas` | `#F8F9FC` | Application background |
| `--surface` | `#FFFFFF` | Cards, tables, dialogs |
| `--success` | `#059669` | Icons, fills, indicators |
| `--warning` | `#D97706` | Icons, fills, indicators |
| `--danger` | `#DC2626` | Destructive fill, errors |
| `--info` | `#2563EB` | Informational |
| `--border` | `#E5E7EB` | Decorative dividers |
| `--text-muted` | `#64748B` | Secondary text on surface and canvas |

### 2.2 Measured contrast (WCAG relative luminance, computed 2026-11-27)

| Foreground | On `#FFFFFF` | On `#F8F9FC` | On `#EEECFF` | Normal text AA (4.5) |
|---|---|---|---|---|
| `#059669` | 3.77 | 3.58 | 3.24 | Fails |
| `#D97706` | 3.19 | 3.03 | 2.74 | Fails |
| `#DC2626` | 4.83 | 4.59 | 4.16 | Passes except on soft primary |
| `#2563EB` | 5.17 | 4.91 | 4.45 | Passes except on soft primary |
| `#635BFF` | 4.70 | 4.46 | 4.04 | Passes on white only |
| `#4F46E5` | 6.29 | 5.97 | 5.41 | Passes |
| `#64748B` | 4.76 | 4.52 | 4.10 | Passes except on soft primary |

White text on `#635BFF` is 4.70 (passes), on `#059669` 3.77 and `#D97706` 3.19 (fail), on `#DC2626` 4.83 (passes). `#E5E7EB` on white is 1.24, so it cannot be the only boundary of a control.

### 2.3 Accessible variants (APPROVED, 2026-11-28)

| Token | Value | Contrast | Use |
|---|---|---|---|
| `--text` | `#111827` | 17.74 on white | Primary text |
| `--text-on-soft` | `#475569` | 6.52 on soft primary | Muted text on tinted backgrounds |
| `--primary-text` | `#4F46E5` | 5.97 on canvas | Links and primary text |
| `--success-text` | `#047857` | 5.21 on `#ECFDF5` | Success text, success button fill |
| `--warning-text` | `#B45309` | 4.84 on `#FFFBEB` | Warning text, warning button fill |
| `--danger-text` | `#B91C1C` | 5.91 on `#FEF2F2` | Error text |
| `--info-text` | `#1D4ED8` | 6.16 on `#EFF6FF` | Info text |
| `--primary-soft-text` | `#4338CA` | 6.80 on soft primary | Selected-state text |
| `--control-border` | `#808A9D` | 3.48 white, 3.30 canvas | Input and control boundaries (3:1) |
| `--focus-ring` | `#4F46E5` | 5.97 on canvas | 2px ring with 2px offset |
| `--sidebar-text` | `#D1D5DB` | 12.04 on sidebar | Navigation text |
| `--sidebar-muted` | `#9CA3AF` | 6.99 on sidebar | Group labels |
| `--sidebar-accent` | `#A5A0FF` | 7.66 on sidebar | Active indicator and focus ring on dark |

Every new combination is checked before use; Stage 03 re-verifies rendered states. Only a light theme (with dark sidebar) is in scope.

## 3. Typography

Inter (or an approved compatible alternative), self-hosted so the Content Security Policy needs no third-party font origin. Tabular numerals (`font-variant-numeric: tabular-nums`) for amounts, balances, account numbers, and table figures. Amounts are right-aligned in tables.

| Style | Size / weight | Line height |
|---|---|---|
| Page title | 28px / 600 | 36px |
| Section title | 20px / 600 | 28px |
| Card title | 16px / 600 | 24px |
| Body | 14px / 400 | 20px |
| Secondary | 12px / 400 | 20px (16px in compact components) |

Sizes are implemented in `rem` so browser zoom and font settings are respected. Line heights are APPROVED (2026-11-28); the secondary line height was amended by the owner on 2026-11-29 ([typography](../design/foundations/typography.md)).

## 4. Spacing, layout, borders, shadows

- Spacing scale in 4px steps: 4, 8, 12, 16, 24, 32, 48.
- Page padding 24–32px (16px on mobile). Sidebar about 248px, collapsed about 72px. Header about 64px.
- Radius: cards about 12px, inputs and buttons about 8px, badges fully rounded.
- Borders: 1px `--border` for surfaces; `--control-border` for controls.
- Shadows: `sm` for cards, `md` for dropdowns and popovers, `lg` for dialogs. No decorative glow.

## 5. Icons

Lucide only. 16px inline, 20px navigation and buttons. Icon-only controls have accessible names and tooltips; decorative icons are hidden from assistive technology.

## 6. Components and variants

| Component | Variants / notes |
|---|---|
| Button | primary, secondary, ghost, destructive; sizes sm and md; loading state |
| FormField | label, control, hint, error; required marker |
| StatusBadge | Customer: active (success), suspended (warning), inactive (neutral). Account: active (success), frozen (info), closed (neutral). Employee: active, inactive, awaiting activation (warning). Always includes text. |
| StatCard | label, value, optional period caption; omitted entirely when not permitted |
| DataTable | sortable headers, pagination, filter bar, row actions, responsive priority columns |
| ConfirmDialog / FormDialog | 400px confirmation; 560px form; 800px transfer or role permissions |
| Feedback | Toast, EmptyState, LoadingSkeleton, ErrorState |
| Shell | AppLayout, AppSidebar, AppHeader, PageHeader, Breadcrumbs, UserMenu |
| Controls | SearchInput, FilterBar, PermissionGate, ProtectedRoute |

## 7. Interactive states

Every interactive element defines default, hover, active, focus-visible, disabled, and loading where applicable; inputs also define invalid and read-only. Focus is always visible. Disabled controls that need explanation provide it in text, not only by appearance.

## 8. Accessibility

- WCAG 2.2 AA: text contrast 4.5:1 (3:1 for large text and non-text UI), keyboard operability, visible and unobscured focus, target size at least 24×24px, labels and error association, status messages announced through live regions.
- Charts have text alternatives or accessible data tables and distinguish series by more than color.
- Layout works at 320px width and 200% zoom without loss of content.

## 9. Motion (Motion for React and CSS)

| Interaction | Duration |
|---|---|
| Page transition | 250ms |
| Sidebar | 250ms |
| Modal | 220ms |
| Dropdown | 150ms |
| Dashboard card stagger | about 300ms total |
| Chart entrance | 600ms |
| Number animation | 600ms |
| Button feedback | 150ms |
| Success feedback | 400ms |

With `prefers-reduced-motion: reduce`, transforms, staggers, chart entrance, and number animation are disabled; state changes remain immediately visible. Table updates are not animated. Motion never delays input or shows an intermediate amount that could be mistaken for the real value in a financial review.

## 10. Responsive principles

| Range (breakpoints APPROVED, 2026-11-28) | Behavior |
|---|---|
| ≥1024px desktop | Full sidebar, spacious content |
| 768–1023px tablet | Collapsible icon sidebar |
| <768px mobile | Navigation drawer, stacked content, dialogs sized to viewport |

No uncontrolled horizontal page overflow and no clipped dialogs; wide tables reduce columns or scroll inside their own container.
