# 02 — Legacy Project Audit

> **Do not publish this repository** while the owner actions in §7 are open. This document describes a security exposure in a public repository. It contains no secret values.

Evidence date: Stage 00A, re-verified at the start of Stage 00B (2026-11-27). Method: **static analysis only**. The legacy application and its tests were not executed, and no database was contacted. Runtime behavior inferred from code is marked *(inferred)*.

## 1. Verified references

| Reference | Commit |
|---|---|
| `master`, `origin/master`, local tag `legacy/v1-master` | `20d5077ec67935e20f069e5c2c68eccd9da47411` (2023-03-26) |
| `origin/UpdateAndSmallingCode`, local tag `legacy/v1-refactor` | `212c47fc2362b38e8125d3f1acec5b93ea123eb1` (2023-03-27, child of the above) |

The history contains exactly these two commits. The tags exist only in the original local clone and have not been pushed. Line references below are for `master` unless stated otherwise.

## 2. Architecture

```text
Clinet/BankMangment/   React + Vite (JSX); components in src/Components/
Server/
  Server.js            startup, database connection, and Express setup together
  app.js               exports an undefined variable (broken)
  Config/MongooseConiction.js   empty file
  JWT/tokenApi.js      token creation and an unused verifier
  Models/UserModel.js  the only model
  Route/UserRoute.js   all routes and all business logic
  Test/Server.test.js  one test
```

Directory and file names are quoted as they exist, including spelling mistakes.

One MongoDB collection (`Users`) mixes employee, customer, and account concepts (`Server/Models/UserModel.js:3-34`): `email` and `passportId` unique, `password`, `typeUser` free-text, floating-point `cash` and `credit` without minimums, no timestamps, no transaction records.

## 3. Existing functionality

| Function | State (from code) |
|---|---|
| Login | Present, insecure |
| Logout | Ineffective: removes a cookie that is never set and keeps `localStorage` (`Navbar.jsx:17-20`) |
| List, add, open user | Present |
| Set cash / set credit directly | Present |
| Withdraw, transfer | Present, unsafe |
| Edit and delete user | API only |
| Deposit, transaction history, roles, reports, audit, signup | Absent (signup link has no target, `Login.jsx:73`) |

## 4. Dependencies

| Package | Locked version |
|---|---|
| react, react-dom | 18.2.0 |
| react-router-dom | 6.9.0 |
| vite, @vitejs/plugin-react | 4.2.1, 3.1.0 |
| antd, @fortawesome/fontawesome-free | 5.3.2, 6.3.0 (both unused) |
| js-cookie | 3.0.1 |
| react-fontawesome | Git dependency over SSH (installation needs an SSH key) |
| jest, supertest, nodemon | 29.5.0, 6.3.3, 2.0.22 |
| cors, dotenv, cookie-parser, uniqid | 2.8.5, 16.0.3, 1.4.6, 5.4.0 |

- `express`, `mongoose`, `bcrypt`, and `jsonwebtoken` are imported but **not declared, not locked, and not present** in `node_modules`. The server cannot run from a fresh clone, and the intended versions are unknown.
- `Server/package.json` has a duplicate `test` key; `nodemon` is a production dependency.
- Dependency vulnerability audit: **NOT_TESTED**.
- 4554 of 4587 tracked files are inside `Server/node_modules`. The only ignore file is `Clinet/BankMangment/.gitignore`. There is no root README, CI configuration, or license.

## 5. Authentication and authorization

| Severity | Finding | Evidence |
|---|---|---|
| Critical | No route performs authentication or authorization; `Verify` is never called | `UserRoute.js`, `tokenApi.js:10` |
| Critical | User list and detail return password hashes to anyone | `UserRoute.js:7-25` |
| Critical | Unauthenticated user creation accepts arbitrary type and balances | `UserRoute.js:67-81` |
| Critical | Update replaces the whole document with the request body; delete is open | `UserRoute.js:28-64` |
| High | Login response includes the password hash | `UserRoute.js:233` |
| High | Query-operator injection through the login email field *(inferred)* | `UserRoute.js:219` |
| High | Tokens and user data written to logs | `tokenApi.js:6,12`, `UserRoute.js:15,30` |
| Medium | Account enumeration; wrong password returns HTTP 200; no rate limiting | `UserRoute.js:216-240` |
| Medium | Token and user object kept in `localStorage`; the client never sends an `Authorization` header | `Login.jsx:47-48` |
| Medium | Token claim `type` is always undefined (field is `typeUser`) | `tokenApi.js:5` |
| Medium | Client guard uses a weak condition and covers only the navigation bar | `Navbar.jsx:12` |
| Medium | No security headers; internal error messages returned to clients | `Server.js`, `UserRoute.js:79` |

