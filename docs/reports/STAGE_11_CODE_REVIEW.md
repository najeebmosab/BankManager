# Stage 11 code, architecture, database and UI review

Independent read-only review (separate agent), 2026-12-06, by reading and grepping; the reviewer ran nothing. Evidence of execution is in the [test plan](STAGE_11_TEST_PLAN.md).

| # | Severity | Finding | Resolution |
|---|---|---|---|
| 1 | Medium | README status said the pages are placeholders | Fixed: rewritten |
| 2 | Medium | 13 said "no route-level splitting"; no Stage 10/11 results | Fixed: measured 268,065 B gzipped; stage tables added |
| 3 | Medium | AC-PERF-01 to 03 had no evidence | Recorded `NOT_TESTED`; deployment blocker |
| 4 | Medium | Old "Latest" bullets in PROJECT_STATUS and NEXT_TASKS contradict newer ones | Accepted: each is dated and marked "supersedes"; the newest entry is first |
| 5 | Medium | Modules import each other's internals without a public surface | Accepted for the educational scope; dependency direction is acyclic; recorded in the delivery report §1 |
| 6 | Low | Stale comment on `SECTION_MODULES` | Fixed |
| 7 | Low | `PlaceholderPage` remains in `ProfilePage` for the development preview and as a route fallback | Accepted: unreachable for real sections |
| 8 | Low | Finished financial operation records are never purged | Accepted; documented in the delivery report §4 |
| 9 | Low | Index catalogue was not compared with every query | Accepted: the database suite proves the indexes exist and Stage 06 to 10 added `explain` evidence for lists; full p95 measurement is `NOT_TESTED` |

Checked and fine: controller → service → model layering (no controller or route imports a model); no `any`, `@ts-ignore`, TODO/FIXME or `console.log` in non-test code; one justified `eslint-disable`; the showcase and development fixtures are excluded from production builds; the query cache is cleared at sign-out; ten collections with int64 money validators; unique indexes for every identifier; audit and ledger have no update or delete path.
