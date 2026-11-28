# Stage 03 — Resume plan

**Historical.** Stage 03 was resumed and completed on 2026-11-28; the current state is in the [final closure](../reports/STAGE_03_FINAL_CLOSURE.md).

Written 2026-11-27. Read with the [checkpoint](STAGE_03_SESSION_CHECKPOINT.md) (requirements and boundaries in §1) and the [review findings](STAGE_03_REVIEW_FINDINGS.md). Execution needs the owner's instruction to resume.

All commands run from `C:\Dev\BankManager` in Git Bash.

## Rules while executing

- One browser process at a time. Foreground runs with a 10-minute timeout; background tasks were stopped once for low memory.
- `audit.mjs` saves after each screen. Exit code **3** means unfinished: run the same command **without** `--reset` until exit code 0. Use `--reset` only on the first run after a code change. `BUDGET_SECONDS` shortens batches.
- Check free memory first. Do not close applications that may hold unsaved work; do not stop database or unrelated services.
- Write scripts with the file tool; large shell heredocs with mixed quotes failed twice.
- Do not run audits while a sub-agent uses a browser. Reviewers can read the saved captures instead.
- Fix everything before the expensive full runs, so that they run once.
- No commit, push, fetch, installation, database change, production frontend code, or Stage 04.

## Steps

### 1. Context recovery

Read `CLAUDE.md`, `PROJECT_STATUS.md`, `NEXT_TASKS.md`, the checkpoint, this plan, `docs/design/DESIGN_MASTER_REFERENCE.md`, `docs/design/DESIGN_APPROVAL_STATUS.md`. Then:

```bash
git rev-parse --abbrev-ref HEAD && git rev-parse HEAD && git status --porcelain
sha256sum -c docs/progress/STAGE_02_BASELINE.sha256 | grep -v ': OK$'
```

Accept: branch `rebuild/v2`, HEAD `1f1dc85…`, nothing staged, only `CLAUDE.md`, `PROJECT_STATUS.md`, `NEXT_TASKS.md` differ from the baseline.

### 2. Reviewer findings

Read [the findings](STAGE_03_REVIEW_FINDINGS.md); re-check line numbers. Accept: each finding located in code.

### 3. HIGH finding

`docs/design/prototype/js/screens/transactions.js` (about line 1063): replace the toast with wording that says the entry was removed from this tab, the outcome was never confirmed, it may have completed, and history must be checked before entering it again. Add a check to `tools/interaction.mjs` that no unknown or abandon path says "nothing was sent", "failed", or "no money moved". Accept: check passes.

### 4. Remaining findings

| Findings | Files | Accept |
|---|---|---|
| 2 | `screens/transactions.js`, `screens/accounts.js`, `component-catalog/forms-and-selection.md`, Q-01 | No list or picker depends on data API-16 does not return |
| 3 | `screens/transactions.js`, `tools/generate.mjs`, `tools/interaction.mjs` | A role with only an operation permission and `accounts.view` can recover; history controls are gated; question recorded |
| 4 | `js/shell.js`, `screens/transactions.js`, `interaction-specifications/financial-flows.md`, D-07 | Warning on every page; operation dialogs handle an unresolved entry; any block stricter than OI-24 listed as an owner decision |
| 8 and TXN-03 red alert | `screens/transactions.js` | "Found in history" path exists; unresolved states are amber |
| 9 | `screens/roles.js`, `screens/employees.js` (verify EMP-D3 first) | Close only beyond authority |
| 10, 11, 12 | `screens/employees.js`, `settings-profile.js`, `auth-system.js`, Q-10 | Wording matches the specifications |
| 7 | `js/studio.js` | Only listed sizes accepted; escaped |
| 5, 6 | `DESIGN_APPROVAL_STATUS.md`, `foundations/typography.md`, step 8 | D-04 matches the prototype; no link to a missing file |

Then: `npx prettier --write docs/design && npx eslint docs/design && node docs/design/prototype/tools/smoke.mjs`. Accept: 0 lint errors, 0 smoke problems.

