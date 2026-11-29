# Stage 03B — final closure

Date: 2026-11-29. Branch `rebuild/v2`, base commit `61ccc34`. Local commit only ([Git checkpoint](GIT_CHECKPOINT_REPORT.md)); **nothing is pushed. Stage 04 is not started.**

## 1. Status

**CLOSED on 2026-11-29 by the owner's approval**, with the limitations below. The owner inspected the running application and component showcase and approved the visual design, application shell, shared components, and reusable DataTable ([approval record](../design/DESIGN_APPROVAL_STATUS.md#owner-approval-of-the-stage-03b-implementation-2026-11-29)).

The approved scope and the closure decisions are implemented, and the applicable local checks pass. Items under NOT_TESTED remain, so no claim is made about screen readers, other browsers, physical devices, performance, or WCAG conformance. The visual approval approves no financial recovery decision and no untested security guarantee.

| Criterion | Status | Basis |
|---|---|---|
| AC-UI-01 | PASS | Contrast tests, side-by-side comparison, owner visual approval; deviations recorded |
| AC-UI-02 | PASS for the shell and components in installed Edge | T-UI-01; physical devices and other browsers NOT_TESTED |
| AC-UI-03 | PARTIAL | T-UI-07 and 08 pass for the components; feature pages and T-UI-12 continue through Stage 10 |
| AC-A11Y-01, 02 | PARTIAL | Automated checks pass; manual audit and screen readers NOT_TESTED (Stage 11 at the latest) |
| AC-PERF-04 | PARTIAL | Size limit met; route-level splitting not implemented |

| Report | Content |
|---|---|
| [Stage report](STAGE_03B_REPORT.md) | Scope and behaviour notes |
| [Test matrix](STAGE_03B_TEST_MATRIX.md) | Commands, counts, NOT_TESTED |
| [Accessibility](STAGE_03B_ACCESSIBILITY_REPORT.md) | Findings and final status |
| [Visual comparison](STAGE_03B_VISUAL_COMPARISON.md) | Evidence and deviations |
| [Code review](STAGE_03B_CODE_REVIEW.md) | Reviews and open Low items |
| [Dependencies](STAGE_03B_DEPENDENCY_REPORT.md) | Versions, audit, Node.js risk |
| [Bundle](STAGE_03B_BUNDLE_ANALYSIS.md) | Before and after |
| [Evidence](evidence/stage-03b/README.md) | Permanent sheets and data |

## 2. Owner decisions of 2026-11-29

| # | Decision | Result |
|---|---|---|
| A | Resolve the 11 accessibility failures without weakening checks | Done |
| B | 20px line for secondary text with documented exceptions | Done; records updated |
| C | Reusable mobile sorting | Done |
| D | Professional wording; "Transaction status unconfirmed" | Done |
| E | Safe client error reporting (L9) | Done |
| F | Analyze and optimize the bundle without raising the limit | Done |

## 3. Verification

| Check | Before closure | Final |
|---|---|---|
| Browser | 423 passed, 11 failed (434) | **479 runs, 472 unique tests, all passed** |
| Client tests | 300 | **391** |
| Server tests (no database) | 337 | **337** |
| Type check, lint, format | PASS | PASS |
| Build | PASS with size warning | PASS, no warning |
| Dependency audit | 0 | 0 vulnerabilities; 497 signatures |
| Initial JavaScript (raw / gzip bytes) | 687,865 / 216,246 | 610,655 / 195,779 |

**1,200 unique passing tests** = 472 browser + 391 client + 337 server. The three suites do not overlap. The 472 include 97 screenshot-generation tests and one warm-up test; the 479 runs repeat the warm-up in each of eight batches.

At the Git checkpoint, no file outside the documentation had been modified since the first final browser batch started (347 files compared by modification time), so the browser results were reused. Type check, lint, format check, client and server tests, build, `npm ls --all`, both audits, and signature verification were run again and passed with the same counts and the same built JavaScript and CSS sizes.

## 4. Implemented and fixed in the closure

- Native select; popup placement in landmarks and dialogs; fix of the dialog tooltip focus defect.
- "Sort by" and "Direction" controls for the phone record list, using the shared table state and address.
- 20px small-text line; sortable header height corrected.
- Wording: "Transaction status unconfirmed"; "Not available yet / This page will be added in a later stage."; "Profile details and password changes will be added in a later stage."; "Sign-out is not available yet." The discard dialog, error page, shell footer, filter chips, loading and updating text, and empty states were reviewed and kept. This is badge and system wording only; **D-08 (financial screen wording) stays open**. No financial logic was added.
- Allowlisted error reporting; unreadable server responses are reported.
- Environment parsing without Zod; `react` and `router` chunks.
- Select options and disabled search layout.

