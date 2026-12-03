# Stages 06 and 07 — combined manual acceptance (owner)

Date: 2026-12-03. One checklist for both stages (accelerated workflow, Stage 06 register P6-05). Checks 1 to 17 are the Stage 06 checks of the [Stage 06 report](STAGE_06_REPORT.md#52-checks), unchanged except check 3, whose expected tabs changed when Stage 07 added the Accounts section. Checks 18 to 31 cover Stage 07 ([report](STAGE_07_REPORT.md)). Report each check as PASS or FAIL. Closure and commits happen only on your explicit approval.

These checks use the real client, API, and development database. **Data note:** customers and accounts you create stay in the development database, because neither is ever deleted. Use synthetic names, an `@example.com` email, and invented nine-digit national IDs (for example `900000101`). No check can give an account a non-zero balance: money movements are Stage 08. Closure with a balance is covered by the automated tests (T-FIN-20).

## 1. Start

1. In PowerShell, in `C:\Dev\BankManager`, run `. C:\Dev\tools\use-bankmanager-node.ps1`.
2. Run `npm run db:start`, then `npm run dev`. Keep that window open.
3. Open `http://localhost:5173` in Chrome and sign in with your administrator account.

Close heavy programs you do not need while testing; the computer has 8 GB of memory.

## 2. Stage 06 — customers

| # | Check | Expected result |
|---|---|---|
| 1 | Open **Customers** | The list (or "No customers yet" with **Add customer**); the Status, From, and To filters; "1–N of N" below the table |
| 2 | **Add customer**: try to save the empty form | Every field is marked, and a summary says how many fields need attention; nothing is sent |
| 3 | Fill it in (names, national ID `900000101`, date of birth, `@example.com` email, phone `+972500000101`, address) and save | "Customer added". The profile opens with a `CUS-` number and the "Active" badge. The breadcrumb reads "Customers / Customer profile" (S6-05). The tabs are **Personal information** and **Accounts** (Accounts is new in Stage 07 and needs "View accounts") |
| 4 | Add a second customer with the **same** national ID | "Another customer already uses this national ID" on that field; your other values are kept |
| 5 | Back on the list, type part of the last name in the search | The customer is found. The address bar does **not** contain what you typed |
| 6 | Search with the first 8 digits of the national ID, then all 9 | 8 digits: not found by national ID. 9 digits: found. The list always shows the national ID masked (`*****0101`) |
| 7 | Profile → **Edit**: change the last name and save; then open **Edit** again and save without changes | "Customer updated" and the new name. The second time: "There are no changes to save", and nothing is sent |
| 8 | **Suspend** and confirm | The "This customer is suspended" banner. Only **Edit** and **Reactivate** are offered (no Deactivate) |
| 9 | **Reactivate**, then **Deactivate** and confirm | Deactivation succeeds, because the customer has no accounts. The "This customer is inactive" banner. **Reactivate** brings back "Active" |
| 10 | Open the row menu (⋯) of a customer in the list | Only the actions allowed for that status |
| 11 | Give a test employee a role with only "View customers", and sign in as them in a private window | Customers can be listed and opened, but there is no Add, Edit, Suspend, Deactivate, or Reactivate, and no Accounts tab |
| 12 | Narrow the window to about 390 px wide (or the device view) | The list becomes cards; the dialogs open as sheets; there is no sideways scrolling |
| 13 | Keyboard only: Tab to **Add customer**, press Enter, then Escape | Focus goes to "First name", then back to the button |
| 14 | **Stale edit, different fields (P6-03).** Open the same customer's profile in two tabs, A and B. In A, open **Edit** and change the phone, but do not save. In B, open **Edit**, change the last name, and save. Then save in A | A shows "Someone else changed this customer" and "Nothing was saved". The last name now shows B's value; your phone is kept. Nothing is sent until you press **Save after review**; then "Customer updated", and the profile shows both changes |
| 15 | **Stale edit, same field (P6-03).** Repeat 14, but change the phone in both tabs to different values; save B first, then A | A lists "Phone: the latest record has “…”" with B's value, and the field keeps your value. Press **Cancel** and discard: the profile keeps B's phone. Or press **Save after review**: only then does your phone replace it |
| 16 | **A status change makes a form stale (P6-03).** In A, open **Edit** and change a field. In B, **Suspend** the customer. Save in A | The conflict notice; nothing saved; the profile is suspended and unchanged otherwise |
| 17 | **Answer without "View customers" (P6-04).** Give a test role "View customers" and "Create customers", and sign in as that employee in a private window. Open **Add customer** and fill the form, but do not save. In your administrator window, remove "View customers" from that role. Then save in the private window. Optional: watch the request in DevTools → Network | "Customer added", but the profile does **not** open. Optional: the answer's `data` holds only `id`, `customerNumber`, `status`, and `updatedAt`. **Afterwards restore or delete the test role** |

## 3. Stage 07 — accounts

Use an active customer from the checks above (for example the one from check 3, reactivated).

| # | Check | Expected result |
|---|---|---|
| 18 | Open **Accounts** in the navigation | The account list (or "No accounts yet"); the Status and Type filters; the search "Search by account number" |
| 19 | Customer profile → **Accounts** tab → **Open account**; choose **Current** and confirm | "Account opened with a balance of ₪0.00". The account page opens: an `ACC-` number as the heading, balance ₪0.00, "Active", type Current, the customer's name and status in the holder card |
| 20 | On **Accounts**, press **Open account**; find the customer by name in "Find customer", choose them and **Savings**, and confirm | The same success; the customer now has two accounts in the profile's Accounts tab |
| 21 | On **Accounts**, type the first characters of an account number (for example `ACC-0`), and also try lower case | The matching accounts are listed; lower case finds the same accounts; the address bar shows the search |
| 22 | On an account page, **Freeze** and confirm | "Account frozen"; the "Frozen" badge. Only **Unfreeze** is offered (no Close account) |
| 23 | **Unfreeze** and confirm | "Account unfrozen"; "Active" again |
| 24 | **Close account** and confirm with **Close account permanently** | "Account closed"; the "Closed" badge and a closing date; no action is offered any more |
| 25 | **Blocked deactivation (now possible by hand).** On the profile of the customer with the remaining open account, **Deactivate** and confirm | "Deactivation is blocked", with the list of open accounts (the closed account is not listed); each number links to its account page. The customer stays active |
| 26 | **Suspend** that customer, then open its **Accounts** tab | "An account can be opened only for an active customer. This customer is suspended." and no **Open account**. The existing account can still be frozen and unfrozen (D7-01, see section 4). **Reactivate** the customer afterwards |
| 27 | Account page → **Transaction history** | "No transactions yet" (no money movement exists before Stage 08); the Type, From, and To filters |
| 28 | Give a test employee a role with only "View accounts", and sign in as them in a private window | **Accounts** lists the accounts **without** the customer column; an account page has no holder name and no Freeze, Unfreeze, or Close action; there is no Transaction history tab. **Afterwards restore or delete the test role** |
| 29 | Give a test role "View customers", "View accounts", and "Manage customer status" only, and sign in as them; try check 25's deactivation | The blocked view lists the open accounts, but there is no **Open account** anywhere and no lifecycle action on account pages. Then remove "View accounts" from the role and repeat: the blocked view says your role cannot view accounts and lists none. **Afterwards restore or delete the test role** |
| 30 | Narrow the window to about 390 px | The account list becomes cards; the account page stacks its cards; the dialogs open as sheets; no sideways scrolling |
| 31 | Keyboard only: on an account page, Tab to **Freeze**, press Enter, then Escape | The dialog opens, closes, and focus returns to **Freeze** |

## 4. Decisions to confirm at this gate

| Item | Question | Your answer |
|---|---|---|
| D7-01 (OI-11) | May freeze, unfreeze, and close proceed whatever the customer's status (as in check 26)? | Yes / No |
| D7-04 | Should freeze, unfreeze, close, and open answer only an acknowledgement (number and status, no balance or customer) to an employee without "View accounts"? | Yes / No |
| D7-12 | Should the customer's account list (API-14) and the account history (API-22) offer no text search, since the contract names none? | Yes / No |

## 5. After the checks

Stop `npm run dev` with Ctrl+C, then run `npm run db:stop`. Report each check as PASS or FAIL, and answer the three decisions. On your approval: Stage 06 and Stage 07 are closed, and Stage 07 is committed locally; nothing is pushed.
