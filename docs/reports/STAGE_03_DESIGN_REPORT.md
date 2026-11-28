# Stage 03 — Design report

> Historical record of the package before the owner's approval. Superseded by the [final closure](STAGE_03_FINAL_CLOSURE.md): approval state, financial behaviour, counts, and results changed.

| Item | State |
|---|---|
| Date | 2026-11-28 |
| Scope | Design only, as requested by the owner on 2026-11-27 and 2026-11-28 |
| Design package 0.1.0 | Complete and ready for the owner's visual inspection: **OWNER_APPROVAL_REQUIRED** |
| Stage 03 as planned in [12](../specifications/12_DEVELOPMENT_PLAN.md#stage-03--design-system-and-application-shell) | **PARTIAL**: the production shell, components, and their tests are deferred |
| Production code, database | Not changed by Stage 03 |
| Git | Nothing staged, committed, or pushed |

Open the Design Studio from disk: `C:\Dev\BankManager\docs\design\prototype\index.html`. It needs no server, network, or database. Start of the record: [design master reference](../design/DESIGN_MASTER_REFERENCE.md). Decisions: [approval status](../design/DESIGN_APPROVAL_STATUS.md).

## 1. Package

| Item | Count |
|---|---:|
| Registered prototype screens | 71 (65 product screens and 6 component reference screens) |
| Product screens | 39 pages and subviews, 24 dialogs, 2 state views |
| Product states | 432, of which 218 belong to dialogs |
| Components named in page specifications | 58 ([usage](../design/component-catalog/USAGE.md)) |
| Page specifications | 65 |
| Wireframes | 130 (desktop and mobile) |
| Screenshots | 599, including 85 touch captures and 5 role captures |
| Responsive captures | 280 |
| Token contrast pairs | 35 |

Counts of screens and states come from `generate.mjs`; see the [screen inventory](../design/information-architecture/screen-inventory.md).

| Folder under `docs/design/` | Content |
|---|---|
| `prototype/` | Studio, prototype, screen definitions (source of truth), tools, vendored Inter and Lucide notices |
| `tokens/`, `foundations/` | Tokens, colour, type, spacing, motion, iconography, accessibility |
| `information-architecture/`, `interaction-specifications/` | Inventory, navigation, journeys, global, dialog, and financial behaviour |
| `component-catalog/`, `page-specifications/` | Components and per-screen specifications |
| `wireframes/`, `high-fidelity/`, `screenshots/`, `responsive-layouts/` | Visual references |
| `handoff/` | Implementation guide and matrices |
| `quality/` | QA matrix, accessibility review, responsive matrix, saved results |
| `references/` | Research report, sources, moodboard |

## 2. Verification results

All design results are for prototype source `a60b9684ca33f036`, run one category at a time on 2026-11-28 in installed Microsoft Edge, headless. Details: [QA matrix](../design/quality/DESIGN_QA_MATRIX.md).

| Check | Status | Result |
|---|---|---|
| Smoke | PASS | 71 screens, 1,586 renders, 0 problems (console output, not saved in the repository) |
| Interaction | PASS | 397 checks in 11 groups, 0 failed, 0 script errors; 107 cover recovery and 48 the financial flows |
| Responsive layout | PASS | 65 screens, 5,062 renders, 0 script errors; the only findings are 112 intended sideways scrolls inside table regions |
| axe 4.14.1 | PASS | 71 screens, 876 scans, 0 violations. Undetermined: `color-contrast` 245 nodes and `skip-link` 1, not reviewed one by one |
| Touch emulation, 44px targets | PASS | 65 screens, 864 renders; only 12 intended table scrolls |
| Captures | PASS | 879 files, 0 script errors |
| Token contrast | PASS | 35 pairs, 0 failing (computed) |
| Visual inspection | PARTIAL | By the main agent on reduced contact sheets; not at full size and not by a person ([method](../design/quality/DESIGN_QA_MATRIX.md#visual-inspection)) |
| Documentation links | PASS | `check-links.mjs`, 0 broken, no design reference unlinked from the master reference |

### Repository checks

| Command | Status | Result |
|---|---|---|
| `npm run typecheck` | PASS | |
| `npm run lint` | PASS | |
| `npm run format:check` | PASS | Markdown is excluded by `.prettierignore` |
| `npm run test` | PASS | 30 client and 326 server tests |
| `npm run build` | PASS | Writes ignored `dist` folders |
| `npm run test:db` | NOT_TESTED | It changes the test database, which this request excluded. Stage 03 changed no server code |
| `npm run test:e2e` | NOT_TESTED | It starts the local database |
| Dependency audit | NOT_TESTED | Needs a remote service; no dependency changed in Stage 03 |

## 3. Responsive results

Automated checks ran at 320, 360, 375, 390, 414, 430, 480, 600, 640, 768, 820, 1024, 1280, 1366, 1440, 1536, 1920, 2560, 3440, and 3840 CSS pixels, with landscape, short-height, and zoom-equivalent sizes for dialogs and transaction screens. Which widths were also seen by eye is recorded per screen in the [responsive matrix](../design/quality/RESPONSIVE_TEST_MATRIX.md): every viewport for 14 representative screens, 390 and 1440 for the others.

## 4. Accessibility results

Target WCAG 2.2 AA. **No conformance claim.** Automated checks, focus and dialog behaviour, and reflow passed; screen readers, other browsers, real devices, browser zoom controls, forced colours, and review by people are NOT_TESTED. See the [accessibility review](../design/quality/ACCESSIBILITY_REVIEW.md).

## 5. Financial safety

Rules: [implementation guide](../design/handoff/IMPLEMENTATION_GUIDE.md#financial-safety-applies-to-every-money-screen) and [financial flows](../design/interaction-specifications/financial-flows.md). Evidence: the `recovery` and `financial` interaction groups, against a simulated server.

| Requirement | Prototype behaviour |
|---|---|
| An unresolved operation is never shown as failed or unsent | Amber "may or may not have been completed"; a retry error keeps the entry |
| Elapsed time or absence from history authorize nothing | No abandonment; no new key; the identical operation stays blocked |
| Release needs evidence | A returned transaction, a record the employee confirms in history, or a definitive rejection with no unresolved attempt |
| Reload and browser history | A sent entry and its block survive; no return to an unsent review; a receipt shows only its own request |

### D-13: conflict with the specifications (owner decision)

[05 §7](../specifications/05_UI_UX_SPECIFICATION.md#7-financial-review-flow) draws an abandonment path and [T-FIN-27](../specifications/13_ACCEPTANCE_CRITERIA.md) names "abandonment only after the wait and confirmation". The design offers none, following the closure instruction of 2026-11-28. Neither specification was edited; both need an owner-approved amendment before Stage 08, or the design must change.

- **Cost:** an operation that was never recorded and that retries keep refusing stays unresolved, and blocks an identical one, until the browser tab is closed.
- **Residual risk:** "Found it" is the employee's own comparison with a history record. Marking an identical earlier operation as found removes the entry and its block while the real outcome is unknown (removed by the [final closure](STAGE_03_FINAL_CLOSURE.md)).

## 6. Defects found and fixed

Full records: [review findings](../progress/STAGE_03_REVIEW_FINDINGS.md). Earlier defects: [checkpoint §7](../progress/STAGE_03_SESSION_CHECKPOINT.md#7-defects-found-and-fixed).

| Defect | Severity | Disposition |
|---|---|---|
| Abandoning an unknown request reported "Nothing was sent" | HIGH | Removed together with abandonment |
| Money dialogs opened already filled in | HIGH | Dialogs open empty, except a context account |
| Automated checks did not cover touch, vertical clipping, or most states | HIGH | Checks extended; they then found 40px touch targets, fixed |
| Only the example withdrawal was held; deposit or transfer could be repeated | HIGH | Every sent request is held and blocks its replacement |
| Browser Back after Confirm offered an unsent review | HIGH | Fixed |
| A receipt could report an open or unsent request as recorded | HIGH | Receipt bound to its request |
| Reload lost the replacement block; entry identifiers were reused | MEDIUM | Entries stored for the tab session; identifiers never reused |
| Retry shown as a lookup; key conflict invited a replacement; server errors claimed nothing was saved | MEDIUM | Wording and states corrected |
| Focus return, account picker clipping and hidden selection, validation in two rounds, silent status regions, tablet rail without labels, receipts pointing to other records, sort order, row targets, phone record hierarchy | MEDIUM | Fixed |
| Permission gating of recovery, customer status the API does not return, audit tools reusing old results, unchecked screens counted as checked | MEDIUM | Fixed |
| Customer report chart overflow | Found in verification | Fixed before the final runs |
| Overlapping wrapped tabs and wrong active tab in wireframes | Found in the first visual check of wireframes | Fixed in `wireframe.mjs`, wireframes regenerated |

### Not changed

| Item | Reason |
|---|---|
| States opened by their address after a reload may fall back to the first open entry or an example (LOW) | Reachable only by typed or Studio addresses |
| Some tables show fewer columns at 1024 than the phone record list | Documented column priorities |
| Header controls sit at the edges on very wide screens | Taste; owner may revise |
| Employee and role save messages show the error code, customer messages the request ID | Remaining inconsistency |

## 7. Reviews

| Review | Subject | Result |
|---|---|---|
| 1 | Business rules, API, security, documentation | 1 HIGH, 5 MEDIUM, 6 LOW |
| 2 | Re-review of review 1 fixes | 0 HIGH, 3 MEDIUM, 10 LOW |
| 3 | Interface, visual, responsive, accessibility, quality evidence | 2 HIGH, 11 MEDIUM, 9 LOW |
| 4, rounds 4–8 | Final review of the fixes and their follow-ups | 3 HIGH and further MEDIUM and LOW items; round 8 found no new HIGH or MEDIUM |

Reviews were read-only sub-agents; none ran the prototype or a test. The roles requested for review were combined. **Not independently reviewed:** the wireframe tool fix, the quality documents, and this report and the progress documents.

## 8. Secrets-folder violation

Investigated from the recorded review and repository evidence only; no secrets folder, `.local` content, database file, or log was opened.

- Record: [Stage 02 security review](STAGE_02_SECURITY_REVIEW.md#rule-breach-during-verification). Two temporary verification scripts read credential, key, and development environment files more than once. The record states that values stayed in memory or went to the local server, and that only counts and statuses were printed. This cannot be re-verified here.
- No file of a `secrets` or `.local` folder is tracked, untracked and unignored, or present in Git history. `.gitignore` covers `.env`, `*.key`, `.local/`, `*.keyfile`, `*.app.env`, and `*.owner.env`.
- Credential-shaped connection strings appear in two server test files with placeholder or loopback hosts (fixtures).
- **OWNER_ACTION_REQUIRED:** acknowledge the breach and decide whether to regenerate the local database credentials and how to authorize such checks in future.

## 9. Limitations and untested

- The server is simulated. The prototype's retry always returns a transaction; other retry answers are static states.
- Unresolved entries live in the browser tab session; states opened by their address show example entries.
- Recovery after closing the tab, across devices, or by a colleague is not designed (Q-11).
- Long phone charts show the last 7 periods and say so; dense desktop charts have thin bars; each chart has a table.
- NOT_TESTED: real phones and tablets, Chrome, Firefox, Safari, screen readers, browser zoom controls, forced colours, performance, usability with employees.
- Acceptance criteria for production components (AC-UI-01 to 03, AC-A11Y-01 and 02, T-UI-01 to 08) are NOT_TESTED: no production component exists. The design evidence does not satisfy them.
- AC-UI-06: the design record is complete; the approval of the visual direction is OWNER_ACTION_REQUIRED.

## 10. Owner decisions

D-01 to D-13 and the specification questions Q-01 to Q-12 are in the [approval status](../design/DESIGN_APPROVAL_STATUS.md). Most consequential: D-01 (visual direction), D-02 and D-03 (OI-17, OI-25), D-12 (what may start while an operation is unresolved), **D-13** (no abandonment), Q-11 (recovery without view permissions), and Q-12 (confirmation before retrying a cash operation). The deferred production shell also needs a place in the plan.

## 11. Repository state

- Branch `rebuild/v2`, HEAD `1f1dc85`, nothing staged. No commit, push, fetch, merge, installation, or database change.
- Stage 02 integrity: 116 of the 119 [baseline](../progress/STAGE_02_BASELINE.sha256) files match. `CLAUDE.md`, `PROJECT_STATUS.md`, and `NEXT_TASKS.md` differ as expected, from the checkpoint and this closure.
- Stage 02 remains uncommitted and awaits owner review.
- Stage 03 files: `docs/design/` (about 52 MB, mostly JPEG captures), this report, the Stage 03 files in `docs/progress/`, and the updates to `CLAUDE.md`, `PROJECT_STATUS.md`, and `NEXT_TASKS.md`. Decide before committing whether the captures belong in Git.

## 12. Approval gate

Stage 03 stops here. The design is not approved, and Stage 04 has not started.
