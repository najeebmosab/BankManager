# Stage 11 test plan and final gates

Date: 2026-12-06. Source under test: Stage 10 closure commit `de1a6dd` plus Stage 11 changes. Between the heavy runs and the final tree the only source change is one comment in `client/src/app/routes.tsx` (no executable change); everything else is documentation. "Reused" means the run was made on the Stage 10 final source (2026-12-06, same day) and is still valid for the final source for that reason; "fresh" means re-run on the final tree.

| # | Gate | Command | Result | Evidence |
|---|---|---|---|---|
| 1 | Typecheck | `npm run typecheck` | PASS | fresh |
| 2 | Lint | `npm run lint` (`--max-warnings 0`) | PASS | fresh |
| 3 | Format | `npm run format:check` | PASS | fresh |
| 4 | Server unit | `npm run test --workspace server` | PASS 1274, 1 skipped | reused (Stage 10 final source) |
| 5 | Client unit | `npm run test --workspace client` | PASS 1002 | reused; the `src/app` subset (101) fresh after the comment change |
| 6 | Database, real replica set | `npm run test:db` | PASS 1376 in 33 files | reused |
| 7 | Build (client and server) | `npm run build` | PASS | fresh |
| 8 | Browser UI, stubbed API | `npm run test:ui -- <spec>` one spec at a time | PASS 769 runs | reused; inventory: a11y 161, captures 218, motion/responsive/shell 105, keyboard 115, touch 57, popups 26, dialogs 21, overlays 17, sorting 14, forms-table 15, production 12, smoke 6, fonts-network 2 |
| 9 | End to end, real server | `run-e2e-parts.ps1`, p01 to p13 | PASS 90 | reused |
| 10 | Dependency audit | `npm audit --omit=dev`; `npm audit` | 0 production; 1 low dev-only | fresh |
| 11 | Secret scan | tracked-file patterns | PASS (synthetic fixtures only) | fresh |
| 12 | Route access inventory | in gate 4 (`route-access.test.ts`, 54 routes) | PASS | reused |
| 13 | OpenAPI, 55 operations | in gate 4 (`docs.test.ts`) | PASS | reused |
| 14 | Initial JavaScript size | gzip of `index.html` entry and preloads | 268,065 B (limit 300 KB) | fresh |
| 15 | Security review | [report](STAGE_11_SECURITY_REVIEW.md) | PASS, 3 Low | independent, by reading |
| 16 | Financial integrity review | [report](STAGE_11_FINANCIAL_REVIEW.md) | PASS | independent, by reading, plus gate 6 |
| 17 | Architecture, database, UI review | [report](STAGE_11_CODE_REVIEW.md) | PASS, Medium documentation items resolved | independent, by reading |
| 18 | Documentation consistency | [traceability](STAGE_11_TRACEABILITY_MATRIX.md), README, 13 | PASS | fresh |

## Not executed (never reported as PASS)

AC-PERF-01 to 03 (p95), human accessibility audit, screen readers, zoom, Firefox and Safari, physical devices, GitHub Actions, owner manual checks (`OWNER_WAIVED`).

## Failures found and fixed in Stages 10 and 11

Stale tests (`production.spec.ts`, `customer-accounts.test.tsx`, `errors.test.ts`), an e2e selector ambiguity, a cold-start warm-up timeout (rerun unchanged), a stale README, and stale acceptance-criteria text. No product defect was found by the final review.

Logs: `<dev-root>\tools\verify-stage10\out` (outside the repository).
