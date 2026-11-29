# Stage 03B closure — resumable checkpoint

**Superseded** on 2026-11-29 by the [session checkpoint](STAGE_03B_SESSION_CHECKPOINT.md) and [resume plan](STAGE_03B_RESUME_PLAN.md); kept as an intermediate record.

Started 2026-11-29 on `rebuild/v2` over `61ccc34`. Nothing was committed at that time. Resume from the first item that is not done; do not restart finished work.

## Baseline before closure work

| Item | Value |
|---|---|
| Browser suite | 423 passed, 11 failed (434) |
| Client / server tests | 300 / 337 passed |
| Build | `index.js` 687.86 kB (218.42 gzip), `index.css` 48.37 kB (10.59 gzip), one JavaScript chunk, warning |
| Pre-closure copy of sources, docs, build, and screenshots | session scratchpad `pre-closure/` (temporary, not in Git) |

## Work items

| # | Item | Owner | State |
|---|---|---|---|
| 1 | Mobile record-list sorting | agent: data table | Done; browser spec 14/14 |
| 2 | Safe error reporting (L9) | agent: security | Done; unit tests pass |
| 3 | Bundle analysis and splitting | agent: architecture | Done; initial JS 609.54 kB, no size warning |
| 4 | Accessibility: 11 failing tests | main | Done; open states 51/51, popup spec 26/26 |
| 5 | Typography 20px | main | Done in code and specification; visual check pending |
| 6 | Interface wording | main | Done |
| 7 | Second independent review and design consistency | agents | In progress |
| 8 | Final verification in small batches | main | Pending |
| 9 | Screenshots and evidence | main | Pending |
| 10 | Reports and documentation | main | Pending |

## Verification batches

Run one at a time, one worker. Copy `test-results/ui-reports/results.json` to `test-results/ui-reports/closure/<batch>.json` after each.

| Batch | Command | Result |
|---|---|---|
| combined static checks, client tests (before review) | typecheck, lint, format, vitest | PASS, 374/374 |
| intermediate | a11y states; popups; sorting; interaction | 51/51; 26/26; 14/14; 56/58 then overlays fixed |
