# Next Tasks

No implementation is authorized. Wait for the owner's explicit approval.

## Owner

1. Complete the legacy credential remediation and confirm it (required before any publication).
2. Review the Stage 00B report and the specifications.
3. Approve or change the open items due in Stage 01: **OI-14** (API documentation routes), **OI-19** (health check).
4. Decide the Node.js version policy (24.8.0 observed locally; any update needs approval).
5. Approve Stage 01.

## Stage 01 — only after approval

1. Verify repository, branch, and clean status.
2. Check official compatibility; propose exact package versions and any additional library with reasons.
3. Create npm Workspaces, client and server skeletons, environment validation, scripts, ESLint, Prettier, test runners, CI workflow file, `GET /health` (API-50), OpenAPI assembly with Swagger UI, T-DOM-13.
4. Run build, type check, lint, tests, and dependency audit; review; report; stop.

Details: [12_DEVELOPMENT_PLAN.md](../specifications/12_DEVELOPMENT_PLAN.md).

## Later decisions

- Stage 02: select the MongoDB environment (ADR-011) and confirm OI-01, 04, 10, 12, 21, 22, 24.
- Before Stage 05: decide the unresolved security issue **OI-27** (account takeover through an email change).
