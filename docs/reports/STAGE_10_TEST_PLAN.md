# Stage 10 test plan and manifest

## 1. Coverage

| Requirement | Evidence |
|---|---|
| T-DOM-08 settings read, read-only currency and zone | `settings-audit.db.test.ts`, `system-pages.test.tsx`, e2e p13 |
| T-DOM-09 audit filtering, read only, atomic writes, activity absent without `auditLogs.view` | `settings-audit.db.test.ts` (34 tests), `route-access.test.ts`, `customer-profile.test.tsx`, e2e p13 |
| T-DOM-11, 12 own profile and password | `system-pages.test.tsx`, existing Stage 04 auth tests, e2e journey |
| T-SEC-26 redacted, complete audit entries | `audit-writer.test.ts`, DB tests (redaction passthrough), `ChangeDiff` tests |
| Permission matrix, deny by default | `route-access.test.ts` (54 guarded routes) |
| OpenAPI | `docs.test.ts` (55 operations) |
| UI: axe, responsive 320/390/768/1440, keyboard, touch, captures | `tests/ui` with the new routes in `ALL_ROUTES`, stubbed API in `session.ts` |

## 2. Commands and results

All run on 2026-12-06, final source commit `1c661a2` plus the documents.

| Gate | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | PASS |
| Lint | `npm run lint` (`--max-warnings 0`) | PASS |
| Format | `npm run format:check` | PASS |
| Server unit | `npm run test --workspace server` | PASS 1274, 1 skipped |
| Client unit | `npm run test --workspace client` | PASS 1002 |
| Database | `npm run test:db` | PASS 1376 |
| Build | `npm run build` | PASS |
| UI (stubbed API) | `npm run test:ui -- <spec>` one spec at a time | PASS 769 runs: a11y 161, captures 218, motion/responsive/shell 105, keyboard 115, touch 57, popups 26, dialogs 21, overlays 17, sorting 14, forms-table 15, production 12, smoke 6, fonts-network 2 |
| End to end | `run-e2e-parts.ps1` p01 to p13 | PASS 90 (23, 14, 1, 5, 5, 6, 4, 5, 3, 5, 8, 5, 6) |

## 3. Failures found and fixed during the stage

- Stale tests: `production.spec.ts` (`/settings` no longer a placeholder), `customer-accounts.test.tsx` (Activity tab), `errors.test.ts` (404 sample), placeholder route tests.
- Warm-up timeout of the keyboard batch on a cold dev server: rerun unchanged, 115 passed (environment, not a defect).
- E2E selector ambiguity (`Settings saved` also in the live region): made exact.
- Independent review fixes: SettingsPage no longer discards unsaved input on refetch; `ChangeDiff` keys by raw field name; comment on concurrency corrected.

## 4. Manifest

Logs and summaries are kept in `<dev-root>\tools\verify-stage10\out` (outside the repository): `gates-summary.txt` and one log per gate.
