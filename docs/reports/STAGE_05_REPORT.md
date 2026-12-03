# Stage 05 — Employees, roles, and permissions: stage report

Date: 2026-12-03. State: **CLOSED on 2026-12-03 — PASS with recorded exceptions.** The owner reported 16 of 16 manual acceptance checks PASS and accepted V9 to V11 as implemented ([owner acceptance](STAGE_05_OWNER_ACCEPTANCE_REPORT.md), [final closure](STAGE_05_FINAL_CLOSURE_REPORT.md)). Committed locally with the owner's authorization; nothing was pushed. Stage 06 was not started.

The rest of this report is the pre-acceptance record and is kept as written, except for the status of V9 to V11 in section 4.

## 1. Delivered

- **Server (API-28 to API-39):** employee list, details, creation with an activation link, edit, status and role; role list (including assignable mode), permission catalogue, details, create, edit and delete.
  - Every mutation runs in one transaction with its audit entry, under the administration guard, re-reading the actor, the session and the permissions.
  - Authorization is decided on the server: no direct or indirect escalation; the protected role; the last administrator (Q-04, including under concurrency); peers (OI-26); own name and phone only (Q-03); at least one permission (Q-05); immutable email.
  - Responses use explicit allowlists, with no hash, token, secret or version. `allowedActions` is computed on the server.
- **Client:** EMP-01, EMP-D0 to EMP-D5, EMP-02, ROL-01 to ROL-03 and ROL-D1 to ROL-D3 on the approved design system.
  - Permission-aware display only; the server decides.
  - Server totals in both tables (P5-01).
- **Specifications and decisions:** [decision register](../progress/STAGE_05_DECISION_REGISTER.md), with the owner decisions, I-01 to I-13 and C-01 to C-05.

## 2. Gates and reviews

