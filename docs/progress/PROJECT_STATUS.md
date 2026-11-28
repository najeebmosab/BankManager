# Project Status

Last updated: 2026-11-28

## Current state

- **Last closed stage:** 02 — Database foundation, closed on 2026-11-28 ([final closure](../reports/STAGE_02_FINAL_CLOSURE.md), [stage report](../reports/STAGE_02_REPORT.md)). Local commit; not pushed.
- **Design:** the owner approved the visual design on 2026-11-28 as inspected in package 0.1.0; the 0.2.0 financial safety change is not yet approved ([final closure](../reports/STAGE_03_FINAL_CLOSURE.md), [approval status](../design/DESIGN_APPROVAL_STATUS.md)). Stage 03 against its original plan is PARTIAL. A later financial safety change awaits the owner's inspection. Local commit; not pushed.
- **Current work:** none authorized. Next: Stage 03B, planned only ([plan](STAGE_03B_PLAN.md)).
- **Application code:** client and server skeleton, `GET /health`, API documentation, and the database foundation (nine collections, money, transaction runner, seeds, local tooling with credential rotation). No authentication or business service.
- **Last verification (2026-11-28):** 30 client, 337 server, 704 database, and 5 browser tests, type check, lint, format check, build, and dependency audit passed on Node.js 24.8.0 with MongoDB 8.0.38. GitHub Actions NOT_TESTED.

## Stage 02 decisions

OI-01, 04, 10, 12, 21, 22, 24, 27, the MongoDB environment ([ADR-011](../decisions/ADR-011-mongodb-environment-selection.md)), and retaining the refusal of compressed request bodies are APPROVED ([report §3](../reports/STAGE_02_REPORT.md#3-approved-decisions)).

## Owner decisions of 2026-11-27

| Decision | State |
|---|---|
| Create the local Stage 01 checkpoint | APPROVED |
| Push to GitHub | Not authorized |
| Keep using Node.js 24.8.0 temporarily | APPROVED. **The security risks are not resolved** ([closure report §5](../reports/STAGE_01_CLOSURE_REPORT.md#5-nodejs-security-assessment)) |
| Isolated Node.js 24.22.3 runtime | DEFERRED |
| Change global Node.js, npm, PATH, or other projects | Not authorized |
| Refusal of compressed request bodies | APPROVED to retain (Stage 02 instruction) |

The refusal of compressed request bodies mitigates one advisory path (Brotli decompression of API request bodies) only.

## Stages

| Stage | Name | Status |
|---|---|---|
| 00A | Read-only discovery | PASS (static only) |
| 00B | Repository preparation and documentation | PASS (documentation and repository only) |
| 01 | Project foundation and closure | PASS (local verification); GitHub Actions NOT_TESTED |
| 02 | Database foundation | PASS (local verification), closed 2026-11-28; GitHub Actions NOT_TESTED |
| 03 | Design (production shell of the plan deferred) | PARTIAL: design visually approved and closed 2026-11-28; production part moved to 03B |
| 03B | Production design system and application shell | Planned; not started, not authorized |
| 04–11 | See [development plan](../specifications/12_DEVELOPMENT_PLAN.md) | Not started |

## Repository

- Workspace: `C:\Dev\BankManager`; branch `rebuild/v2` with independent history; previous commit `8c26b86` (Stage 00B), followed by the Stage 01 checkpoint, the Stage 02 commit, and the design commit; `origin` configured, **never fetched or pushed**. Do not fetch legacy branches ([ADR-004](../decisions/ADR-004-independent-rebuild-history.md)).
- Legacy: preserved in the original local clone, branches unchanged, local tags `legacy/v1-master` → `20d5077ec67935e20f069e5c2c68eccd9da47411`, `legacy/v1-refactor` → `212c47fc2362b38e8125d3f1acec5b93ea123eb1`. Do not modify it.

## Environment

- Node.js 24.8.0, npm 11.2.0, Windows 11. End-to-end tests run locally with `PLAYWRIGHT_CHANNEL=msedge`; Playwright Chromium 1.65.1 is not installed locally.

- MongoDB 8.0.38 and mongosh 2.14.3 under `C:\Dev\tools`; data and secrets under `C:\Dev\data\bankmanager` ([local setup](../database/09_LOCAL_DATABASE_SETUP.md)). Instances are stopped when not in use.

## Blockers and obligations

| Item | State |
|---|---|
| Legacy credential exposure ([audit §7](../specifications/02_LEGACY_PROJECT_AUDIT.md#7-security-findings-sanitized)) | OWNER_ACTION_REQUIRED |
| Publication of this repository | BLOCKED until remediation is confirmed and publication approved |
| Rotate the local database credentials ([security checkpoint §2](../reports/FINAL_SECURITY_CHECKPOINT.md#2-secrets-folder-violation-and-rotation)) | OWNER_ACTION_REQUIRED |
| Node.js 24.8.0 has known advisories; update to an isolated runtime ([closure report §6](../reports/STAGE_01_CLOSURE_REPORT.md#6-project-isolated-runtime-recommendation)) | DEFERRED by the owner; risk open |
| Open items | Approved items and the remaining PROPOSED ones are in the [register](../specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register) |
| Inspect the safety change on `TXN-03` and the financial dialogs | OWNER_ACTION_REQUIRED |
| Decide [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md), D-07 access rule, D-08, D-12, Q-11, Q-12 | OWNER_ACTION_REQUIRED before Stage 08 |
| OI-27 employee email immutability | Decided; enforcement in APIs and T-SEC-27 due in Stages 04 and 05 |
