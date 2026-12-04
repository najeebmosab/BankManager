# 07 — Database Security

## Network and authentication

- Listens on `127.0.0.1` only. Application and tooling refuse any other host.
- Authorization enabled; replica-set membership uses a per-instance key file.
- No TLS: traffic stays on the loopback interface. A remote deployment would need TLS and separate approval.

## Users per instance

| User | Role | May |
|---|---|---|
| `bankmanager_admin` | `userAdminAnyDatabase`, `clusterAdmin` (on `admin`) | Manage users and the replica set, stop the server. The built-in `clusterAdmin` role also includes cluster-wide rights such as dropping databases. Used only by the tooling. `userAdminAnyDatabase` can grant itself any privilege: treat it as full control |
| `bankmanager_dev_owner` | `bankmanagerDevelopmentOwner` | Read; insert and update only `permissions`, `roles`, `settings`; create collections and indexes; `collMod`; list. No remove or drop action. It is still a trusted account: with `collMod` and `createIndex` it could weaken a validator or create a deleting TTL index |
| `bankmanager_test_owner` | `bankmanagerTestOwner` (`readWrite` + `dbAdmin` on `bankmanager_test`) | Everything needed to prepare and clean the disposable test database |
| `bankmanager_dev_app`, `bankmanager_test_app` | `bankmanagerApp` | Runtime access below |

Runtime privileges:

| Collection | find | insert | update | remove |
|---|:-:|:-:|:-:|:-:|
| customers, accounts, employees, sessions | ✔ | ✔ | ✔ | |
| transactions, auditLogs | ✔ | ✔ | | |
| financialOperations (Stage 08) | ✔ | ✔ | ✔ | |
| roles | ✔ | ✔ | ✔ | ✔ |
| permissions | ✔ | | | |
| settings | ✔ | | ✔ | |

Plus `listCollections` and `listIndexes` for the startup check. Database privileges are per collection, not per field or document: rules such as email immutability and role protection stay application duties.

## Secrets

Passwords carry 256 random bits. Each instance's files are written once to `<database home>/secrets`, which must be outside the repository, are overwritten only by [rotation](#rotation), and are never printed. The outside-the-repository check compares paths as written; do not point the database home at a link into the repository. On Windows the tooling removes inherited permissions from the secrets, data, and log directories and grants the current account on every start; permissions that someone adds explicitly to those directories are not removed. Anyone using that account, or an administrator of the computer, can read them; database files are not encrypted at rest. The tooling does not change the permissions of the extracted MongoDB binaries: an account that can modify `tools\` could replace `mongod.exe`. Never reuse any credential from the legacy project.

## Rotation

`npm run db:rotate -- development` (or `test`) replaces the three passwords and the key file and keeps the data ([procedure](09_LOCAL_DATABASE_SETUP.md#rotating-credentials-and-the-key-file)). Values are generated and applied inside the tooling and are never printed. Old files are replaced, not securely erased.

## Sensitive data

| Data | Protection |
|---|---|
| Password and credential-token hashes | Only bcrypt and SHA-256 formats accepted; not selected by default; removed from JSON |
| Session token hashes | Only hashes stored; not selected by default |
| National ID | Masked in model JSON except the last four digits; searched only by the exact 9 digits |
| Idempotency key and fingerprint | Not selected by default |
| Audit changes | Application guard rejects secret-like keys and values and requires `[REDACTED]` for keys ending in a personal field name; the database checks only exact top-level personal keys. A guard of this kind is not a complete filter: the Stage 04 writer must allowlist fields |
| Errors and logs | Database errors are reduced to names, codes, and field names, because driver messages can contain values |

All data must be synthetic. No know-your-customer processing exists.

## Query safety

Strict query filters throw on unknown fields; `sanitizeFilter` neutralizes operator objects that arrive as data in queries and bulk-write filters. Aggregation pipelines are not covered. Request validation (Stage 04 onwards) remains the first defence.
