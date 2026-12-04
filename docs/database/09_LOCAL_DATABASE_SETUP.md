# 09 — Local Database Setup

Windows, PowerShell, no administrator rights. No Windows service, `PATH` or registry change, Docker, or WSL is used. Decision: [ADR-011](../decisions/ADR-011-mongodb-environment-selection.md).

## Layout

With the repository at `<parent>\BankManager`:

| Path | Content |
|---|---|
| `<parent>\tools\mongodb-8.0.38\` | Extracted server (about 2.2 GB, mostly debug symbols) |
| `<parent>\tools\mongosh-2.14.3\` | Optional shell for manual inspection (about 200 MB) |
| `<parent>\data\bankmanager\development\`, `\test\` | Data, generated `mongod.conf`, process record |
| `<parent>\data\bankmanager\logs\` | Server logs |
| `<parent>\data\bankmanager\secrets\` | Generated credentials and key files |

Overrides: `BANKMANAGER_DB_HOME` (must be outside the repository), `BANKMANAGER_MONGOD`, `BANKMANAGER_DEV_DB_PORT`, `BANKMANAGER_TEST_DB_PORT`. The `db:*` commands and the test wrapper read them from the shell or the root `.env`.

`BANKMANAGER_DB_EXTERNAL=true` is for CI only and is accepted only when `CI=true`. It declares the server trusted: the tooling neither starts nor stops it and skips the instance ownership check before provisioning.

## One-time installation

Download only from MongoDB's official hosts and verify before extracting.

| File | SHA-256 |
|---|---|
| <https://fastdl.mongodb.org/windows/mongodb-windows-x86_64-8.0.38.zip> | `85147ae32f9bb9a2e5a0a3875b0ffcc4423ab7a49bc4f75cb4bbc9811883d3de` |
| <https://downloads.mongodb.com/compass/mongosh-2.14.3-win32-x64.zip> | `f45e7dd80269c436300e6c8501c13a3f482d8dca47dc2c363c083c939120bcf0` |

```powershell
Get-FileHash <archive> -Algorithm SHA256
New-Item -ItemType Directory -Force ..\tools\mongodb-8.0.38
tar.exe -xf <server archive> -C ..\tools\mongodb-8.0.38 --strip-components=1
```

Use the Windows `tar.exe` (`%SystemRoot%\System32`). `mongod.exe --version` must report 8.0.38. A missing Microsoft Visual C++ runtime would need an administrator installation: stop and ask the owner.

On 2026-11-27 the SHA-256 published in the mongosh download feed did not match the 2.14.3 archive. The archive was accepted because its official PGP signature verified and the CDN and GitHub release files were identical; see the [Stage 02 report](../reports/STAGE_02_REPORT.md). Verify signatures again before trusting a new download.

## Everyday commands

All run from the repository root. The optional last argument is `development` (default) or `test`, passed after `--`.

| Command | Does |
|---|---|
| `npm run db:setup` | `start`, `provision`, `init`, `seed`. First run and any later run |
| `npm run db:start` | Starts the instance; creates its secrets the first time |
| `npm run db:status` | `stopped`, `running`, `unprovisioned`, or `foreign` |
| `npm run db:stop` | Verifies the instance is this project's, then shuts it down cleanly |
| `npm run db:prepare` | Creates the secrets only |
| `npm run db:provision` | Replica set, administrator, roles, users (never replaces a password) |
| `npm run db:init` | Collections, validators, indexes; drops nothing |
| `npm run db:seed` | Reference data ([08](08_SEED_DATA_AND_BOOTSTRAP.md)) |
| `npm run db:seed-admin` | The development administrator ([08](08_SEED_DATA_AND_BOOTSTRAP.md#development-administrator)); development or test only |
| `npm run db:seed-demo` | Ledger-based synthetic financial demo data ([08](08_SEED_DATA_AND_BOOTSTRAP.md#financial-demo-data-stage-08)); development only with `SEED_DEMO_DATA_CONFIRM=add-synthetic-data` (owner approval) |
| `npm run auth:secrets -- <environment>` | Creates the authentication secrets outside the repository; `rotate` replaces them and ends every session |
| `npm run db:verify` | Read-only evidence: server settings, users, collections, indexes, counts |
| `npm run db:rotate -- <environment>` | Replaces the passwords and key file, keeping data ([below](#rotating-credentials-and-the-key-file)). The environment must be named |
| `npm run test:db` | Database tests on the test instance ([10](10_DATABASE_TESTING.md)) |
| `npm run test:e2e` | Browser smoke tests with the test instance |

Examples:

```powershell
Copy-Item .env.example .env      # NODE_ENV=development is required for seeding
npm run db:setup
npm run dev
npm run db:stop
npm run db:status -- test
```

`npm run dev` does not start the database. Stop it when not in use. Run one instance at a time on a machine with 8 GB of memory: the cache is limited to 0.25 GB (oplog 128 MB), but each process uses more than its cache. The `test:db` and `test:e2e` wrappers stop the test instance only if they started it.

The server loads `secrets\<NODE_ENV>.app.env` automatically in development and test. Variables already set win. Production reads only the environment.

Run one database command at a time. The tooling does not lock `db:start`, `db:stop`, or the test wrappers against each other.

## Rotating credentials and the key file

Run this yourself; no secret needs to be opened, copied, or typed.

1. Close the application server (`npm run dev`) and anything else connected to the instance.
2. Make sure no other database command or test is running.
3. From the repository root: `npm run db:rotate -- development`. Repeat with `test` for the test instance.
4. The output names the three users and the key file, never a value. Check with `npm run db:status` after `npm run db:start`, then `npm run db:verify`.
5. If the root `.env` or the shell sets any `MONGODB_*` password, remove it: variables override the generated files.

What it does: for the runtime user, the maintenance user, and the administrator in turn, it writes the new value to `secrets\next.<file>`, changes the database user, proves the new value, and replaces the file. It then stops the instance, replaces the key file, restarts it, and checks for a writable primary, restoring the old key if the server does not start. An instance that is running when the command starts stays running; one that is stopped is stopped again. Data is not touched.

If it is interrupted, run the same command again: it continues from the staged files, and puts the old key file back if the key step was cut off. A killed run leaves `rotate.lock` in the instance folder; the command names it, and you delete it once no rotation is running. Until the rerun, `db:status` may report `foreign`. Do not delete files in `secrets`.

Limits: a single local replica-set member only; refused for external instances and with `NODE_ENV=production`; replaced files are not securely erased; copies you made elsewhere are not revoked except by the password change itself.

## Troubleshooting

| Symptom | Meaning and action |
|---|---|
| `mongod was not found` | Install as above or set `BANKMANAGER_MONGOD` |
| `Port … is used by a process that is not this instance` / status `foreign` | Another program holds the port, or the stored credentials do not belong to the running server. Nothing is stopped; identify the process yourself or choose another port |
| `Incomplete local database state` | Some secrets or the data directory are missing. Nothing is overwritten. Restore the missing files, or, only for a database whose content you no longer need, stop it and remove that environment's folder and its four secret files yourself |
| `not verified as this instance` | `provision` writes only to the server this tooling started. Check `db:status` |
| `First-time initialization failed` | Users exist but the stored administrator password does not match |
| `DATABASE_UNREACHABLE` | `npm run db:status`; then read the log |
| `DATABASE_SCHEMA_NOT_INITIALIZED` | `npm run db:init`. If it fails on an index, compare with the [index catalog](04_INDEX_CATALOG.md) and decide manually |
| `mongod did not start` | Read `logs\<environment>.log`; check free disk space and memory |
| Seed requires `NODE_ENV` | Set it in `.env` or in the shell; for the test database use `$env:NODE_ENV='test'` |

After an unclean shutdown, start the instance again; WiredTiger recovers from its journal.

## Known limits

- The instance does not start with Windows and has no automatic restart or backup.
- The server writes logs without rotation.
- `mongod.exe` in the official ZIP carries no Authenticode signature; integrity relies on the checksum and PGP verification.
- Changing a port after provisioning would leave the replica-set member address stale; this is not supported by the tooling.
