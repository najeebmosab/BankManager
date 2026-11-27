# Project Status

Last updated: 2026-11-27

## Current state

- **Last completed stage:** 01 — Project foundation, closed by Stage 01 Closure ([stage report](../reports/STAGE_01_REPORT.md), [closure report](../reports/STAGE_01_CLOSURE_REPORT.md)).
- **Stage 01 checkpoint:** APPROVED by the owner on 2026-11-27 as the local commit `chore: complete and stabilize BankManager v2 foundation` on `rebuild/v2`. Not pushed; no push is authorized.
- **Currently approved stage:** none. **Waiting for the owner to decide the [Stage 02 readiness](../reports/STAGE_02_READINESS.md) items. Stage 02 has not started.**
- **Application code:** runnable skeleton only (client, server, `GET /health`, API documentation). No database, authentication, or business module.
- **Last local verification (before the commit; code unchanged since):** 30 client, 79 server, and 5 browser smoke tests, type check, lint, format check, build, and dependency audit passed on Node.js 24.8.0.
- The closure report and the readiness document describe the state before the commit approval. The decisions recorded in this file are newer.

## Owner decisions of 2026-11-27

| Decision | State |
|---|---|
| Create the local Stage 01 checkpoint | APPROVED |
| Push to GitHub | Not authorized |
| Keep using Node.js 24.8.0 temporarily | APPROVED. **The security risks are not resolved** ([closure report §5](../reports/STAGE_01_CLOSURE_REPORT.md#5-nodejs-security-assessment)) |
| Isolated Node.js 24.22.3 runtime | DEFERRED |
| Change global Node.js, npm, PATH, or other projects | Not authorized |
| Refusal of compressed request bodies | Kept in the code; **final policy approval pending** |

The refusal of compressed request bodies mitigates one advisory path (Brotli decompression of API request bodies) only. The specifications (10 §1, 11 §12, T-API-01) describe the implemented behaviour; that description is not a policy approval.

## Stages

| Stage | Name | Status |
|---|---|---|
| 00A | Read-only discovery | PASS (static only) |
| 00B | Repository preparation and documentation | PASS (documentation and repository only) |
| 01 | Project foundation and closure | PASS (local verification); GitHub Actions NOT_TESTED |
| 02 | Database foundation | Not approved, not started |
| 03–11 | See [development plan](../specifications/12_DEVELOPMENT_PLAN.md) | Not started |

## Repository

- Workspace: `C:\Dev\BankManager`; branch `rebuild/v2` with independent history; previous commit `8c26b86` (Stage 00B), followed by the Stage 01 checkpoint (`git log`); `origin` configured, **never fetched or pushed**. Do not fetch legacy branches ([ADR-004](../decisions/ADR-004-independent-rebuild-history.md)).
- Legacy: preserved in the original local clone, branches unchanged, local tags `legacy/v1-master` → `20d5077ec67935e20f069e5c2c68eccd9da47411`, `legacy/v1-refactor` → `212c47fc2362b38e8125d3f1acec5b93ea123eb1`. Do not modify it.

## Environment

- Node.js 24.8.0, npm 11.2.0, Windows 11. End-to-end tests run locally with `PLAYWRIGHT_CHANNEL=msedge`; Playwright Chromium 1.65.1 is not installed locally.

## Blockers and obligations

| Item | State |
|---|---|
| Legacy credential exposure ([audit §7](../specifications/02_LEGACY_PROJECT_AUDIT.md#7-security-findings-sanitized)) | OWNER_ACTION_REQUIRED |
| Publication of this repository | BLOCKED until remediation is confirmed and publication approved |
| Node.js 24.8.0 has known advisories; update to an isolated runtime ([closure report §6](../reports/STAGE_01_CLOSURE_REPORT.md#6-project-isolated-runtime-recommendation)) | DEFERRED by the owner; risk open |
| Compressed request body policy | OWNER_ACTION_REQUIRED |
| MongoDB environment | DEFERRED; comparison prepared, selection needed |
| Open items | OI-14, OI-19, OI-28, and the OI-24 body limit APPROVED; others PROPOSED, confirm by the stage in the [register](../specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register) |
| OI-27 account takeover through email change | Unresolved security issue; owner decision before Stage 05 |
