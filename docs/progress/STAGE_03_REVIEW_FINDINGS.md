# Stage 03 — Independent review findings

**Historical.** The reviews of the final closure of 2026-11-28, and their dispositions, are in the [final closure §5](../reports/STAGE_03_FINAL_CLOSURE.md#5-reviews-and-fixes).

Independent read-only reviews. Reviews 1 to 3 with their reports verbatim, and a summary of review 4 and its follow-ups in [§6](#6-review-4-final-review-of-the-fixes-2026-11-28). Plan: [resume plan](STAGE_03_RESUME_PLAN.md). Context: [checkpoint](STAGE_03_SESSION_CHECKPOINT.md).

| Review | Date | Scope | Result | Disposition |
|---|---|---|---|---|
| 1 | 2026-11-27 | Business rules, API contracts, security, documentation | 1 HIGH, 5 MEDIUM, 6 LOW | [§1](#1-report-as-received) to §3 are the record as saved before any fix; current state in [§4](#4-review-2-re-review-of-the-fixes-2026-11-28) |
| 2 | 2026-11-28 | Re-review of the fixes of review 1 | 0 HIGH, 3 MEDIUM, 10 LOW | [§4](#4-review-2-re-review-of-the-fixes-2026-11-28) |
| 3 | 2026-11-28 | Interface, visual, responsive, accessibility, quality evidence | 2 HIGH, 11 MEDIUM, 9 LOW | [§5](#5-review-3-interface-and-accessibility-2026-11-28) |

Reviewer: one independent sub-agent (business rules, API contracts, security, documentation). Read-only, static reading, nothing run in a browser. It ran after the visual fixes were applied. Its report is preserved **complete and verbatim** in §1. The visual, UX, responsive, and accessibility review was **never launched**.

**Later change:** the abandonment of an unresolved request, which §1 to §5 mention, was removed from the design afterwards (decision D-13 in the [approval status](../design/DESIGN_APPROVAL_STATUS.md)).

## 1. Report as received

Paths are relative to `docs/design`; screen files are in `prototype/js/screens/`.

### HIGH

1. **An unknown outcome is reported as "nothing sent"** (`transactions.js:1063`). After "Abandon request", the toast reads "The unresolved request was removed. Nothing was sent." The request was sent and its outcome is unknown, so the employee may repeat it and move money twice. Violates BR-IDM-07, 05 §7 and OI-24, and contradicts the warning in the same form.
Fix: "The unresolved request was removed from this tab. Its outcome was never confirmed; it may still have been completed. Check transaction history before entering it again." Regenerate any derived files that repeat it.

### MEDIUM

2. **Customer status the account contracts do not return** (`transactions.js:400-408`; `accounts.js:54-57, 76-77`). The account picker disables options as "Customer suspended", and ACC-01 row menus hide money actions, using customer status. API-16 and `CustomerSummary` have no status (10 §2). The picker and ACC-01 list only API-16 as the source; this would need API-10 per row. Q-01 covers only the no-`customers.view` case.
Fix: remove status-based gating from lists and pickers and let `CUSTOMER_NOT_ACTIVE` decide, or specify an API-10 lookup for the selected account only. Extend Q-01.

3. **Recovery needs `transactions.view`, which the operations do not** (`transactions.js:1018`; ungated "Check history" at `604-610`, "View transaction" at `571`). A custom role with `transactions.deposit` + `accounts.view` can create an unresolved entry but cannot open TXN-03 or history, so it can neither retry there nor abandon (BR-IDM-07, API-25..27 vs API-23).
Fix: let TXN-03 and retry require only the operation permission, gate the history and view controls, and record the no-history case as a specification question.

4. **Unresolved entry has no handling outside the transaction list** (`transactions.js:85-92`; `shell.js:53-67`; `transactions.js:1014, 1099-1100`). TXN-03 says it is reachable from any page through a warning banner, but only TXN-01 shows one. Operation buttons stay primary there, and no financial dialog state covers starting an operation while one is unresolved. OI-24 forbids a replacement operation while the outcome is unknown. `financial-flows.md` rule 7 and D-07 leave the wider banner to implementation.
Fix: design a shell-level banner, and a block or explicit warning in TXN-D1..D3 for the same employee.

5. **D-04 asks approval for something not designed** (`DESIGN_APPROVAL_STATUS.md:18`). It says signed amounts in account history are "as prototyped", but ACC-03 renders unsigned amounts (`customers.js:825-830, 838`; no screen outside the catalog uses `sign`).
Fix: implement it in ACC-03 or reword D-04.

6. **Links to missing quality evidence** (`DESIGN_MASTER_REFERENCE.md:33`, `foundations/accessibility.md:3`). `quality/DESIGN_QA_MATRIX.md` and `quality/ACCESSIBILITY_REVIEW.md` do not exist. `visual-inspection.json`, cited at `quality/RESPONSIVE_TEST_MATRIX.md:3`, is also absent (the manifest correctly shows all 65 screens PARTIAL). Files were still changing during review, so this may be pending.
Fix: produce them, or remove the links and claims.

### LOW

7. **DOM injection in the Design Studio** (`prototype/js/studio.js:137`). `state.size` comes from the URL hash and enters `innerHTML` unescaped, in `data-size` and `title`. Impact is small (local prototype). Fix: accept only values in `sizes`, and escape.
8. **No "found in history" resolution** (`transactions.js:1093`). The 05 §7 diagram allows resolution by finding the transaction in history; TXN-03 offers only retry or abandon. Fix: add "I found it in history".
9. **Actions offered beyond authority** (direct state or URL only). ROL-D2 `privilege-escalation` keeps the submit button (`roles.js:532-539, 560-561`; BR-RBAC-04). EMP-D3 default does not check `allowedActions`, unlike D2, D4 and D5 (`employees.js:917-919`; BR-EMP-03/04). Fix: show Close only.
10. **Unconfirmed claim** (`employees.js:372`). "An activation link is sent… valid for 24 hours": sending can fail (BR-EMP-02), and 24 hours is OI-02, still PROPOSED and not listed in Q-10 (`DESIGN_APPROVAL_STATUS.md:50`). Q-10 names only OI-09 and OI-23.
11. **Password wording** (`settings-profile.js:369`). "Too easy to guess" implies a strength check; BR-AUTH-06 blocks only common passwords.
12. **Persistence contradiction** (`auth-system.js:712`). "Remembered on the device", but `app.js:13-27` uses `sessionStorage` and `information-architecture/navigation.md:27` says tab session. Fix the spec text and regenerate.

### No finding

- Default role matrix in `data.js` matches 03 §5.2.
- Dashboard permissions match BR-RPT-05; the account distribution is labelled proposed.
- Snapshot, owner-name and list national-ID masking gates; auth messages are enumeration-safe; audit redaction display.
- Tools and JS: a search found no network APIs or external script/style loads, and no secrets or connection strings. The tool file accesses seen stay in `docs/design` and read spec 03; none touches `.local` or secrets. Data looks synthetic. Shared `ui` helpers escape text.

### Coverage

Checked: specs 03, 05, 09, 10 (08 by search only); all screen files except `catalog.js`; `core.js`, `data.js`, `ui.js`, `app.js`, `shell.js`, `studio.js`; main design docs and interaction specs; `harness.mjs` and parts of `generate.mjs` and `audit.mjs`.

Not checked: spec 11 and the ADRs directly; `interaction.mjs`, `smoke.mjs`, `wireframe.mjs`, `inspect-page.mjs`, `build-tokens.mjs` beyond searches; component catalog (mostly), foundations, research, handoff matrices, generated page specs and manifest entry by entry; CSS, images, visual and accessibility behaviour. No tools or tests were run.

## 2. Main agent's check of the findings (not a re-review)

| # | Severity | Checked against current code | Status |
|---|---|---|---|
| 1 | HIGH | Confirmed: text at `transactions.js:1063`; no other file under `docs/design` repeats it | Open |
| 2 | MEDIUM | Confirmed: `transactions.js:406`, `accounts.js:76`. `accounts.js:883` also reads customer status, on the detail page, which cites API-10 | Open |
| 3 | MEDIUM | Confirmed: `permissions: ['transactions.view']` at `transactions.js:1018`; ungated "Check history" seen | Open |
| 4 | MEDIUM | Confirmed: only TXN-01 renders the warning; the shell has only `offline` and `permissions` banners | Open |
| 5 | MEDIUM | Consistent with the code and captures seen (unsigned amounts) | Open |
| 6 | MEDIUM | Confirmed: both quality files and `visual-inspection.json` do not exist | Open |
| 7 | LOW | Confirmed: `studio.js:137` | Open |
| 8 | LOW | Confirmed from the TXN-03 actions | Open |
| 9 | LOW | ROL-D2 code path seen; the EMP-D3 part still needs verification | Open |
| 10 | LOW | Confirmed: `employees.js:372` | Open |
| 11 | LOW | Confirmed: `settings-profile.js:369` | Open |
| 12 | LOW | Confirmed: `auth-system.js:712` | Open |

## 3. Notes for the fixes (ideas, not decisions)

- Finding 3: `app.js` already supports `anyPermission`; `generate.mjs` and `interaction.mjs` (`permissions`) look only at `permissions` and need to support it.
- Finding 4: OI-24 forbids a **replacement** operation while the outcome is unknown. Blocking **every** new operation is stricter than the specification; if designed that way, list it as a decision for the owner.
- Finding 2: also correct "disabled with reason (frozen, closed, inactive customer)" in `component-catalog/forms-and-selection.md`.
- Related, found by the main agent, not by the reviewer: TXN-03 state `retry-refused` still uses a red (`danger`) alert, against financial-flows rule 6 ("amber, never red"). The same defect was already fixed in the dialogs (TXN-D1 to D3).

## 4. Review 2: re-review of the fixes (2026-11-28)

### Disposition

| Items | State |
|---|---|
| Review 1 findings 1 to 5, 7 to 9, 11, 12, and the extra note | Fixed; confirmed by review 2 |
| Review 1 finding 10 (and L6) | Fixed after review 2 |
| Review 1 finding 6 | Closed by the quality documents, `visual-inspection.json`, and the link check |
| M1, M2, M3, L1 to L8, L10 | Fixed after review 2 |
| L9 | Fixed: approval status updated |

### Report as received

### Independent review 2 (read-only, static; nothing run except one `git status`)

Paths are relative to `C:\Dev\BankManager\docs\design` unless they start with `docs/`. `tx` = `prototype/js/screens/transactions.js`.

**Result:** no HIGH found. 3 MEDIUM, 10 LOW. Of the original findings, 10 are FIXED, #10 is PARTIAL, #6 is NOT FIXED. The extra note is FIXED.

#### A. Verdicts on review 1

| # | Verdict | Evidence |
|---|---|---|
| 1 | FIXED | tx:1076-1077 is the new truthful text, used with warning tone at tx:1212-1213. The old "Nothing was sent" abandon message no longer appears; the remaining "nothing sent" strings concern the Review step. |
| 2 | FIXED (nit L7) | tx:401-402 and `prototype/js/screens/accounts.js`:76-84 no longer use customer status. `accounts.js`:1072-1075 cites API-10 for ACC-D4. `component-catalog/forms-and-selection.md`:38 and Q-01 are updated. |
| 3 | FIXED (nits L2, L3) | tx:1096 `permissions: []`; gating at tx:595-597, 627-641, 1127-1128, 1149, 1241-1249; Q-11 at `DESIGN_APPROVAL_STATUS.md`:54. |
| 4 | FIXED (nits L1, L4, L5) | Shell warning `prototype/js/shell.js`:69-88,105; dialog guard tx:677-689, 748-754, 793-795; D-12 listed. |
| 5 | FIXED | `prototype/js/screens/customers.js`:806-811 signs amounts in account history. |
| 6 | NOT FIXED (pending, as you said) | `DESIGN_MASTER_REFERENCE.md`:33 and `foundations/accessibility.md`:3 still link to the two absent quality files. `prototype/tools/generate.mjs`:540 cites `visual-inspection.json`, which is absent. Neither QA nor accessibility review is produced by any tool I read in full, so regeneration alone will not create them. |
| 7 | FIXED | `prototype/js/studio.js`:30-32 allowlists size and role, :121 validates the state, :140 escapes. |
| 8 | FIXED | `confirm-found` at tx:1185-1199; button gated on history viewed at tx:1242. |
| 9 | FIXED | `roles.js`:532-536; `employees.js`:920-923. |
| 10 | PARTIAL | `employees.js`:372 and Q-10 are fixed. `employees.js`:709 (EMP-D1) still says "The employee receives an activation link". See L6. |
| 11 | FIXED (new nit L8) | `settings-profile.js`:369. |
| 12 | FIXED | `auth-system.js`:712 matches `app.js` sessionStorage and `navigation.md`:27. |
| Extra | FIXED | tx:1268-1274 uses `tone: 'warning'`. |

#### B. MEDIUM

**M1. Retry is presented as a lookup; the "retry executes it now" outcome is not designed.**
- Where: tx:615, 626, 1221, 1147-1148, 565-578, 824-834; `interaction-specifications/financial-flows.md`:17.
- Rule: BR-IDM-03/04 and API-25..27 (`docs/specifications/10_API_CONTRACTS.md`:207). A same-key retry replays (header `Idempotent-Replayed: true`) only if the first attempt committed; otherwise it executes now. Design principle 4 (never overstate certainty).
- Problem: every retry leads to `replayed` ("The server had already completed this request"). TXN-03 `resolved` says "The withdrawal had been completed ... returned the original transaction". The flows table labels every returned transaction "original result". The copy says only what happens "If it already succeeded".
- Scenario: a withdrawal times out before committing. The employee sends the customer away without cash and presses Retry later "to check". The account is debited then. An implementation following the design reports that it had already been completed.
- Fix: state "If it was not completed, retrying performs it now" in the unknown dialog and TXN-03. Add a success-on-retry state without the replay header ("completed now by this retry"). Make "had been completed"/"original result" conditional on the header, and split the table row.

**M2. Audit tools silently reuse old results, so evidence can describe superseded code.**
- Where: `prototype/tools/harness.mjs`:104-108; `DESIGN_MASTER_REFERENCE.md`:43-50, 71.
- Problem: `perScreen` skips every screen already in `quality/results/<name>.json` unless `--reset` is passed. `layout.json`, `axe.json` and `shots.json` already exist, and the fixes came after review 1. The documented regeneration commands do not mention `--reset`. They also call `audit.mjs` with no step, which only prints usage and exits 2 (`audit.mjs`:12-15), and they omit `interaction.mjs`.
- Scenario: someone follows change control, runs the audit for `layout`, nothing is re-rendered, and `generate.mjs` publishes PARTIAL/A for changed screens.
- Fix: use `--reset` for the post-fix run (and check how the results were produced before citing them). Better, store a source hash and invalidate on change. Correct the command list.

**M3. `generate.mjs` marks screens with zero checks as checked.**
- Where: `prototype/tools/generate.mjs`:156-176.
- Rule: "An unexecuted test is NOT_TESTED, never PASS" (CLAUDE.md; `README.md`:36).
- Problem: when a results file exists but holds no record for a screen (new screen, or a run stopped with exit 3), `issuesFor` returns `{renders: 0, hard: 0}` and `axeFor` `{scans: 0, violations: 0}`. Both are truthy, so `statusOf` returns PARTIAL ("Automated checks found nothing"), or PASS if listed as inspected. A newly added state of an already recorded screen is also not detected.
- Fix: return NOT_TESTED when renders or scans are 0, ideally also when any registered state lacks a record. (You may be editing tools; recheck the lines.)

#### C. LOW

- **L1. Replacement block is evaluated only on Details submit.** tx:533-539 and 794-795. In `review` with an unresolved entry, an exact replacement (the default withdrawal draft equals `pending`, e.g. `TXN-D2?state=review&unresolved=1`) shows "Confirm only if this is a separate operation" with Confirm enabled. This contradicts `financial-flows.md`:30 and tx:995. I found no normal in-app path to it, apart from possible browser history. Fix: re-check at Review/Confirm and say so in the spec.
- **L2. Recovery without `accounts.view` cannot show which account.** tx:473-474 prints "Shown only with account access", while tx:1191-1192 and 1207-1208 still let the employee attest that the account matches, or that the withdrawal is not in history. After a role change this invites a wrong abandonment and re-entry. Fix: disable Found/Abandon without the account number, or add this to Q-11 / the entry's stored data as an owner decision.
- **L3. TXN-03 permission contradictions.** `information-architecture/sitemap.md`:43 lists TXN-03 under `transactions.view`, against D-07 and `financial-flows.md`:31. The TXN-03 breadcrumb (tx:1094, rendered by `shell.js`:39 without a permission check) links to TXN-01 for a role lacking that permission.
- **L4. `user-journeys.md`:13 says "Never a new request while unresolved".** D-12 allows other operations after acknowledgement. Fix: "never a replacement of the unresolved operation (D-12)".
- **L5. Several-entry and flag handling.** "Resolve this deposit" (tx:1179) opens the default TXN-03, which is the withdrawal. One boolean flag is cleared by `resolved` (tx:1121-1124), by a `replayed` dialog (tx:904) and by visiting any other SHL-05 state (`auth-system.js`:873), even with another entry pending. That contradicts `auth-system.js`:946 and tx:1326. Separately, the financial acceptance line tx:993 ("only a returned transaction or ... abandonment releases the key") omits the new found-in-history resolution and the allowed first-attempt rejection (`financial-flows.md`:13,18). Fix the text, and pass an entry parameter or document the prototype limit.
- **L6. `employees.js`:709** "The employee receives an activation link" claims delivery; BR-EMP-02 says sending can fail. Use "An activation link is issued to the sign-in email".
- **L7. ACC-03 reads customer status but does not say so.** `accounts.js`:306-321 and 350 show the holder-status banner on ACC-03, while its API list (:589) is API-17 and API-22 only. Q-01 says only details and the close dialog read it. Add API-10 and ACC-03, or suppress the banner there.
- **L8. PRF-02 policy message is narrower than the rule.** `settings-profile.js`:369 says the password is on the common-password list. `docs/specifications/11_SECURITY_ARCHITECTURE.md`:80 (OI-13, PROPOSED) also blocks context words and trivial repetitions under the same refusal. Use wording such as "This password is not allowed (common, predictable, or related to your name or the bank)", or "This password is blocked. Choose another."; add OI-13 to Q-10.
- **L9. `DESIGN_APPROVAL_STATUS.md`:5-7** still says "1 HIGH, 5 MEDIUM, 6 LOW, none fixed" and that D-04/Q-10 are inaccurate. Update it with the verified status (not in your list of generated files).
- **L10. `component-catalog/forms-and-selection.md`:45** says the Open-account customer picker follows the radio-list AccountPicker pattern; ACC-D1 uses a search field plus a native select (`accounts.js`:762).

#### Other checks with no finding
- No unresolved-state wording I read claims failure, "not sent" or "no money moved". Rejection copy applies to first-attempt states. A retry error keeps the entry, in amber.
- Abandon needs history plus the 2-minute state plus acknowledgement; Found needs history plus acknowledgement. D-12's narrow "replacement" definition and Q-11 are listed as owner items.
- Tools: pattern search plus reading of `harness`, `audit`, `generate`, `smoke` and `build-tokens` showed no network calls, no secrets and no `.local` access. Writes and deletes stay in `docs/design`, except the user-supplied `smoke --shot` folder; `AXE_PATH` injects a user-supplied script. Pattern search found no external URLs in design HTML/CSS/JS (only an SVG namespace).
- CLAUDE.md "Frontend work and the design reference" agrees with `handoff/IMPLEMENTATION_GUIDE.md`; the token variables I spot-checked exist.

#### Coverage
- **Read in full:** review-1 findings; tx; `app.js`, `shell.js`, `core.js`, `studio.js`; `financial-flows.md`, `DESIGN_APPROVAL_STATUS.md`; specs 05 and 11; ADR-007, 009, 012; handoff guide and component matrix; master reference, design README; navigation, sitemap, user journeys; global and dialog interaction specs; catalog README, actions, forms, feedback, financial; accessibility, design principles, motion; `harness`, `audit`, `generate`, `smoke`, `build-tokens`; vendor README, screen contract.
- **Partial or search only:** spec 03 (open items), 09 (sections 1-11 in parts), 10 (searches); `accounts`, `customers`, `employees`, `roles`, `auth-system`, `settings-profile` and `ui.js` (relevant ranges); `interaction.mjs` (about lines 360-825); research report.
- **Not checked:** other ADRs; `data.js`, `dashboard.js`, `reports-audit.js`, `catalog.js` beyond searches; `wireframe.mjs` and `inspect-page.mjs` beyond searches; application-shell and data-display catalogs, typography, iconography, spacing, colors, responsive README (searches only); moodboard, CSS, images; generated files and quality results; any runtime, visual or accessibility behaviour. No tests or tools were run, so I make no claim that `interaction.mjs` passes.


## 5. Review 3: interface and accessibility (2026-11-28)

### Disposition

| Finding | Change | Evidence |
|---|---|---|
| H1 | A new money dialog is empty except an account passed as context; state `filled` added; Back keeps the entry | Interaction check per dialog |
| H2 | Touch-emulation pass with a 44px check; captures of transaction states at 390; overlap exclusions narrowed; vertical clipping check; all states of dialogs and transaction screens at zoom and landscape sizes; focus check compares focused with unfocused and includes four dialog states. It found 40px navigation and menu targets, now 44px | `results/touch.json`, `layout.json`, `interaction.json` |
| M1 | The opening control is remembered; hidden matches skipped; heading fallback | Interaction check, desktop and phone |
| M2 | No inner scroll in the account picker | Captures |
| M3 | A search never hides the selected account | Interaction check |
| M4 | The tab-closing sentence moved into the top warning; guidance before the review block | Interaction check at 1440×900 |
| M5 | Receipts and resolved states show a record that matches the entry | Interaction check |
| M6 | Sample records sorted after insertion | Interaction check |
| M7 | A click on a row follows its link; pointer cursor; link colored at rest | Interaction check |
| M8 | Phone transaction records lead with amount and type | Captures |
| M9 | Tablet rail has a menu button for the labelled drawer; tooltip text excluded from names; toggle name follows its state | Interaction check |
| M10 | One validation pass includes the account pickers, with links and `aria-invalid` | Interaction check |
| M11 | Live regions exist outside the rerendered root; required in the dialog specification | Interaction check of region content. Screen readers: NOT_TESTED |
| LOW: employee dates wrap | Dates do not wrap. Names and roles may still wrap at 820 | Captures |
| LOW: phone chart | A long series draws the last 7 periods on narrow containers and says so | Captures |
| LOW: focus ring against legend; insufficient-funds amount; backdrop dismissal | Fixed | Captures; interaction check for the backdrop |
| LOW: destructive button against "never red"; date input format | Clarified in the specifications | — |
| LOW: fewer columns at 1024 than at 390 | Not changed: documented column priorities; values are in the detail view | Owner may revise |
| LOW (taste): header controls at the edges on 3440 and 3840 | Not changed | Owner may revise |

Also changed: save-outcome messages of customers and accounts use the title and tone of the other modules. Employee and role messages still show the error code and customer messages the request ID; this difference remains.

### Report as received

### Independent Stage 03 design review (read-only; no files changed, nothing executed)

Evidence is from captures, JSON results and source reading. Items marked "code" follow from the source and were not reproduced in a browser. Paths are relative to C:\Dev\BankManager\docs\design.

#### HIGH

**H1. Money dialogs open already filled in.**
- Evidence: prototype/js/screens/transactions.js:374-390 and 663-687; screenshots/TXN-D3/default-390.jpg; responsive-layouts/captures/TXN-D3/1280x720.jpg and 768x1024.jpg.
- Opened from the transaction list, Transfer already has source, destination, 1,250.00 and "Transfer to savings" selected. TXN-D2 is the same (seen in with-unresolved-1440.jpg).
- The user is two clicks from moving money they never entered. These images are the visual reference an implementer will copy. interaction-specifications/financial-flows.md rule 12 mentions only the account preselected from account details. I found no statement that the other values are demo filler.
- Fix: the default state is empty, except an account passed as context. Add a separate "filled" state for illustration.

**H2. The automated results give more assurance than the checks support.**
- No touch emulation: prototype/tools/harness.mjs:44-49 sets neither `hasTouch` nor `isMobile`. The `pointer: coarse` rules (components.css:100-110, 623-628: 44px controls, 16px inputs) were therefore never rendered, measured or captured. Phone captures show mouse-sized layout. `.chip` stays 32px even under coarse (components.css:1062), although responsive-layouts/README.md:38 says 44px.
- Overlap checks skip everything inside `.dialog`, `.topbar`, `.sidebar` and `.input-affix` (inspect-page.mjs:77-82).
- Vertical clipping is never detected, so M2 passes.
- The zoom and landscape variants render only the default state (audit.mjs:66-69).
- The focus check covers 7 pages and no dialog, and accepts any box-shadow as an indicator without comparing focused with unfocused (interaction.mjs:174, 193).
- The focus-return check tries only one desktop header button (80-93), so M1 passes.
- Non-default states have captures only at 1440, so no financial review, unknown or receipt state has been seen on a phone.
- quality/RESPONSIVE_TEST_MATRIX.md is dated 2026-11-27 while layout.json is 2026-11-28. It cites quality/visual-inspection.json, which I did not find, and the rows I saw are all "A". It may simply await regeneration.
- Fix: add a touch context pass and mobile captures of financial states, narrow the exclusions, add the missing assertions, and state these limits in the quality documents.

#### MEDIUM

**M1. Focus is lost or misplaced when a dialog closes (code).**
- app.js:140-141 focuses the first `[data-go="<dialog id>"]`.
- A row-menu trigger is inside a hidden menu, and on phones the first row link is in the hidden table. Focus then falls to the document. On desktop, closing a dialog opened from row 10 focuses row 1.
- This contradicts dialogs-and-forms.md:21 and the TXN-02 spec ("return focus to the row link").
- Fix: remember the actual opener (menu button or row key), skip invisible matches, fall back to the h1.

**M2. The account picker clips content in a nested scroll.**
- responsive-layouts/captures/TXN-D3/768x1024.jpg: the frozen reason reads "Account frozen — cannot be"; "used" is cut off.
- 320x568.jpg: about 1.5 accounts show; amount and description are out of sight.
- 640x900.jpg and screenshots/TXN-D3/default-390.jpg: the third option is cut and two inner scroll areas sit inside the scrolling dialog.
- Cause: components.css:1568-1575 (`max-height: 14rem`).
- Fix: size to whole rows, or collapse the picker to the chosen account after selection, with no inner scroll on phones.

**M3. The search filter can hide the selected account while keeping it selected (code).**
- transactions.js:810-821 only sets `hidden`.
- The user searches for another number, sees "No account number matches", and Review still uses the old account. The review step is the only safeguard.
- Fix: keep the selected account pinned and visible, or clear the selection.

**M4. Key guidance in "Outcome not confirmed" is below the fold even at 1440x900.**
- screenshots/TXN-D2/unknown-1440.jpg: the sentence about closing the tab discarding the request is sliced off under the footer. On phones more will be hidden (not captured).
- Fix: move the sentence into the top warning and shorten or collapse the repeated review block.

**M5. Receipts point to an unrelated record.**
- screenshots/TXN-D3/success-1440.jpg shows ₪1,250.00 on 27 Nov as TRX-JQ33R28A. The list (captures/TXN-D3/3840x2160.jpg, TXN-01/default-390.jpg) shows that number as ₪4,640.50 on 24 Nov, between other accounts.
- "View transaction" would show different money. The resolved states use the same lookup (transactions.js:570, 1171).
- Fix: synthesize a matching record.

**M6. "Newest first" is wrong in the list.**
- TXN-01/unresolved-1440.jpg: first row 27 Nov 13:50, second 14:09, with the Date sort arrow descending. Also on the dashboard.
- Cause: data.js:343-346 moves a 13:50 record to the front.
- Fix: sort after inserting.

**M7. The whole row highlights but only the first cell opens it (code plus CSS).**
- ui.js:269-289 and components.css:1129 give the row a hover fill; app.js:350 handles only buttons and links; no stretched link or pointer cursor exists.
- At rest, the first-cell link also looks like plain text (CUS-01/1024x768.jpg).
- Fix: make the row clickable, or remove the row hover and style the link.

**M8. Phone transaction records bury the amount.**
- screenshots/TXN-01/default-390.jpg: the amount is fourth in a two-column field grid, 20 tall cards (4,729px page). The TXN-01 spec says amount and type come first.
- Fix: put amount and type in the card header and compact the rest.

**M9. The icon rail has no labels on touch tablets or short screens.**
- captures/TXN-01/768x1024.jpg shows icons only. The toggle is hidden below 1024px, labels appear only on hover or focus (shell.css:363-389), and at max-height 640px tooltips are `display:none` (396-402). global-interaction.md:11 says no hover-only tooltips.
- Also (code): the `::after` content (shell.css:364-371) likely doubles accessible names; the collapsed toggle would read "Collapse sidebar Expand sidebar".
- Fix: allow expanding or opening the drawer on tablets, and hide the generated text from names.

**M10. Account-selection errors are handled apart from other errors (code).**
- Radios have no rule, so app.js `validate()` runs first and `onSubmit` account checks (transactions.js:777-797) run only once amount and description pass.
- The user gets errors in two rounds; the error summary omits accounts and radios get no `aria-invalid`. invalid-1440.jpg shows an all-at-once state this path cannot produce.
- Fix: one validation pass that includes the pickers.

**M11. Status announcements are probably silent (code; no screen reader used).**
- app.js:122 replaces the whole root on each state change, so `role="status"` regions and the toast live region arrive already filled or brand new. The spec claims "processing and success are announced politely" and focus alone moves to the title.
- Fix: a persistent live region outside the rerendered root, and require it in the implementation guidance.

#### LOW
- EMP-01/820x1180.jpg: names, roles and dates wrap ("30 Jul / 2026"). Keep dates nowrap and drop or merge a column.
- DSH-01/default-390.jpg: 30-day chart bars are hairlines, hard to read, and the withdrawal hatch cannot be seen, leaving colour to separate series (the table alternative exists). Aggregate or default to 7 days on phones.
- CUS-01 and TXN-01 at 1024x768 show fewer fields than at 640 or 390 (CUS-01 hides phone and created date despite spare width). Documented for transactions; partly taste.
- TXN-D3/default-390.jpg and 1440 states: the search focus ring touches the "Source account" label; add legend spacing.
- insufficient-funds-1440.jpg: balance ₪12,610.78 shown as insufficient for ₪1,250.00. Use an amount above the balance.
- Code: a click on the backdrop closes the unknown alertdialog, receipt and review with no prompt (app.js:356-359, 212). The unresolved warning survives, but block backdrop dismissal for these.
- TXN-03/confirm-abandon-1440.jpg: red "Abandon request" button against "all unresolved states are amber, never red"; clarify whether destructive buttons are exempt.
- Date inputs show mm/dd/yyyy beside "27 Nov 2026" text (native locale in captures); note the intended format.
- Taste: at 3440/3840 breadcrumbs and user menu sit at the far edges while content is centred (DSH-01/3440x1440.jpg). Content capping itself reads well.

No non-empty axe violation arrays matched in axe.json, and no `"pass": false` in interaction.json. layout.json's matched issue entries (112 "type" lines) equal its 112 "table-scrolls" lines.

#### Coverage

Captures opened (about 75):
- screenshots, non-default or phone:
  - TXN-D3: default-390, review, invalid, success, insufficient-funds, same-account (1440)
  - TXN-D2: unknown, unresolved-match, with-unresolved (1440)
  - TXN-03: default-390, confirm-abandon, no-account-access, several (1440)
  - TXN-01: default-390, unresolved, updating
  - DSH-01: default-390, partial-error-1440; roles/DSH-01-support-1440
  - ROL-D1 default-390; ROL-D3 role-in-use-1440
  - ACC-D3: default-390, outcome-unknown-1440
  - EMP-D3: default-390, last-administrator-1440
  - SHL-02 default-390; SHL-05 default-390 and unresolved-operation-1440
  - SYS-STATES updating-1440; SYS-NET unconfirmed-change-1440
- responsive captures:
  - TXN-D3: 320, 640, 768, 1280, 3840
  - TXN-01: 768, 1024
  - TXN-03: 320
  - DSH-01: 320, 1024, 3440, 3840
  - CUS-01: 640, 1024
  - CUS-02: 320, 768
  - CUS-D1: 320
  - ACC-02: 320, 768
  - EMP-01: 820
  - ROL-D1: 320, 1280
  - RPT-01: 390, 3840
  - AUD-01: 320, 1024, 3440
  - SET-01: 320, 3440
  - AUTH-01: 1024

Source read: app.js, ui.js, shell.js, transactions.js, base.css, components.css, shell.css, audit.mjs, interaction.mjs, harness.mjs, inspect-page.mjs, financial-flows.md; parts of data.js and core.js. The large JSON files were searched only.

Not checked: most of the 512 captures; widths 360, 375, 414, 430, 480, 600, 1366, 1536, 1920 and 2560; landscape, zoom and short-height variants (no captures); the open drawer and open menus; wireframes, Studio, high-fidelity and component-catalog pages; page specifications; ADR-012, specs 04/05 and foundations (not read directly); contrast measurement; real touch, keyboard or screen-reader behaviour; Stage 02 files.

## 6. Review 4: final review of the fixes (2026-11-28)

One independent sub-agent, static reading only; it ran no browser or tool and did not verify test results. This section is a summary written by the main agent, not the verbatim reports.

| Round | Finding | Severity | Disposition |
|---|---|---|---|
| 4 | H1: only the example withdrawal was held; a deposit or transfer could be confirmed again, and recovery could release the wrong entry | HIGH | Fixed; confirmed in round 5 |
| 4 | H2: browser Back after Confirm offered an unsent review | HIGH | Fixed; confirmed in round 5 |
| 4 | M1: "Mark as found" is the employee's own attestation | MEDIUM | Partly: compared values shown; residual risk recorded under D-13 for the owner. The state can also be opened by its address, a prototype artefact |
| 4 | M2: key-conflict text invited a replacement | MEDIUM | Fixed; confirmed |
| 4 | M3: non-financial server errors claimed that nothing was saved | MEDIUM | Fixed; confirmed |
| 4 | M4, M5: approval status outdated; quality documents missing | MEDIUM | Fixed: documents written and updated |
| 4 | L1 to L3: wording, D-13 note, D-13 row | LOW | Fixed |
| 5 | N1: a reload lost the replacement block of a sent request | MEDIUM | Fixed; confirmed in round 6 |
| 5 | N2 to N4: endless retry after reload; resolved entry shown as open; send timer matched only the state | LOW | Fixed; confirmed |
| 6 | R1: a receipt could report an open or unsent request as recorded | HIGH | Fixed; confirmed in round 7 |
| 6 | R2: reused entry identifiers let an old address release or replace a newer entry | MEDIUM | Fixed; confirmed in round 7 |
| 7 | Four items: resolved view of an open entry, typed review after reload, focus after reload, kind of a sent address | LOW | Fixed; confirmed in round 8, which found no new HIGH or MEDIUM |
| 8 | Address-only states: after a reload, if the entry last shown was never sent, `history-viewed` falls back to the first open entry and `resolved` shows the example | LOW | Not changed: reachable only by typed or Studio addresses, not by a sent request |

Behaviour of the fixes was checked by the interaction run in the [QA matrix](../design/quality/DESIGN_QA_MATRIX.md). Review 1 finding 6 and review 2 L9, recorded above as closed, were closed only by the documents added after review 4.