## 5. Remaining limitations and where they belong

Recorded, not accepted item by item. **S** marks a security-sensitive item. Motion is kept by the owner's decision of 2026-11-29, so the CSS replacement is not planned.

| Limitation | S | Assigned to |
|---|:-:|---|
| The session and permissions are a synthetic fixture, present in the production bundle; permission-aware display is not a security control | S | Stage 04 |
| A development-only TanStack message can include a query key; keep personal data out of query keys | S | Stage 04 (rule and test), every later data stage |
| Add API error codes to the reporter's allowlist; decide whether client-bug 4xx codes are reported | S | Stage 04 |
| A route render error or a rejected form mutation can be reported twice; no data exposure | | Stage 04 |
| `SelectField` keeps an unknown value while showing nothing; the server must reject it | S | Server validation in every API stage; first real forms in Stage 05 |
| Node.js 24.8.0 advisories (open by owner decision) | S | Before Stage 04 implementation |
| Local database credential rotation | S | Before any Stage 04 database work |
| Legacy credential remediation; publication blocked | S | Before any push or publication |
| One unexplained server test failure (output not captured; later runs passed) | | Watch in Stage 04; capture output |
| Two TanStack store packages held at 0.11.2 by the lockfile only | | Next approved dependency change |
| No route-level code splitting (AC-PERF-04) | | With the first business pages; closes by Stage 11 |
| No automated test for the sortable header height; the content-change case of L8 has no dedicated test | | Stage 05, with the first real tables |
| Radix tooltip reopen within about 40ms; sort control over empty and error states; weaker scroll cue in the short error dialog; native-list platform differences; arrow keys apply a closed select at once | | Stage 05 for sorting with real requests; the rest at the Stage 11 UI review |
| Screen readers, human accessibility audit, zoom, forced colours, other browsers, physical devices, performance | | Stage 11 at the latest; other browsers need approval for downloads |
| `TXN-03` safety change, ADR-014, D-07 access rule, D-08, D-12, Q-11, Q-12 (owner decisions) | S | Before Stage 08 |

Details: [open Low items](STAGE_03B_CODE_REVIEW.md#4-open-low-items), [accessibility limitations](STAGE_03B_ACCESSIBILITY_REPORT.md#6-remaining-limitations), [visual deviations](STAGE_03B_VISUAL_COMPARISON.md#5-deviations-recorded-at-approval).

## 6. Security and publication

| Item | State |
|---|---|
| Local database credential rotation | OWNER_ACTION_REQUIRED |
| Legacy credential remediation | OWNER_ACTION_REQUIRED |
| Publication | BLOCKED |
| Node.js 24.8.0 advisories | Open by owner decision |
| Protected secrets and database | Not accessed or changed in the closure |

## 7. NOT_TESTED

Database and database end-to-end tests; server-dependent smoke tests; Chrome, Firefox, Safari; physical devices; screen readers; human accessibility audit; zoom and forced colours; performance; `npm ci` after the closure; GitHub Actions.

## 8. Inspecting the application

From `C:\Dev\BankManager`:

```
npm run dev:client
```

| What | URL |
|---|---|
| Application shell | http://localhost:5173/ |
| Component showcase (development only) | http://localhost:5173/showcase |
| Record list sorting (narrow the window below about 640px) | http://localhost:5173/showcase/data-table |
| Permission preview | http://localhost:5173/settings?permissions=customers.view |

No database or API server is needed. Stop with Ctrl+C. Approved prototype: `docs/design/prototype/index.html`. Production check: `npm run build`, then `npm run preview --workspace client`.

## 9. Stage 04 readiness

Planning only; implementation is **not authorized**. Before it starts: decide the Node.js runtime ([recommendation](STAGE_03B_DEPENDENCY_REPORT.md#5-nodejs-risk-and-stage-04-readiness)); rotate local database credentials before any database work; confirm the open items due in Stage 04. Stage 04 obligations: replace the synthetic session fixture; build PasswordInput and AuthLayout; add new API error codes to the reporter allowlist; keep personal data out of query keys.

## 10. Process notes

- The visible-window walk captured the operating-system window, which at first included the desktop taskbar. Those three local images were cropped to the browser before any sheet was built; the evidence contains no desktop content.
- One project-owned development server left listening after a stopped background task was ended by the main agent.
