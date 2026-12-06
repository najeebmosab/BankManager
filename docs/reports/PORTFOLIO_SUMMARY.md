# BankManager — portfolio summary

An internal bank-management system for employees, rebuilt from a legacy MERN project as a portfolio piece. **Simulated money and synthetic data only; not a regulated or production banking platform.**

**What it does.** Sign-in with rotating sessions and password recovery; dynamic role-based access (26 permissions, five default roles); customers and bank accounts with lifecycle rules; deposits, withdrawals and internal transfers with idempotent, recoverable server-side execution; employee and role administration; dashboard and four reports in Asia/Jerusalem business days; a read-only audit log with redaction; settings and profile.

**Engineering highlights.**
- Money as int64 minor units end to end; every balance change, ledger entry and audit record commits in one transaction, with business conditions in the update filter.
- Deny-by-default API (55 operations) proven by a route-inventory test; live permission re-check inside mutations.
- 4,511 recorded automated test executions (about 4,150 distinct tests; the browser layer repeats tests across viewports): 1274 server, 1002 client, 1376 against a real MongoDB replica set, 769 browser runs (axe, keyboard, touch, responsive 320 to 2560), 90 end-to-end journeys.
- Approved design system (Midnight Indigo), reusable component library, route-level code splitting (268 KB gzipped initial JavaScript).
- Decisions recorded as ADRs and stage registers; honest statuses (`PASS`, `NOT_TESTED`, `OWNER_WAIVED`).

**Honest limits.** Not published; S4-9 (compromised-password list), production mail, load measurements, human accessibility audit and owner manual acceptance are open. See the [delivery report](FINAL_DELIVERY_REPORT.md#7-publication-and-deployment-blockers).
