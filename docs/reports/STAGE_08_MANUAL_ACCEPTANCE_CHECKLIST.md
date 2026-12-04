# Stage 08 — manual acceptance checklist (owner)

Date: 2026-12-04. Financial transactions under ADR-014 B+ ([Stage 08 report](STAGE_08_REPORT.md)). Report each check as PASS or FAIL. Closure and the closure commit happen only on your explicit approval; nothing is pushed.

These checks use the real client, API, and **development** database. **Data note:** every deposit, withdrawal, and transfer you make is a permanent ledger record; transactions are never edited or deleted (BR-FIN-06). Use small amounts and synthetic descriptions. The demo-data command (`db:seed-demo`) is **not** part of this checklist and must not be run on the development database without your separate approval (FD-06).

This is also your first look at the Stage 08 financial screens. The visual design is the approved Midnight Indigo system with the Stage 08 financial delta (FD-05): [design delta](../design/STAGE_08_FINANCIAL_DESIGN_DELTA.md), [visual comparison](STAGE_08_VISUAL_COMPARISON.md). Your visual acceptance of the running screens is part of this gate.

## 1. Start

1. In PowerShell, in `C:\Dev\BankManager`, run `. C:\Dev\tools\use-bankmanager-node.ps1`.
2. **Once only, recommended backup** (the agent may not copy database files, so this is yours): with the database stopped (`npm run db:status` reports `stopped`), copy the folder: `Copy-Item C:\Dev\data\bankmanager\development C:\Dev\data\bankmanager\development-backup-2026-12-04 -Recurse`. To restore it later, stop the database and copy it back.
3. Run `npm run db:start`.
4. **Once only**, add the Stage 08 collection, indexes, and permissions to the development database (additive: nothing is dropped or reset; existing records are kept): `npm run db:provision`, then `npm run db:init`, then `npm run db:verify` (expect no error).
5. Run `npm run dev`. Keep that window open.
6. Open `http://localhost:5173` in Chrome and sign in with your administrator account.

Close heavy programs you do not need; the computer has 8 GB of memory.

## 2. Preparation: a second employee

| # | Step | Expected |
|---|---|---|
| 1 | **Roles & Permissions → Create role** "Teller (test)" with: View customers, View accounts, View transactions, Deposit, Withdraw, Transfer | Saved |
| 2 | **Employees → Add employee** with a synthetic name and an `@example.com` email, role "Teller (test)". Open the newest file in `.local\mail-outbox`, open its link in **Edge** (another browser), set a password, sign in | The navigation shows Customers, Accounts, Transactions |
| 3 | As the administrator, open an **active** customer (create one if needed) and open two accounts for it (**Open account**) | Both accounts show ₪0.00 |

## 3. Money movements (Chrome, administrator)