## 6. Financial consistency

| Severity | Finding | Evidence |
|---|---|---|
| Critical | Transfer amount arrives as a string, so the receiver balance is concatenated (`100 + "50"` → `"10050"` before persistence casting) | `EditUser.jsx:119`, `UserRoute.js:202` |
| Critical | Negative amounts accepted: a negative withdrawal raises the balance; a negative transfer takes money from the receiver | `UserRoute.js:135-210` |
| Critical | Cash and credit can be set to arbitrary values without authorization | `UserRoute.js:85-132` |
| Critical | Transfer performs two independent saves; a partial failure loses money | `UserRoute.js:199-203` |
| High | Read-modify-write race allows double spending and lost updates *(inferred)* | `UserRoute.js:135-210` |
| High | Self-transfer is not rejected and can create money *(inferred)* | `UserRoute.js:167-210` |
| High | No idempotency and no ledger, so no audit or reconciliation | — |
| Medium | `credit` acts as an overdraft; floating-point money | `UserRoute.js:135-210` |
| Low | Misspelled fields (`user.eamil`) and non-existent `user.name` | `UserRoute.js` |

The string and negative-amount behaviors were confirmed with an isolated JavaScript expression, not by running application code.

**Branch `UpdateAndSmallingCode`** is not a safer base: `user[typeOfUpdate] = update` writes any client-named field, including type and password (`UserRoute.js:83-102` on that branch), and its error path calls an undefined `next`, likely crashing the process *(inferred)*. Transfer defects are unchanged.

## 7. Security findings (sanitized)

| ID | Finding | Status |
|---|---|---|
| SEC-LEG-01 | `Server/.env` is tracked on both branches, in a repository verified as **public** during Stage 00A. It holds a remote database connection string containing credentials, and a weak token-signing secret. | **OWNER_ACTION_REQUIRED** |
| SEC-LEG-02 | `Server/Test/Server.test.js` contains a hard-coded test password and an email address. | **OWNER_ACTION_REQUIRED** (rotate if reused) |

Treat both credential categories as **compromised**. Their validity was not and will not be tested. A path-only pattern search outside `node_modules` found no other credential file; this was not a comprehensive secret scan.

Required owner actions: revoke or rotate the database user credential; review database access logs and the network allowlist; replace the signing secret; change the same values wherever reused; consider making the repository private; plan history remediation separately. The new independent history does **not** remediate the exposure. A detailed local note is kept at `.local/SECURITY_REMEDIATION.md`, which is intentionally not tracked.

## 8. Testing limitations

- One test exists. Importing the server connects to the database configured in the legacy environment file, and the test writes a record. **It must never be run.**
- No frontend tests, no test database isolation, no CI.
- Visual and responsive behavior of the legacy UI: **NOT_TESTED**. Hand-written CSS, hard-coded API URL, and full page reloads were observed in code.

## 9. Why rebuild instead of migrate

1. The data model cannot express customers, accounts, employees, roles, or a ledger.
2. Authorization is absent, so every route would need rewriting.
3. Money handling is wrong in type, validation, and atomicity.
4. Core server dependencies are undeclared, so no reproducible baseline exists.
5. The history carries credentials and generated dependencies.
6. The approved stack requires TypeScript and a different structure on both sides.

The legacy code is used only as a historical reference for feature intent. No legacy source file is copied into this repository.

## 10. Preservation relationship

```mermaid
flowchart LR
  A["Original local clone<br/>master + legacy tags"] -. same remote URL .- R[("GitHub repository<br/>legacy branches only")]
  B["New repository<br/>rebuild/v2, independent root commit"] -. origin configured, never fetched or pushed .- R
```

The new repository shares no Git objects or ancestry with the legacy one. See [ADR-004](../decisions/ADR-004-independent-rebuild-history.md).
