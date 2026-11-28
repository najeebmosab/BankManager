# Final security checkpoint

Date: 2026-11-28. Local repository only. This is not a penetration test. Commit-time scan results are in the [Git checkpoint report](GIT_CHECKPOINT_REPORT.md).

## 1. Status

| Control | Status | Evidence or limit |
|---|---|---|
| No credential, key, local environment file, database file, or log is trackable | PASS | `.gitignore`; database home must be outside the repository; commit-time inventory and pattern scan |
| No dependency or build output is trackable | PASS | `node_modules/`, `dist/`, `test-results/` ignored |
| Development services bind to loopback | PASS | MongoDB `bindIp` 127.0.0.1; API server refuses another `HOST` in development and test; Vite default (not asserted by a test) |
| Tests cannot target development or remote databases | PASS | Test-only variables, loopback only, exact name and port, replica member, marker role (`test-safety.db.test.ts`) |
| Least-privilege database users | PASS | `security.db.test.ts`; development maintenance role by definition only |
| Dependency audit | PASS | `npm audit`: 0 vulnerabilities on 2026-11-28; excludes Node.js and MongoDB binaries |
| Local credentials regenerated after the rule breach | OWNER_ACTION_REQUIRED | [§2](#2-secrets-folder-violation-and-rotation) |
| Node.js 24.8.0 advisories | Open | Temporarily accepted by the owner |
| Legacy credential exposure | OWNER_ACTION_REQUIRED | [§3](#3-legacy-credential-exposure) |
| Publication to GitHub | BLOCKED | Until legacy remediation is confirmed and publication approved |

## 2. Secrets-folder violation and rotation

On 2026-11-27 two temporary verification scripts read credential, key, and development environment files, against a project rule ([record](STAGE_02_SECURITY_REVIEW.md#rule-breach-during-verification)). The record states that only counts and statuses were printed. This cannot be re-verified without opening protected material, which was not done. The closure of 2026-11-28 opened, printed, and copied no secret; the project tooling and tests load credential files by design, and the rotation test creates its own throwaway secrets in a temporary folder that it removes.

**Required owner action** (not executed by any agent). In a terminal of your own, from `C:\Dev\BankManager`, with the application server and tests stopped:

```powershell
npm run db:rotate -- development
npm run db:rotate -- test
npm run db:start
npm run db:verify
npm run db:stop
```

Expected output names three users and the key file for each instance, never a value. Data is kept; the command was proven on a throwaway instance only. Then remove any `MONGODB_*` password you may have set in the root `.env` or the shell. Details and recovery: [procedure](../database/09_LOCAL_DATABASE_SETUP.md#rotating-credentials-and-the-key-file). Optional precaution before the first run: stop both instances and copy `C:\Dev\data\bankmanager` to a protected folder yourself; the copy contains the old secrets, so delete it afterwards.

Also decide whether such checks may ever be authorized again; until then the rule in `CLAUDE.md` stands.

## 3. Legacy credential exposure

A separate issue of the legacy repository ([audit §7](../specifications/02_LEGACY_PROJECT_AUDIT.md#7-security-findings-sanitized), [owner actions](STAGE_01_CLOSURE_REPORT.md#21-owner-actions-required)). The legacy remote database was not accessed, no exposed credential was tested, no legacy history was rewritten, and nothing was pushed. Rotating the local credentials above does **not** address it.

## 4. Residual risks

| Risk | Note |
|---|---|
| Local secrets and database files are not encrypted at rest | The account and administrators of the computer can read them |
| The repository-boundary check compares paths as written | A directory link into the repository would pass |
| `BANKMANAGER_DB_EXTERNAL` skips the ownership check | Accepted only with `CI=true`, which a person could also set |
| Server-log redaction of passwords during user changes | MongoDB's documented behaviour; not verified, logs are not opened |
| Replaced secret files are not securely erased | |
| The development maintenance and administrator users are trusted accounts | |
| No TLS, authentication, or authorization in the application yet | Stage 04 onwards; remote deployment needs separate approval |
| Earlier committed reports contain a local account name | Review before any publication |
| Financial recovery after a closed tab is not guaranteed | Rules amended on 2026-11-28; the server mechanism is PROPOSED in [ADR-014](../decisions/ADR-014-server-side-financial-recovery.md) and needs the owner before Stage 08 ([design closure](STAGE_03_FINAL_CLOSURE.md)) |
