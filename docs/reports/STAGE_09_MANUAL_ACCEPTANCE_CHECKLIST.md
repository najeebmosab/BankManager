# Stage 09 — manual acceptance checklist (owner)

Date: 2026-12-05. Dashboard and reports ([Stage 09 report](STAGE_09_REPORT.md)). Report each check as PASS or FAIL. Closure and the closure commit happen only on your approval; nothing is pushed.

These checks use the real client, API, and **development** database, with the records you created during the Stage 08 acceptance. Stage 09 reads data only: it adds no collection, index, or permission, so **no provisioning step is needed**. Only check 4 creates a record (a ₪1.00 deposit, permanent like every ledger record).

## 1. Start

1. In PowerShell, in `C:\Dev\BankManager`, run `. C:\Dev\tools\use-bankmanager-node.ps1`.
2. If `npm run dev` is still open from the Stage 08 acceptance, stop it with Ctrl+C. Then run `npm run db:start` (if `npm run db:status` says `stopped`) and `npm run dev`.
3. Open `http://localhost:5173` in Chrome and sign in as the administrator.

## 2. Overview (administrator)

| # | Step | Expected |
|---|---|---|
| 1 | Open **Overview** | "Figures as of … (Asia/Jerusalem)". **Total customer balances** equals the sum of the balances in **Accounts** (all statuses). **Customers** equals the number in **Customers**; **Active accounts** counts only active accounts |
| 2 | Compare **Deposits / Withdrawals / Transfers today** with **Transactions** for today | Each card shows the count and amount of its own type only. Your Stage 08 transfers (₪250.00 and ₪1.00, if made today) appear only under **Transfers today**, never in deposits or withdrawals |
| 3 | In **Transaction activity**, choose **7 days**, **30 days**, **90 days**, then **View as table** | The address shows `?days=…`; the chart and its table change; the table lists every day with deposits, withdrawals, and transfers separately |
| 4 | Press **Deposit** (quick action) and deposit `1` into any active account | The existing deposit dialog opens. After "Deposit completed", **Deposits today** and **Total customer balances** each rise by exactly ₪1.00, and the deposit is first in **Recent transactions** |
| 5 | Click a row in **Recent transactions**, then **Close**; then **View all transactions** | The details dialog opens and closes back to the overview; the link opens the full list |

## 3. Permissions (second browser, Edge)

| # | Step | Expected |
|---|---|---|
| 6 | As the administrator, create role "Dashboard reader (test)" with only **View the dashboard** and **View customers**, and assign it to the teller you used in Stage 08 (for example Khaled Mansour). Sign in as that teller in Edge | **Overview** shows only **Customers** and **Customers by status**. No balance, no account count, no today cards, no activity chart, no recent transactions, no quick actions, and no **Reports** item. `http://localhost:5173/reports` shows "Access denied" |
| 7 | Change the role to only **View the dashboard**, **View reports**. Reload Edge | Overview: "Nothing to summarize for your role". **Reports** is available with all four tabs (`reports.view` alone suffices, OI-06) |
| 8 | Afterwards, give the teller back the role you want them to keep | — |

## 4. Reports (administrator, Chrome)

| # | Step | Expected |
|---|---|---|
| 9 | Open **Reports** → **Financial** | Default period: the last 30 days ending today. Deposits, Withdrawals, **Net external flow** (deposits minus withdrawals, may be negative), and **Transfer volume** (separate, "Internal: not a deposit or withdrawal"). **Current balances** shows "As of …" and the same total as the Overview |
| 10 | Set **From** after **To**; then a period longer than 366 days | A field error and "Correct the date range"; no figures are shown |
| 11 | Restore a valid period, then open **Customers**, **Accounts**, **Employee activity** | The period is kept between tabs. Customers: new customers in the period and the current status counts. Accounts: opened and closed in the period, the type × status table, balance by type. Employee activity: only employees with a transaction in the period (the administrator and the teller), with counts and amounts per type; sort by **Employee** and **Number** |
| 12 | Narrow Chrome to a phone width (F12 → device toolbar, 390 × 844) on Overview and Reports | One column, no sideways scrolling; the period sits behind **Filters**; recent transactions become records |
| 13 | Using only the keyboard on Overview: Tab to **View as table**, press Enter | The table opens; focus is visible throughout |
| 14 | Visual acceptance: compare with the [captures](STAGE_09_REPORT.md#5-visual-evidence) and the approved design | Your judgement: accepted, or list changes |

## 5. Decision requested

**D9-01:** confirm OI-05 (dashboard permission map), OI-06 (`reports.view` alone grants all four reports, with minimal employee identity), and OI-15 (366-day reports; 7, 30, 90-day activity), implemented exactly as specified ([register](../progress/STAGE_09_DECISION_REGISTER.md)).

## 6. After the checks

Stop `npm run dev` with Ctrl+C, then `npm run db:stop`. Report each check and your decisions. On your approval Stage 09 is closed and committed locally; nothing is pushed; Stage 10 is not started.
