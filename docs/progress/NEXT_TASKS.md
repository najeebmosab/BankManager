# Next Tasks

No implementation is authorized. Wait for the owner's explicit approval.

## Owner

1. Give the final policy decision on refusing compressed request bodies ([closure report §12](../reports/STAGE_01_CLOSURE_REPORT.md#12-implemented-fixes)). The mitigation stays in place meanwhile.
2. Complete the legacy credential remediation and confirm it ([closure report §21](../reports/STAGE_01_CLOSURE_REPORT.md#21-owner-actions-required); required before any publication).
3. Decide the [Stage 02 readiness](../reports/STAGE_02_READINESS.md) items: OI-01, 04, 10, 12, 21, 22, the remaining parts of 24, the specification gaps, and the MongoDB environment.
4. Approve Stage 02.

## Deferred

- Isolated Node.js 24.22.3 runtime ([closure report §6](../reports/STAGE_01_CLOSURE_REPORT.md#6-project-isolated-runtime-recommendation)). Node.js 24.8.0 is retained temporarily and its risks stay open. Revisit before connecting to any remote service, before Stage 04 authentication work, and before any deployment or publication.
- Optional download of the Playwright Chromium build, about 349 MB (closure report §10).

## Stage 02 — only after approval

1. Verify repository, branch, and status.
2. Propose exact database-related versions and any installation, and wait for approval.
3. Nine models, validation, indexes, replica set, transaction runner, money and identifier utilities, reference-data seeds.
4. Tests listed for Stage 02 in [12](../specifications/12_DEVELOPMENT_PLAN.md), including T-CON-05 and T-SEC-18; review; report; stop.

## Later decisions

- Before Stage 04: confirm the development proxy part of OI-25 if the client then calls the API.
- Before the first write endpoint: decide whether non-JSON content types are refused.
- Before Stage 05: decide the unresolved security issue **OI-27** (account takeover through an email change).
- After the first push, if ever approved: verify the GitHub Actions jobs; they have never run.