### 5. Responsive and accessibility verification

```bash
node docs/design/prototype/tools/audit.mjs layout --reset   # then without --reset until exit 0
AXE_PATH="<local session scratchpad>/scratchpad/s03/ext/axe/package/axe.min.js" \
  node docs/design/prototype/tools/audit.mjs axe --reset    # then without --reset until exit 0
```

Dependency: `axe-core` 4.14.1. If the file is gone, fetch the package archive into a new temporary folder (`npm pack axe-core@4.14.1`), verify the archive against the integrity value below, and extract it; do not install it. If that is not authorized, record `NOT_TESTED`.
Integrity: `sha512-FHfa+lmNjQZfJz1q8wKqIDwC6DExcHt/pkjNQb09a3NPjCKg2rhu5qb2S4r76ASyFNNtuFooJpZe37OgudVGtQ==`.

Accept: 65 screens layout and 71 screens axe complete; only documented table scrolls; 0 violations; 0 script errors. Also decide on ROL-03 and the 19px chart table at 320.

### 6. Interaction and financial flows

```bash
node docs/design/prototype/tools/interaction.mjs
```

Add checks for the fixed findings (recovery permissions, wording, studio size values, Studio controls). Accept: 0 failures, 0 script errors.

### 7. Screenshots and visual inspection

```bash
node docs/design/prototype/tools/audit.mjs shots --reset    # then without --reset until exit 0
```

Inspect by contact sheets (recreate `montage.mjs` if the scratchpad is gone: an HTML grid of captures rendered to PNG): all screens at 1440 and 390, important states, representative screens at tablet, 1920, 2560, 3440, 3840 and landscape, wireframes, and the Studio. Record what was actually seen in `docs/design/quality/visual-inspection.json` as `{"<ID>": {"widths": [..]}}` (read by `generate.mjs`). Accept: defects fixed and affected captures retaken.

### 8. References, manifest, quality documents

Write `tools/check-links.mjs` (relative links and anchors in `docs/**/*.md` and design HTML). Write `quality/DESIGN_QA_MATRIX.md` and `quality/ACCESSIBILITY_REVIEW.md` from saved results only, separating automated, inspected, and untested. Then:

```bash
node docs/design/prototype/tools/build-tokens.mjs
node docs/design/prototype/tools/generate.mjs
npx prettier --write docs/design && npx eslint docs/design
node docs/design/prototype/tools/check-links.mjs
```

Accept: manifest and matrices generated after the last audit; 0 broken links; master reference links every authoritative reference.

Investigate the secrets-folder violation from [the recorded review](../reports/STAGE_02_SECURITY_REVIEW.md#rule-breach-during-verification) and repository evidence only. Never open the secrets folder, `.local`, database files or logs, and do not run the Stage 02 scratchpad scripts. Record result and owner action.

### 9. Independent final reviews

Sequentially: (a) UI/UX, visual, responsive, accessibility, and QA review of the saved captures and code (never done yet); (b) re-review of the fixes for findings 1–12 plus business, API, security, and documentation compliance. Read-only reviewers. Fix, retest, and have material fixes re-reviewed; state anything not re-reviewed. Append reports to the findings file.

### 10. Final report

```bash
npm run lint && npm run format:check
sha256sum -c docs/progress/STAGE_02_BASELINE.sha256 | grep -v ': OK$'
git status --porcelain
```

Write `docs/reports/STAGE_03_DESIGN_REPORT.md` with the contents listed in checkpoint §1; update `PROJECT_STATUS.md` and `NEXT_TASKS.md`. Accept: every claim backed by a current result; evidence-based statuses.

### 11. Owner inspection

Give the owner, in Arabic: Studio path `C:\Dev\BankManager\docs\design\prototype\index.html`, decisions D-01 onwards, specification questions, limitations, the pending Stage 02 checkpoint, and Git status. Leave the design `OWNER_APPROVAL_REQUIRED` and stop.
