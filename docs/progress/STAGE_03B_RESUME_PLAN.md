# Stage 03B — resume plan

**Completed** on 2026-11-29; do not execute again. Current state: [final closure](../reports/STAGE_03B_FINAL_CLOSURE.md). Kept as a record.

Saved 2026-11-29. Facts and results: [session checkpoint](STAGE_03B_SESSION_CHECKPOINT.md). **Do not restart the stage or redo finished work.**

## 1. Read first

1. `CLAUDE.md`
2. [Session checkpoint](STAGE_03B_SESSION_CHECKPOINT.md), then this file
3. [PROJECT_STATUS](PROJECT_STATUS.md), [NEXT_TASKS](NEXT_TASKS.md), [STAGE_03B_PLAN](STAGE_03B_PLAN.md)
4. [Design master reference](../design/DESIGN_MASTER_REFERENCE.md), [approval status](../design/DESIGN_APPROVAL_STATUS.md), `DESIGN_MANIFEST.json`
5. The five `docs/reports/STAGE_03B_*.md` reports (pre-closure state) and [security checkpoint](../reports/FINAL_SECURITY_CHECKPOINT.md)

Then verify: branch `rebuild/v2`, HEAD `61ccc34`, `git status` matches the checkpoint, no project process is listening. Stop and report unexpected changes.

## 2. Done (do not repeat)

Mobile sorting; L9; bundle optimization; accessibility fixes; typography; wording; second code review; design review; fixes of their actionable findings; static checks; client and server tests; dependency audit; browser batches 1 and 2.

Batches 1 and 2 stay valid **while no file under `client/` or `tests/ui/` changes**. If one changes, re-run the affected batches.

## 3. Exact next task

Run browser batch 3: `responsive.spec shell.spec`.

## 4. Remaining sequence

1. Finish browser batches, one at a time:

   | Batch | Command (from the repository root) |
   |---|---|
   | 3 layout | `npm run test:ui -- responsive.spec shell.spec` |
   | 4 touch | `npm run test:ui -- touch.spec` |
   | 5 keyboard | `npm run test:ui -- keyboard.spec` |
   | 6 popups and sorting | `npm run test:ui -- popups.spec sorting.spec` |
   | 7 production and smoke | `npm run test:ui -- --project=production --project=smoke` |
   | 8 captures | `npm run test:ui -- captures.spec` |

   After each: copy `test-results/ui-reports/results.json` to `test-results/ui-reports/closure/<batch>.json` and record the result in the checkpoint. Check the test total with `npx playwright test -c playwright.ui.config.ts --list` and make sure every listed test ran.
2. Fix any failure at its cause; never weaken a test or disable a rule.
3. Manual keyboard and accessibility-tree review: read `test-results/ui-reports/accessibility-tree.jsonl` (written by batch 6); walk menus, tooltips, dialogs, native select, and the sort control by keyboard in a headed browser; check the open native select (option colours) and the short-height dialog scrolling. Report only what was really checked; screen readers stay NOT_TESTED.
4. Short independent read-only re-review of the post-review fixes: `SelectInput.tsx` fallback, `query-client.ts` refusal filter, `select.tsx` option colours, `SearchInput` and `FilterBar` layout (and anything fixed after step 1).
5. Visual verification: compare captures with the approved design (desktop shell, collapsed sidebar, tablet rail, drawer, typography, forms, dialogs, tables, record lists with sorting, feedback, menus and selects). Re-run `measure.cjs` (needs a dev server on port 5175) and build side-by-side sheets with `sheet.cjs`; both are in `.local/stage-03b-closure-evidence.zip` (extract outside the repository). Save focused evidence under `docs/reports/evidence/stage-03b/`, keeping the earlier sheets labelled as pre-closure.
6. Final checks on the final code: `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test`, `npm run build`; measure the bundle (file bytes and Node gzip) against the baseline in the checkpoint; confirm the showcase is absent from `client/dist`; `npm audit`, `npm audit --omit=dev`, `npm audit signatures`, `npm ls --all`.
7. Documentation (checkpoint section 9). Keep previous results visibly separate from final ones.
8. Check documentation links (`linkcheck.cjs` in the archive), `git status`, leftover processes; then give the Arabic summary and **stop at the owner approval gate**.

## 5. Outstanding reports

Update: `STAGE_03B_REPORT`, `_TEST_MATRIX`, `_VISUAL_COMPARISON`, `_CODE_REVIEW`, `_DEPENDENCY_REPORT`. Create: `STAGE_03B_FINAL_CLOSURE`, `_ACCESSIBILITY_REPORT`, `_BUNDLE_ANALYSIS`.

The final Arabic summary must contain: implemented; fixed; test results before and after; bundle before and after; accessibility findings and final status; review results; risks and limitations; report paths; screenshot and evidence paths; Git status; commands and URLs for inspection; Stage 04 readiness.

## 6. Final acceptance criteria

All required work implemented; accessibility failures resolved or awaiting documented owner acceptance; mobile sorting verified; L9 resolved; bundle measured; independent review complete; applicable verification passes; reports and permanent evidence complete; risks documented; **owner visual inspection and approval obtained**. Until then the stage is not closed. No full WCAG claim.

## 7. Limited memory (8 GB)

- One expensive command at a time; one Playwright worker; one browser; never run agents' tests during a browser batch.
- Check free memory before each batch; stop only project-owned processes.
- Record progress after each batch so an interruption costs one batch.
- In Git Bash, do not start `python -` without input: it waited on the terminal once and blocked a command.

## 8. Boundaries

No commit, push, fetch, pull, merge, or rebase. No database writes or credential changes. Never open secrets. No `test:db` or `test:e2e`. No new dependency without approval. No global Node.js change. No authentication or banking endpoint. **Do not start Stage 04.**

## Open the work for inspection

`npm run dev:client` from `C:\Dev\BankManager`, then http://localhost:5173/ , http://localhost:5173/showcase , and http://localhost:5173/settings?permissions=customers.view . Stop with Ctrl+C.

## Working tree when saved

`git status --porcelain -uall`: 250 entries — 27 modified, 4 deleted, 219 untracked; nothing staged. Branch `rebuild/v2`, HEAD `61ccc34`.
