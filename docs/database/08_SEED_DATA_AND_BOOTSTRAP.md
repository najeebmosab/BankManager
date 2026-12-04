# 08 — Seed Data and Bootstrap

Run `npm run db:seed` (development) or `npm run db:seed -- test`, with `NODE_ENV` equal to the target (from the root `.env` file or the environment). Prerequisites: the instance is running, provisioned, and initialized. The server never seeds by itself.

## Guard

Refused unless: `NODE_ENV` is explicitly `development` or `test`; the host is `127.0.0.1`; database and replica set are the expected ones; the server reports that member; and the connected user holds the maintenance role of that database. `NODE_ENV=production` is always refused.

## What one run does (single transaction)

| Data | Behaviour |
|---|---|
| 26 permissions | Inserted or synchronized; the catalog is application-owned |
| Four ordinary default roles | Created only when **no role exists** at the start. Later edits and deletions are preserved |
| Protected role (`systemKey: SYSTEM_ADMINISTRATOR`) | Always present, complete, with its approved name and description; restored if damaged |
| Settings `system` (`BankManager`, ILS, Asia/Jerusalem) | Created if missing; never reset |

It creates no employee, credential, administrator account, customer, account, transaction, or audit entry.

## Development administrator

`npm run db:seed-admin` (Stage 04; OI-18, S4-14, owner decision D3) creates **one** activated employee holding the protected role, with synthetic profile data (`Development Administrator`). It runs after `db:setup`, as the application database user, in one guarded transaction with its audit entry.

| Input | Source |
|---|---|
| `NODE_ENV`, `PASSWORD_BLOCKLIST_MODE`, optional `BCRYPT_COST` | Shell or root `.env` |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | **Only** the environment of the calling terminal; never read from a `.env` file; no default |

```powershell
$env:SEED_ADMIN_EMAIL = 'admin@bank.example'   # a synthetic address
$env:SEED_ADMIN_PASSWORD = Read-Host -MaskInput 'Administrator password'
npm run db:seed-admin
Remove-Item Env:SEED_ADMIN_EMAIL, Env:SEED_ADMIN_PASSWORD
```

The password follows the same policy as every password: at least 15 characters, at most 72 UTF-8 bytes, not built from the email address or the bank name, and not a short repeated pattern. It is never printed or logged.

A repeat with the same email changes nothing, whatever the state of that employee. The command never changes an existing employee or password.

| Refusal (nothing is changed) | Cause |
|---|---|
| `MISSING_CREDENTIALS`, `INVALID_EMAIL`, `PASSWORD_REFUSED` | Fix the variables |
| `BLOCKLIST_UNAVAILABLE` | The configured synthetic index cannot be read |
| `REFERENCE_DATA_MISSING` | Run `npm run db:seed` first |
| `EMAIL_CONFLICT` | The email belongs to an employee without the protected role |
| `ADMINISTRATOR_EXISTS` | Another employee already holds the protected role |
| `SeedTargetError` | Wrong mode, host, database, replica set, port, or database role |

## Financial demo data (Stage 08)

`npm run db:seed-demo` (08 §8, FD-06) adds synthetic customers (reserved national IDs `990000001` to `990000006`, emails at `example.test`), their accounts, and 18 money movements. Everything goes **through the application's services**: customer creation, account opening, and registered, executed financial operations. No balance is ever written directly, so every ledger invariant holds.

- It acts as the development administrator, inside a session of its own that it revokes at the end. Run `db:seed-admin` first.
- It is additive and repeatable. Customers are found by national ID first, and accounts are opened only up to the plan. Each movement has a fixed idempotency key, so a repeated or interrupted run replays instead of moving money twice.
- A planned national ID that already belongs to another customer stops the run. That customer is never used or changed.
- It prints counts only.
- **Development database:** it refuses unless the caller sets `SEED_DEMO_DATA_CONFIRM=add-synthetic-data`. The owner's separate approval is required (FD-06), and it was **not** run on the development database in Stage 08.
- Tested on `bankmanager_test` (`demo-data.db.test.ts`).

## Failures (nothing is changed)

| Error | Cause | Action |
|---|---|---|
| `PROTECTED_ROLE_CONFLICT` | An ordinary role uses the protected role's name | Rename it, then rerun |
| `INCONSISTENT_REFERENCE_DATA` | Employees without any role, an employee with a missing role, or a role with a missing permission | Repair the references deliberately |
| `CONCURRENT_SEED` | Runs kept colliding | Rerun |

A concurrent run that loses the race retries the whole transaction and then finds the data present. An interrupted run leaves nothing.

"Restored if damaged" does not cover a **deleted** protected role that employees still reference. The seed refuses (`INCONSISTENT_REFERENCE_DATA`), and a newly created role would have another identifier. Recovery is a deliberate manual step by the database owner: reinsert the protected role with the original `_id` that the employees reference, then rerun the seed, which completes it. Preventing the deletion is a Stage 05 service duty; the database permits it to the runtime user.

## Default permission matrix

Authoritative source: [03 §5.2](../specifications/03_REQUIREMENTS_AND_SCOPE.md). A = System Administrator, M = Bank Manager, T = Bank Teller, C = Customer Service Officer, U = Auditor.

| Permission | A | M | T | C | U |
|---|:-:|:-:|:-:|:-:|:-:|
| `customers.view` | ✔ | ✔ | ✔ | ✔ | ✔ |
| `customers.create` | ✔ | ✔ |  | ✔ |  |
| `customers.update` | ✔ | ✔ |  | ✔ |  |
| `customers.manageStatus` | ✔ | ✔ |  | ✔ |  |
| `accounts.view` | ✔ | ✔ | ✔ | ✔ | ✔ |
| `accounts.create` | ✔ | ✔ |  | ✔ |  |
| `accounts.freeze` | ✔ | ✔ |  | ✔ |  |
| `accounts.unfreeze` | ✔ | ✔ |  | ✔ |  |
| `accounts.close` | ✔ | ✔ |  | ✔ |  |
| `transactions.view` | ✔ | ✔ | ✔ | ✔ | ✔ |
| `transactions.deposit` | ✔ | ✔ | ✔ |  |  |
| `transactions.withdraw` | ✔ | ✔ | ✔ |  |  |
| `transactions.transfer` | ✔ | ✔ | ✔ |  |  |
| `employees.view` | ✔ | ✔ |  |  |  |
| `employees.create` | ✔ | ✔ |  |  |  |
| `employees.update` | ✔ | ✔ |  |  |  |
| `employees.manageStatus` | ✔ | ✔ |  |  |  |
| `employees.assignRole` | ✔ |  |  |  |  |
| `roles.view` | ✔ |  |  |  |  |
| `roles.create` | ✔ |  |  |  |  |
| `roles.update` | ✔ |  |  |  |  |
| `roles.delete` | ✔ |  |  |  |  |
| `dashboard.view` | ✔ | ✔ | ✔ | ✔ | ✔ |
| `reports.view` | ✔ | ✔ |  |  | ✔ |
| `auditLogs.view` | ✔ | ✔ |  |  | ✔ |
| `settings.manage` | ✔ |  |  |  |  |
| **Total** | **26** | **20** | **7** | **11** | **6** |
