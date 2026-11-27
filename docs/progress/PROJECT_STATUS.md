# Project Status

Last updated: 2026-11-27

## Current state

- **Last completed stage:** 00B — Repository preparation and engineering documentation (see [report](../reports/STAGE_00B_REPORT.md) for status and evidence).
- **Currently approved stage:** none. **Waiting for owner approval before Stage 01.**
- **Application code:** none. No dependencies, builds, or application tests exist (NOT_APPLICABLE).

## Stages

| Stage | Name | Status |
|---|---|---|
| 00A | Read-only discovery | PASS (static only) |
| 00B | Repository preparation and documentation | PASS (documentation and repository only) |
| 01 | Project foundation | Not approved, not started |
| 02–11 | See [development plan](../specifications/12_DEVELOPMENT_PLAN.md) | Not started |

## Repository

- Workspace: `C:\Dev\BankManager`; branch `rebuild/v2` with independent history; `origin` configured, **never fetched or pushed**. Do not fetch legacy branches ([ADR-004](../decisions/ADR-004-independent-rebuild-history.md)).
- Legacy: preserved in the original local clone, branches unchanged, local tags `legacy/v1-master` → `20d5077ec67935e20f069e5c2c68eccd9da47411`, `legacy/v1-refactor` → `212c47fc2362b38e8125d3f1acec5b93ea123eb1`. Do not modify it.

## Blockers and obligations

| Item | State |
|---|---|
| Legacy credential exposure ([audit §7](../specifications/02_LEGACY_PROJECT_AUDIT.md#7-security-findings-sanitized)) | OWNER_ACTION_REQUIRED |
| Publication of this repository | BLOCKED until remediation is confirmed and publication approved |
| MongoDB environment | DEFERRED to Stage 02 |
| Open items OI-01..OI-26 | PROPOSED; confirm by the stage listed in the [register](../specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register) |
| OI-27 account takeover through email change | Unresolved security issue; owner decision before Stage 05 |