| # | Step | Expected |
|---|---|---|
| 4 | Open the first account → **Deposit**. Enter `1000`, a description, **Review** | The review shows the amount, "Cash received", the account, and "Nothing has been sent yet. Check every value." The confirm button reads **Deposit ₪1,000.00**; nothing was sent yet |
| 5 | Press **Back**, change nothing, **Review** again, then **Deposit ₪1,000.00** | "Deposit completed" with a TRX number. The account balance is ₪1,000.00 |
| 6 | **Withdraw** `5000` from the same account | "Withdrawal not performed": not enough balance, no figure shown, "No money moved". Balance still ₪1,000.00 |
| 7 | **Withdraw** `12.505` | The amount field refuses a third decimal; nothing is sent |
| 8 | **Transactions → Transfer**: from the first account to the second, `250` | "Transfer completed". Balances ₪750.00 and ₪250.00; the total is unchanged |
| 9 | Click the **Transfer** confirm button twice quickly in a new transfer of `1` | Exactly one transfer appears in **Transactions** |
| 10 | In **Transactions**, open a row | The details dialog shows number, type, amount, accounts, employee, date, and balances before and after. No edit or delete action |
| 11 | Open the customer → **Transactions** tab, and the account → **Transaction history** | The same movements; a row opens its details and **Close** returns to where you were |
| 12 | **Freeze** the second account, then try to **Withdraw** from it | No money action is offered on a frozen account. Unfreeze it afterwards |
| 12b | **Suspend** the customer (customer profile → **Suspend customer**). Open the first account, then **Transactions → Deposit** `1` into that account | The account page shows "The account holder is suspended" and no money action. From **Transactions** the account can be picked (the server decides the customer's status), and the result is "Deposit not performed" with "Customer is not active"; no money moved. Reactivate the customer afterwards |
| 12c | On the first account (it holds money), choose **Close account** | Closing is refused: "The balance must be exactly ₪0.00". The account stays active. Do not empty and close it; closing is permanent |
| 12d | Simultaneous withdrawals. Deposit so that the second account holds exactly ₪20.00. In Chrome (administrator) and in Edge (the teller), each prepare a **Withdraw** of `15` from it and stop on the review step. Then press both confirm buttons within about a second | Exactly one withdrawal completes. The other shows "Withdrawal not performed" (not enough balance) with "No money moved". The balance is ₪5.00, never negative, and **Transactions** shows one withdrawal of ₪15.00 |

## 4. Uncertain outcome and recovery (two employees, two browsers)

The browser's **Offline** switch (F12 → Network → No throttling ▾ → Offline) stops a request before it reaches the server: the browser cannot tell whether the server registered it. A lost answer *after* the server performed the operation ("Outcome not confirmed", then a retry that replays the original result) cannot be produced by hand; it is covered by the automated end-to-end tests.

| # | Step | Expected |
|---|---|---|
| 13 | In Edge (the teller), open the first account → **Withdraw** `10`, **Review**. Set **Offline**, then press **Withdraw ₪10.00** | An amber "Registration not confirmed" dialog: never "failed", never "completed". Escape and the close button do not close it |
| 14 | Set **No throttling** (online). Press **Retry registration** | "Confirm the withdrawal": registered, nothing performed (the balance is unchanged). Press **Withdraw ₪10.00** → "Withdrawal completed", performed once |
| 15 | Repeat check 13, go back online, press **Retry registration**, then **Resolve later** | An amber banner "An operation has no confirmed outcome" shows on every page, with **Resolve it** and no dismiss button |
| 16 | Still in Edge, start a **Deposit** | "Resolve the earlier operation first"; no form is offered |
| 17 | In Edge, reload the page (F5) | The banner is still there (it comes from the server, not the browser) |
| 18 | In Chrome (administrator), open `http://localhost:5173/transactions/unresolved` | "Nothing to resolve": another employee never sees the teller's operation |
| 19 | In Edge, **Resolve it** → **Retry safely** → **Not now** | Nothing is sent; the page stays |
| 20 | **Cancel operation** → **Cancel withdrawal ₪10.00** | "Withdrawal cancelled. It will never be performed. No money moved." The banner disappears; the balance is unchanged |
| 21 | Repeat check 15 to leave a pending operation. As the administrator, remove **Withdraw** from "Teller (test)". In Edge, reload the page and open **Resolve it** | **Retry safely** is gone; **Cancel operation** still works |
| 22 | In Edge, press F12 → **Application** → Local storage and Session storage | No amount, account number, description, key, or token is stored (only the router's scroll positions and the sidebar state) |

## 5. Screens and layout

| # | Step | Expected |
|---|---|---|
| 23 | Narrow the Chrome window to a phone width (or F12 → device toolbar, 390 × 844) and repeat check 4 and the review | The dialog fits; buttons are reachable; no sideways scrolling |
| 24 | Using only the keyboard: Tab to **Deposit**, Enter, fill the fields, Tab to **Review**, Enter | Focus starts in the first field; the confirm button is never focused automatically; Escape on the details step returns focus to **Deposit** |
| 25 | Visual acceptance: compare the screens with the [visual comparison](STAGE_08_VISUAL_COMPARISON.md) and the approved design | Your judgement: accepted, or list the changes you want |

## 6. After the checks

Stop `npm run dev` with Ctrl+C, then run `npm run db:stop`. Report each check as PASS or FAIL, and your visual decision (check 25). On your approval Stage 08 is closed and committed locally; nothing is pushed. Stage 09 is not started.
