# Stage 10 — manual acceptance checklist

Date: 2026-12-06. The owner delegated closure on automated evidence in the combined Stage 10 and 11 mission. **No check below was performed by a person: every one is `OWNER_WAIVED`, none is a manual PASS.** The owner may perform them at any time.

| # | Step | Expected | Status |
|---|---|---|---|
| 1 | Open **Settings**; change the bank name; save | "Settings saved"; the shell shows the new name | OWNER_WAIVED |
| 2 | Edit the name and leave the page | The unsaved-changes prompt appears | OWNER_WAIVED |
| 3 | Currency and time zone fields | Read only | OWNER_WAIVED |
| 4 | Open **Audit Logs**; filter by action, entity, employee, dates | Chips show; the address keeps the filters; paging is stable | OWNER_WAIVED |
| 5 | Open an entry | Copyable IDs; before and after; personal fields read "Changed — value not recorded" | OWNER_WAIVED |
| 6 | Customer profile → **Activity** | Present only with `auditLogs.view` | OWNER_WAIVED |
| 7 | **Profile** | Own data; change the name and phone | OWNER_WAIVED |
| 8 | Change the password | All sessions end; sign-in shows "Your password was changed" | OWNER_WAIVED |
| 9 | Teller without `auditLogs.view` and `settings.manage` | No Audit Logs item; `/audit-logs` and `/settings` show access denied; the bank name still shows | OWNER_WAIVED |
| 10 | Visual comparison at 390, 768, 1440 | Matches the approved design | OWNER_WAIVED |
