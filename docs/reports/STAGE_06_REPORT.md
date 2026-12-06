# Stage 06 — Customer management: stage report

> **Closed (2026-12-03):** the owner completed the combined manual acceptance (16 PASS, check 17 PARTIAL PASS) and approved the closure. See the [owner acceptance](STAGE_06_OWNER_ACCEPTANCE_REPORT.md) and the [final closure report](STAGE_06_FINAL_CLOSURE_REPORT.md), which supersede the state lines below.

> **Update (2026-12-03, accelerated workflow):** the owner deferred this stage's acceptance to one combined Stage 06 and 07 gate (P6-05 to P6-08); the implementation is checkpointed in local commit `559ba90` (not a closure). The `test:e2e` item below is superseded: the combined regression passed the whole suite, Stage 06 specs included, in seven sequential parts (63 of 63; [Stage 07 report §5](STAGE_07_REPORT.md#5-verification)). The 17 checks below are carried, check 3 adjusted for the new Accounts tab, into the [combined checklist](STAGE_06_07_MANUAL_ACCEPTANCE.md).

Date: 2026-12-03 (updated after the owner's decisions P6-01 to P6-04 and the final verification). State: **implementation complete, awaiting the owner's manual acceptance.** Nothing of the implementation is committed or pushed; Stage 07 is not started. Production readiness is **not claimed**.

## 1. Delivered

- **Server (API-09 to API-13).**
  - **API-09:** the customer list with server totals, status and business-date filters, and deterministic sorting. Search is an escaped, anchored prefix on the customer number, first and last name, email, and phone; a national ID matches only as an exact nine-digit term (S6-04).
  - **API-10:** customer detail. **API-11:** creation with a generated `CUS-` number. **API-12:** editing of the changed fields only, in every status (S6-06), with optimistic concurrency (P6-03). **API-13:** status transitions under BR-CUS-04, with deactivation refused while an account is active or frozen.
  - Every mutation runs in one transaction with its redacted audit entry, re-checks the session and permissions inside the transaction (I-03), and keeps the coordination writes of 08 §7.
  - The national ID is unique, including under concurrency. Lists mask the national ID and never return the address or date of birth.
- **Client (CUS-01, CUS-02, CUS-D1 to CUS-D5)** on the approved design system.
  - Actions are shown from the actor's permissions and the customer's status for presentation only; the server decides (S6-07).
  - Search text never enters the URL, history, or query keys.
  - Unknown outcomes are reconciled without any automatic resend (I-09).
- **Decisions:** [decision register](../progress/STAGE_06_DECISION_REGISTER.md): S6-01 to S6-07, P6-01 to P6-04, and V-01 to V-07 (owner); I-01 to I-13 (implementation; I-01 and I-04 superseded).

### 1.1 Owner decisions of 2026-12-03 and their implementation

| ID | Decision | Implementation and evidence |
|---|---|---|
| P6-01 | Accept the linear search cost at this scale | No code, index, or schema change. Search behaviour and indexes preserved; the plans were re-recorded (unchanged) and search optimization is recorded as **DEFERRED** (08 §9 item 3, [explain §6](STAGE_06_SEARCH_EXPLAIN.md#6-after-the-owner-decisions-new-evidence-2026-12-03)) |
| P6-02 | No `_id` tie-breaker on the unique customer number | `customerListSort` (I-10). `explain` on 20,000 customers: `IXSCAN(customerNumber_unique)`, no in-memory `SORT`, 20 documents per page in both directions (before: `SORT <- COLLSCAN` of 20,000). Ascending, descending, pagination, and uniqueness tested. No new index. 10 §1.2 updated |
| P6-03 | Optimistic concurrency for API-12 | **`updatedAt` is the edit version; `activityVersion` was not reused** because 10 §2 forbids returning internal version fields and 08 §7 increments it on every deposit, withdrawal, transfer, and account opening (I-11). API-12 requires `expectedUpdatedAt`; a different stored value answers 409 `CONCURRENT_MODIFICATION`, atomically (version check inside the transaction and in the update filter), with nothing written or audited. Every edit and status change writes a strictly later `updatedAt`. No schema, validator, or index change. Client: typed values kept, the latest record loaded, overlapping fields listed with the newer value, nothing sent until "Save after review" (I-12). 10 §4, 08 §7, 13 (T-CON-08), OpenAPI updated |
| P6-04 | Minimal answer without `customers.view` | API-11 to 13 answer `{id, customerNumber, status, updatedAt}` without `customers.view`, judged on the permissions read in the transaction; the full record with it (I-13). The client opens a profile or seeds its cache only from a full answer. 10 §2 and §4, 13 (T-SEC-28), OpenAPI updated |
| V-01 to V-07 | Accepted as implemented | No cosmetic change. The only UI changes are the conflict notice and the "Save after review" label of CUS-D2 (P6-03) |

## 2. Gates and reviews

| Gate | Result |
|---|---|
| WP0 baseline | PASS (evidence `<dev-root>\tools\verify-stage06\baseline`) |
| G1 backend security review | PASS: no Critical or High; F1, F3, F4, F5 (a, c, d), F6, and F8 fixed; F2 resolved by P6-04 ([security review](STAGE_06_SECURITY_REVIEW.md)) |
| G2 real end to end, visual, responsive, accessibility | PASS ([visual comparison](STAGE_06_VISUAL_COMPARISON.md)) |
| G3 independent code, security, and QA reviews | No Critical or High. 1 Medium (code and security) and 3 Medium (QA), all fixed or recorded ([code review](STAGE_06_CODE_REVIEW.md)) |
| Review of the corrections P6-02 to P6-04 | Two independent read-only reviewers, then a re-review of the fixes: **no Critical or High**; 2 Medium (client wording and an invisible warning) fixed; Low items fixed or accepted ([code review §4](STAGE_06_CODE_REVIEW.md#4-review-of-the-owner-approved-corrections-p6-02-to-p6-04-2026-12-03-after-resumption)) |
| Search execution plans | Recorded on 20,000 synthetic customers ([explain evidence](STAGE_06_SEARCH_EXPLAIN.md)); no index or schema change |

## 3. Final regression

Windows 11, isolated Node.js 24.22.3, MongoDB 8.0.38 test replica set, installed Microsoft Edge. **All results in this table are new**, executed on 2026-12-03 after the corrections and review fixes, one gate at a time under the memory monitor. Evidence: `<dev-root>\tools\verify-stage06\final2` (outside the repository).

| Check | Result |
|---|---|
| typecheck | PASS |
| lint (three batches: `client`, `server`, the rest) | PASS |
| format:check | PASS |
| build | PASS |
| Client unit and component tests | PASS: 797 (44 files) on the second full run. **The first full run had 3 failures** in files not changed by the corrections (`session-routes`, `employee-dialogs`, `roles-page`): elements not found within the default wait while the whole suite ran. The three files then passed alone (92 of 92), and the full suite passed. Recorded as a load-dependent timing risk, not hidden |
| Server unit tests | PASS: 1166, 1 skipped (44 files). The skip is the non-Windows `file-mail` test, as before |
| `test:db` (real replica set, including concurrency) | PASS: 1069 (24 files) |
| `test:e2e` (full suite, one clean run) | **BLOCKED (OWNER_ACTION_REQUIRED): insufficient free memory.** The run started with about 2.2 GB free; free memory fell to about 600 MB within 90 seconds, and the run was stopped by the system after 3 tests had passed. It was not restarted, and no project process was left behind. **This is not a result.** A clean full run still needs the owner to close heavy programs first (about 1.5 GB must stay free throughout); the memory guard (stop below 450 MB for 15 s) was not weakened |
| `npm audit` / signatures | PASS: 0 vulnerabilities / 502 verified registry signatures; the package files and lockfile are unchanged |
| T-SEC-18 pattern scan | PASS: 966 text files, 45 matches, at exactly the same locations as in the previous scan; none on a line added or changed in Stage 06 (each matching line comes from an earlier commit). All 45 classified below |

### 3.1 Classification of the 45 secret-pattern matches (T-SEC-18)

Classified with `<dev-root>\tools\verify-stage06\secret-classify.ps1` and `secret-shape.ps1`, which print the pattern, location, the value's length and character shape (letters as `a`/`A`, digits as `9`), and the enclosing test title, **never a value**. The 12 matches classified in Stage 05 are among them; the 33 others are now classified too.

| Class | Count | Basis |
|---|---|---|
| Synthetic credentials and tokens in tests (redaction, validation, refusal) | 26 | The value contains a synthetic marker or is word-shaped (for example `aaaa-aaaa-aaaaaa`), inside a test or test support file. The one random-looking value (`auth.schemas.test.ts`, test "still refuses a name that holds a secret") has a JWT-like shape whose last segment is 3 characters, so it cannot be a valid token |
| Synthetic credential URLs | 8 | Host `localhost`, `127.0.0.1`, `example.invalid`, a placeholder host, or one-character user and password |
| Configuration mode and path names (`PASSWORD_BLOCKLIST_MODE`, `PASSWORD_BLOCKLIST_PATH`) | 5 | Word-shaped mode values such as the rules-only mode; not secrets |
| Error codes (`INVALID_OR_EXPIRED_TOKEN`, `PASSWORD_POLICY_VIOLATION`) | 2 | Constant names in the client failure map |
| Design prototype tokens | 2 | Design-token names in `docs/design/prototype` |
| Private-key headers in redaction tests | 2 | The header string alone; nothing follows it and no key body exists |
| **Real secret** | **0** | |

Not done: `.env`, `.local/`, and the database `secrets` folder were not opened or compared (forbidden); ignored files are outside the scan, as before.

### 3.2 Earlier evidence (reused, not part of the results above)

- The first final regression (`...\final`, before the corrections): client 788, server 1154, `test:db` 1059, audit 0, signatures 502. `test:e2e` was PARTIAL: run 1 had 48 PASS and 5 failures from wrong test assumptions (corrected; the corrected specs passed 18 of 18), and run 2 was stopped by the system for low memory. Superseded by the table above.
- The search plans of sections 2 to 5 of the [explain evidence](STAGE_06_SEARCH_EXPLAIN.md) (`...\wp3`); the new plans are in its section 6.
- G2 visual captures and comparisons (`...\wp6`, `...\final`): not retaken, because V-01 to V-07 were accepted and the corrections change only the CUS-D2 conflict notice and one label.

## 4. Limitations and open items

| Item | Status |
|---|---|
| P6-01 search cost grows linearly | Accepted by the owner; optimization **DEFERRED** |
| R-B3: an update-only custom role can tell whether a submitted value equals the stored one | Accepted (Low); each wrong guess is a recorded change |
| **A clean full `test:e2e` run** | **BLOCKED by memory; OWNER_ACTION_REQUIRED.** The customer flows were last run end to end before the corrections (G2 and the corrected specs, 18 of 18); the P6-03 and P6-04 client behaviour is covered by component and database tests only until a full run completes |
| Client suite timing: 3 load-dependent failures in one of two full runs | Risk recorded; the tests pass alone and in the second full run |
| CUS-D2 conflict notice | Component-tested; no browser capture and no end-to-end test of two real browser sessions; covered by manual checks 14 to 16 |
| Accepted deviations S6-01, S6-05, V-01 to V-07 | Accepted by the owner |
| Loading, error, and outcome states | Component-tested only, not captured in a browser (G3-QA-1) |
| Node.js 24.x security release pre-announced for 2026-12-09 (HIGH) | OWNER_ACTION_REQUIRED after its release; no change now |
| Screen readers, other browsers, physical devices, manual accessibility review | `NOT_TESTED` / `PARTIAL`, as in earlier stages |
| S4-9 compromised-password screening | `DEFERRED`; production start refused |
| Production mail transport | Not built |
| Legacy credential remediation | `OWNER_ACTION_REQUIRED`; blocks any push or publication |
| GitHub publication | Postponed by the owner until the project is complete |
| Production readiness | **Not claimed** |

## 5. Manual acceptance instructions (owner)

These checks use the real client, API, and development database.

**Data note:** customers you create stay in the development database, because customers are never deleted. Use synthetic names, an `@example.com` email, and invented nine-digit national IDs (for example `900000101`). Your administrator account, the employees, and the roles are not changed by the application; check 17 asks you to change a test role and then restore it.

### 5.1 Start

1. In PowerShell, in `<repo>`, run `. <dev-root>\tools\use-bankmanager-node.ps1`.
2. Run `npm run db:start`, then `npm run dev`. Keep that window open.
3. Open `http://localhost:5173` in Chrome and sign in with your administrator account.

### 5.2 Checks

| # | Check | Expected result |
|---|---|---|
| 1 | Open **Customers** | The list (or "No customers yet" with **Add customer**); the Status, From, and To filters; "1–N of N" below the table |
| 2 | **Add customer**: try to save the empty form | Every field is marked, and a summary says how many fields need attention; nothing is sent |
| 3 | Fill it in (names, national ID `900000101`, date of birth, `@example.com` email, phone `+972500000101`, address) and save | "Customer added". The profile opens with a `CUS-` number and the "Active" badge. The breadcrumb reads "Customers / Customer profile" (S6-05). Only the **Personal information** tab is shown (S6-01) |
| 4 | Add a second customer with the **same** national ID | "Another customer already uses this national ID" on that field; your other values are kept |
| 5 | Back on the list, type part of the last name in the search | The customer is found. The address bar does **not** contain what you typed |
| 6 | Search with the first 8 digits of the national ID, then all 9 | 8 digits: not found by national ID. 9 digits: found. The list always shows the national ID masked (`*****0101`) |
| 7 | Profile → **Edit**: change the last name and save; then open **Edit** again and save without changes | "Customer updated" and the new name. The second time: "There are no changes to save", and nothing is sent |
| 8 | **Suspend** and confirm | The "This customer is suspended" banner. Only **Edit** and **Reactivate** are offered (no Deactivate) |
| 9 | **Reactivate**, then **Deactivate** and confirm | Deactivation succeeds, because the customer has no accounts. The "This customer is inactive" banner. **Reactivate** brings back "Active" |
| 10 | Open the row menu (⋯) of a customer in the list | Only the actions allowed for that status |
| 11 | Give a test employee a role with only "View customers", and sign in as them in a private window | Customers can be listed and opened, but there is no Add, Edit, Suspend, Deactivate, or Reactivate |
| 12 | Narrow the window to about 390 px wide (or the device view) | The list becomes cards; the dialogs open as sheets; there is no sideways scrolling |
| 13 | Keyboard only: Tab to **Add customer**, press Enter, then Escape | Focus goes to "First name", then back to the button |
| 14 | **Stale edit, different fields (P6-03).** Open the same customer's profile in two tabs, A and B. In A, open **Edit** and change the phone, but do not save. In B, open **Edit**, change the last name, and save. Then save in A | A shows "Someone else changed this customer" and "Nothing was saved". The last name now shows B's value; your phone is kept. Nothing is sent until you press **Save after review**; then "Customer updated", and the profile shows both changes |
| 15 | **Stale edit, same field (P6-03).** Repeat 14, but change the phone in both tabs to different values; save B first, then A | A lists "Phone: the latest record has “…”" with B's value, and the field keeps your value. Press **Cancel** and discard: the profile keeps B's phone (nothing was overwritten). Or press **Save after review**: only then does your phone replace it |
| 16 | **A status change makes a form stale (P6-03).** In A, open **Edit** and change a field. In B, **Suspend** the customer. Save in A | The conflict notice; nothing saved; the profile is suspended and unchanged otherwise |
| 17 | **Answer without "View customers" (P6-04).** Give a test role "View customers" and "Create customers", and sign in as that employee in a private window. Open **Add customer** and fill the form, but do not save. In your administrator window, remove "View customers" from that role. Then save in the private window. Optional: watch the request in DevTools → Network | "Customer added", but the profile does **not** open. Optional: the answer's `data` holds only `id`, `customerNumber`, `status`, and `updatedAt`. **Afterwards restore or delete the test role** |

The blocked deactivation (a customer with an active or frozen account) cannot be tried by hand before Stage 07, because accounts cannot be opened yet. It is covered by the database and end-to-end tests with account fixtures. Edits and status changes by an actor without "View customers" cannot be reached through the pages (they need "View customers"); they are covered by the database tests.

### 5.3 After the checks

Stop `npm run dev` with Ctrl+C, then run `npm run db:stop`. Report each check as PASS or FAIL. Closure and the implementation commit happen only on your explicit approval.
