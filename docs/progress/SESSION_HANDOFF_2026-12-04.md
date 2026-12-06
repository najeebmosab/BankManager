# Session handoff — 2026-12-04 (night)

> **Superseded on 2026-12-05:** Stage 08 is closed with owner acceptance exceptions ([final closure](../reports/STAGE_08_FINAL_CLOSURE_REPORT.md)); Stage 09 is authorized.

## State

- **Stage 08 is ENGINEERING COMPLETE and READY FOR OWNER MANUAL ACCEPTANCE.** It is not closed.
- Documents: [stage report](../reports/STAGE_08_REPORT.md), [manual checklist](../reports/STAGE_08_MANUAL_ACCEPTANCE_CHECKLIST.md), [test manifest](../reports/STAGE_08_TEST_PLAN.md#4-execution-manifest-filled-during-execution).
- Branch `rebuild/v2`. Local checkpoints:
  - `6aedec0` backend after G1
  - `ec5845a` demo data
  - `391c39a` screens
  - `9e8b679` end-to-end and G2
  - the G3 checkpoint that follows them
- Nothing is pushed. There is no closure commit.

## Evidence

- `<dev-root>\tools\verify-stage08\out\g3-ui3`: the final fresh runs, with `gates-summary.txt`, the logs, and the union lists.
- `<dev-root>\tools\verify-stage08\out\g3-resume`: earlier fresh runs, reused only where the manifest gives the reason.
- `<dev-root>\tools\verify-stage08\captures-g3`: 80 captures and `report.jsonl`.

## Resume rules

- The runners are `run-gate.ps1` (memory guard: 450 MB sustained for 15 s), `run-ui-parts.ps1`, and `run-e2e-parts.ps1`. Run them one at a time.
- A full `test:ui` takes about 55 minutes in 7 batches; a full `test:e2e` takes about 25 minutes in 10 parts.
- The Claude Code harness stops background shells when memory is low and the session is idle. Wait in the foreground for a batch to finish rather than leaving a long background chain unattended.
- The development database has not yet been provisioned for Stage 08. The owner does it after a backup (checklist §1). The agent never copies database files.
- `db:seed-demo` has never been run on the development database.

## Next

1. The owner runs the checklist and decides on the visual acceptance (check 25).
2. Only on the owner's acceptance:
   - write the acceptance and final closure reports;
   - make the local closure commit;
   - do not push;
   - do not start Stage 09.