| Gate | Result |
|---|---|
| G1 backend and security review | PASS: no Critical or High; F1, F2 fixed ([security review](STAGE_05_SECURITY_REVIEW.md)) |
| G2 real backend, e2e, visual, accessibility | PASS ([visual comparison](STAGE_05_VISUAL_COMPARISON.md)) |
| G3 independent final review | Code and security: no Critical, High or Medium. QA: 4 Medium and 5 Low, all addressed ([code review](STAGE_05_CODE_REVIEW.md)) |
| Final corrections and independent re-review | Security PASS (Low/Info only); QA PASS with minor findings, all fixed or recorded ([code review §5](STAGE_05_CODE_REVIEW.md#5-final-corrections-and-independent-re-review-2026-12-03)) |

## 3. Final regression

Windows 11, isolated Node.js 24.22.3, MongoDB 8.0.38 test replica set, installed Microsoft Edge. Evidence is kept outside the repository, in `C:\Dev\tools\verify-stage05\final3`. Each gate ran on its own, under a memory monitor that stops a gate when free memory stays below 450 MB for 15 seconds.

| Check | Result |
|---|---|
| typecheck | PASS |
| lint | PASS. Run as three batches (`client`, `server`, the rest) with the same configuration and files, because the single run fell to 267 MB free and was stopped by the monitor |
| format:check | PASS |
| Client unit and component tests | PASS: 692 (39 files) |
| Server unit tests | PASS: 1084, 1 skipped (43 files). The skip is the non-Windows `file-mail` test, as in Stage 04 |
| build | PASS |
| `test:db` (real replica set, including concurrency) | PASS: 1000 (22 files) |
| `test:e2e` (real client, API and database) | PASS: 43 of 43, including the administration flow, visual, responsive, accessibility and keyboard checks |
| `npm audit` / signatures | 0 vulnerabilities / 502 verified; lockfile unchanged |
| T-SEC-18 pattern scan | PASS: 919 text files, the same 12 synthetic matches as in Stage 04 |

### Run history

- **`test:db`:** the first run failed 3 tests written in G3 (F9). The tests were wrong, not the product:
  - they expected 200 where API-06 answers 202 (decision D2);
  - one test actor lacked a permission held by the target's role, so the server rightly refused it.

  The test code was corrected without weakening it, then the full suite passed.
- **`test:e2e`:** stopped twice by the monitor (minimum 393 MB and 347 MB free). The owner freed memory, and the run then passed with at least 1.7 GB free.

## 4. Limitations and open items

| Item | Status |
|---|---|
| Copy and crumb deviations | V10: "View only" replaces "Read-only for your role". V9: the ROL-02 crumb shows "Role details", not the role name. V11: the EMP-02 crumb shows "Employees" only. **Accepted as implemented by the owner on 2026-12-03** |
| "Delete unavailable: N assigned" | Shown only when the server allows `update` on the role (F10, Q-I2). This is display of a server rule; the server still refuses the deletion |
| Unknown permission keys (C-02, C-03) | The edit dialog warns and blocks the whole edit; ROL-02 shows no warning (Q-I3). Reachable only with an older client than the server |
| Accepted Low/Info findings | G3-3, G3-6, R-F1 to R-F4, Q-I1 to Q-I5, I-13 (recorded in the reports) |
| Screen readers, other browsers, physical devices, manual accessibility review | `NOT_TESTED` / `PARTIAL`, as in Stage 04 |
| S4-9 compromised-password screening | `DEFERRED`; production start refused |
| Production mail transport | Not built; activation and recovery messages go to the development outbox only |
| Legacy credential remediation | `OWNER_ACTION_REQUIRED`; blocks any push or publication |
| Production readiness | **Not claimed** |

## 5. Manual acceptance instructions (owner)

These checks use the real client, API and development database.

**Data note:** the employees and roles you create stay in the development database, because employees cannot be deleted. Use synthetic names and addresses ending in `@example.com`. Your existing administrator account is not changed.

### 5.1 Start

1. In PowerShell, in `C:\Dev\BankManager`, run `. C:\Dev\tools\use-bankmanager-node.ps1`.
2. Run `npm run db:start`, then `npm run dev`. Keep that window open.
3. Open `http://localhost:5173` in Chrome and sign in with your administrator account.
4. Activation messages are not sent by email. Each one is a JSON file in `C:\Dev\BankManager\.local\mail-outbox` containing a single-use link. Do not share those files.

### 5.2 Checks

| # | Check | Expected result |
|---|---|---|
| 1 | Open **Employees** | The table lists the employees; below it, "1–N of N" and "Page 1 of 1"; the search, Status and Role filters and the column sorting work |
| 2 | Open **Roles & Permissions** → **Create role**. Try to save with no permission, then name it (for example "Front Desk") and tick "View customers" and "View accounts" | Without a permission the form refuses. Then the role appears in the list with "2 of 26" |
| 3 | **Employees** → **Add employee** with a synthetic name, an `@example.com` address, a phone and the new role | "Activation status" opens: "Waiting for the employee to activate the account"; the list shows "Awaiting activation" |
| 4 | Open the newest file in `.local\mail-outbox`, copy the link, and open it in a **private window**. Set a password, then sign in there as the new employee | The navigation shows only **Customers** and **Accounts** |
| 5 | As the administrator, edit the role and remove "View customers". In the private window, move to another page or reload | Only **Accounts** remains |
| 6 | As the administrator, open the employee's details → **Edit**. Change the name and phone | Saved. The email cannot be edited anywhere |
| 7 | **Change role** for the employee to another role | Saved. Their navigation follows the new role on their next request |
| 8 | **Deactivate** the employee and confirm. Then use the private window | The employee's session ends, and they return to Sign in. **Activate** restores the account |
| 9 | Open **your own** details in the Employees list | "This is your account"; no Change role or Deactivate actions |
| 10 | In Roles, open **System Administrator** | "Protected" badge and notice; no Edit or Delete. The breadcrumb reads "Roles & Permissions / Role details" |
| 11 | Open the row menu of a role that is assigned to an employee | "Delete unavailable: N employee(s) assigned". On an unassigned role, **Delete** asks for confirmation and removes it |
| 12 | Create a role whose name differs from an existing one only in letter case | Refused: the name already exists |
| 13 | Open the **Permission matrix** tab | The breadcrumb reads "Roles & Permissions / Permission matrix"; one table per module; neutral check marks and dashes; role names link to their details |
| 14 | Give a test employee a role with only "View employees" and "View roles", sign in as them, then open an employee and a role | A "View only" notice and no actions (the wording of copy item V10) |
| 15 | Narrow the window to phone width (about 390 px), or use the developer tools device view | Lists become cards. Dialogs, menus and pagination stay usable, with no sideways scrolling |
| 16 | Keyboard only: Tab to **Add employee**, press Enter, then Escape | Focus goes to "First name" and returns to the button |

### 5.3 After the checks

Stop `npm run dev` with Ctrl+C, then run `npm run db:stop`. Report each check as PASS or FAIL, and decide on V9, V10 and V11. Closure and the implementation commit happen only on your explicit approval.
