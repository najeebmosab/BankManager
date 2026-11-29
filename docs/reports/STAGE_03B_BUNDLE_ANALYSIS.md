# Stage 03B — bundle analysis

Date: 2026-11-29. Final code over `61ccc34`; JavaScript and CSS sizes were measured again at the Git checkpoint and were identical.

## 1. Method

File bytes of `npm run build` output; gzip with Node `zlib.gzipSync` at the default level, applied to both sides. 1 kB = 1000 bytes. Vite prints slightly different gzip figures. Package figures are the bundler's rendered length (after tree shaking, **before** minification) and were taken during the closure, before the last small fixes.

## 2. Result

| Measure (bytes, raw / gzip) | Before closure | Final | Change |
|---|---|---|---|
| Initial JavaScript | 687,865 / 216,246 (1 file) | 610,655 / 195,779 (4 files) | −77,210 (−11.2%) / −20,467 (−9.5%) |
| Total JavaScript | same as initial | same as initial | same |
| Largest chunk | 687,865 / 216,246 | `index` 293,778 / 96,429 | −57% raw |
| Other chunks | — | `react` 218,754 / 67,530; `router` 97,524 / 31,452; runtime 599 / 368 | — |
| CSS | 48,377 / 10,523 | 48,229 / 10,544 | −148 / +21 |
| Inter `latin`, `latin-ext` (loaded when needed) | 48,256; 85,068 | unchanged | — |
| Lazy chunks | none | none | — |
| Vite 500 kB warning | yes | **no**; limit not raised | — |

Before Stage 03B (`61ccc34`), Vite reported 421.52 kB (129.43 kB gzip) of JavaScript.

## 3. What changed

- `lib/env.ts` no longer imports Zod. Nothing in the initial graph imports it afterwards, which accounts for the byte reduction. The agent that made the change reported no accept or result difference from the previous parser in a differential check; the unit tests of `env.ts` pass.
- `react` and `router` are separate chunk groups. This improves caching across releases. **It does not reduce the first download**: all four files are still loaded before the first page.

No load-time or runtime speed improvement was measured or claimed.

## 4. Largest contributors (rendered, before minification)

| Package | kB |
|---|---:|
| `react-dom` | 536.7 |
| `react-router` | 211.7 |
| `motion-dom` and `framer-motion` | 191.0 |
| `tailwind-merge` | 58.9 |
| Application source | 57.1 |
| `@tanstack/query-core` | 47.9 |

## 5. Options not taken

Estimates come from builds with the module stubbed out, before the chunk split.

| Option | Estimated initial JavaScript saving (raw / gzip) | Reason not taken |
|---|---|---|
| Replace Motion with CSS | about 87 kB / 30 kB | **Rejected by the owner on 2026-11-29: Motion is kept** |
| Load Motion features asynchronously | about 46 kB / 16 kB, total slightly larger | Added complexity; same area as above |
| Lazy toast or drawer | about 13 kB or 8 kB raw | Small gain, delayed shell interaction |
| Route-level lazy loading | about 1 kB for the system pages | Placeholder pages only |

## 6. Acceptance

AC-PERF-04: the size limit is met. Route-level code splitting is **not implemented** and belongs with the first business pages. The production build contains none of the showcase markers checked (`Development only`, `/showcase`, `Showcase sections`, `preview-permissions`, `Overlay harness`), and `production.spec` passes.
