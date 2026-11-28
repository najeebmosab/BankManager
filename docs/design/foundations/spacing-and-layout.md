# Spacing and layout

Status: spacing scale, sidebar, header, padding, and radii **APPROVED** as starting values; breakpoints and maxima **APPROVED** on 2026-11-28 (OI-25).

## Spacing

4px base in rem: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 (`space-1` … `space-16`). 20, 40, and 64 extend the approved list for card padding and large separations. Page rhythm: 16px between blocks on mobile, 24px from 768px.

## Dimensions

| Item | Value |
|---|---|
| Sidebar expanded / collapsed | 248px / 72px |
| Navigation drawer | 280px, at most viewport minus 48px |
| Header | 64px |
| Page padding | 16 (mobile), 24 (tablet), 32 (desktop) |
| Content maximum | 1440px; 1792px for table-heavy pages; centered |
| Form column maximum | 640px plus padding |
| Dialogs | 400 / 560 / 800px |
| Control height | 40px, 44px on touch; small 32px |
| Table row | 52px |
| Radius | controls 8, cards 12, dialogs 14, badges full |

## Elevation

`shadow-sm` cards; `shadow-md` menus, tooltips, toasts; `shadow-lg` dialogs. Nothing else is raised.

## Layers

sticky 10, header 20, sidebar 30, dropdown 40, drawer 50, dialog 60, toast 70, skip link 80.

## Grid

Fluid grids plus container queries, so a component adapts to the space it receives, including beside the sidebar. `grid--stats` fits cards of at least 216px; `grid--2` columns of at least 384px; `split` becomes 2:1 from a 68rem content width. Viewport breakpoints are used only where the shell, dialogs, type, or filters change (see [responsive layouts](../responsive-layouts/README.md)).
