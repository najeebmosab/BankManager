# Stage 04A — security and implementation readiness

Date: 2026-11-29, updated 2026-11-30. Branch `rebuild/v2`, HEAD `ad48e762ad39cc55c7199d0e9878514768d9ec11`. **Not committed, not pushed. No authentication feature. Stage 04 is not started.**

> **Historical.** Stage 04A closed on 2026-11-30; current state: [final closure report](STAGE_04A_FINAL_CLOSURE_REPORT.md). The text below records the state before closure.

## 1. Stage 04 readiness

**NOT READY — OWNER_ACTION_REQUIRED.**

| # | Item | Status |
|---|---|---|
| 1 | Isolated Node.js 24.22.3 installed and authenticated | PASS |
| 2 | Runtime enforcement, correct and outdated scenarios | PASS, with [stated limits](STAGE_04A_RUNTIME_VERIFICATION.md#3-runtime-enforcement) |
| 3 | `npm ls --all` root cause found and fixed | PASS |
| 4 | Approved dependencies installed and verified on Windows | PASS ([record](STAGE_04A_DEPENDENCY_PROPOSAL.md)) |
| 5 | Workspace `npm ci`, static checks, 391 client and 382 server tests, build, audits, signatures | PASS |
| 6 | Browser suite, 472 tests | PASS |
| 7 | Credential rotation | **OWNER_ACTION_REQUIRED** |
| 8 | Database and end-to-end suites | **BLOCKED** by 7 |
| 9 | Decisions OI-02 to Q-10 and S4-1 to S4-8 | APPROVED in principle |
| 10 | Decisions S4-10 to S4-14 | APPROVED by the owner on 2026-11-30 |
| 10a | Decision S4-9 | PROPOSED; OWNER_ACTION_REQUIRED ([research](STAGE_04A_BLOCKLIST_RESEARCH.md)) |
| 10b | S4-6 against 11 §12 | OWNER_ACTION_REQUIRED: [conflict](../progress/STAGE_04_DECISION_REGISTER.md#differences-from-approved-specification-texts) |
| 11 | Password blocklist filter | NOT_TESTED: not acquired; needs approval of S4-9 and, separately, its download |
| 12 | Linux and GitHub Actions | NOT_TESTED |
| 13 | Independent review of these changes (2026-11-30) | PASS: no unresolved Critical or High; the revised S4-14 was approved and the precedence rule replaced on 2026-11-30 ([review](STAGE_04A_INDEPENDENT_REVIEW.md)) |

## 2. Remaining blockers and security risks

**Before Stage 04 starts:**

1. Rotate the local database credentials and confirm; then `test:db` and `test:e2e` on the new runtime.
2. Decide S4-9 and the S4-6 conflict.
3. Review these changes (commit only on instruction).
4. Give the Stage 04 start instruction.

**Open risks:**

| Risk | State |
|---|---|
| Local database credentials not rotated after the recorded secrets-folder violation | Open |
| Legacy credential exposure | OWNER_ACTION_REQUIRED; blocks any push or publication |
| Compromised-password screening: the recommended source is a third-party 3.6 GB filter without its own licence, frozen at November 2025 (S4-9) | Open; PARTIAL |
| Tools outside the runtime enforcement; outdated global Node.js stays installed | Accepted limit |
| `bcrypt` has no provenance attestation; `jose` has one maintainer; three install scripts run | Recorded |
| `ip-address` held at 10.7.6 by the lockfile only | Re-check at Stage 04 start |
| `npm ls` fix relies on an override of an unused adapter | Guarded by lint |
| Rate limits will be in memory, one instance (planned) | Recorded limit |

## 3. Database credential rotation (owner executes)

Revised 2026-11-30. No agent runs these commands against the real instances or opens the protected folder. **Nothing here has been run against the real instances.** The behaviour was read from the tooling source; the blocks were dry-run with stand-ins ([record](#dry-run-of-the-blocks)). Basis: [local setup](../database/09_LOCAL_DATABASE_SETUP.md#rotating-credentials-and-the-key-file), [security checkpoint](FINAL_SECURITY_CHECKPOINT.md#2-secrets-folder-violation-and-rotation).

Rules:

- Use **your own PowerShell 7 window**, not an agent session.
- Paste each block **whole**, from `& {` to the closing `}`. Go on only after its success line. **At the first error, stop** and use Step 5.
- Never paste or share the content of a secrets or log file. The blocks print no password or key.
- The instances covered are the default ones under `<dev-root>\data\bankmanager`: development on port 27117 and test on port 27118.

| Step | Does | Success line |
|---|---|---|
| 1 | Preflight; changes nothing | `Preflight passed.` |
| 2 | Backup | `Backup complete.` |
| 3 | Rotates development, then test | `Rotation finished for development and test.` |
| 4 | Verifies both and stops them | `Verification passed for development and test; both are stopped.` |
| 5 | Recovery, only after a failure | — |
| 6 | Removes the backup | `Backup removed.` |

### Step 1 — Preflight

Close the application server, tests, and other database commands. Then:

```powershell
Set-Location <repo>
. <dev-root>\tools\use-bankmanager-node.ps1
```

The second line must report `node v24.22.3, npm 11.19.1`. Then:

```powershell
& {
  $ErrorActionPreference = 'Stop'
  $PSNativeCommandUseErrorActionPreference = $false
  $problems = @()
  if ($PSVersionTable.PSVersion.Major -lt 7) { $problems += 'Use PowerShell 7 (pwsh).' }
  if ((Get-Location).Path -ne '<repo>') { $problems += 'The current folder is not the repository root.' }
  if ((node -v) -ne 'v24.22.3') { $problems += 'The isolated Node.js is not active.' }
  $pattern = '^(TEST_)?MONGODB_|^BANKMANAGER_|^NODE_ENV$'
  Get-ChildItem Env: | Where-Object Name -match $pattern | ForEach-Object { $problems += "Variable set in this window: $($_.Name)" }
  foreach ($scope in 'User', 'Machine') {
    [Environment]::GetEnvironmentVariables($scope).Keys | Where-Object { $_ -match $pattern } | ForEach-Object { $problems += "$scope variable set: $_" }
  }
  if (Test-Path .\.env) {
    Get-Content .\.env | Where-Object { $_ -match '^\s*(export\s+)?((TEST_)?MONGODB_|BANKMANAGER_|NODE_ENV)\w*\s*=' } |
      ForEach-Object { $problems += "Setting in .env: $(($_ -split '=')[0].Trim())" }
  }
  if (Get-Process mongod -ErrorAction SilentlyContinue) { $problems += 'A mongod process is running.' }
  if (Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object LocalPort -in 27117, 27118) { $problems += 'Port 27117 or 27118 is in use.' }
  foreach ($folder in 'secrets', 'development', 'test') {
    if (-not (Test-Path "<dev-root>\data\bankmanager\$folder")) { $problems += "Missing folder: $folder" }
  }
  foreach ($folder in 'development', 'test') {
    if (Test-Path "<dev-root>\data\bankmanager\$folder\rotate.lock") { $problems += "rotate.lock exists for $folder (Step 5)." }
  }
  if ($problems) { $problems; throw 'Preflight FAILED. Nothing was changed.' }
  'Preflight passed.'
}
```

| Reported | Action, then run Step 1 again |
|---|---|
| Variable set in this window | `Remove-Item Env:\<NAME>` |
| User variable | `[Environment]::SetEnvironmentVariable('<NAME>', $null, 'User')`, then open a new window |
| Machine variable | Needs an administrator; resolve first |
| Setting in `.env` | Edit `.env` yourself and remove that line. These settings can select another instance or override the generated credentials |
| A `BANKMANAGER_*` setting you use on purpose | Stop and ask: these blocks cover the default instances only |
| `mongod` running or port in use | Find out what it is. If it is this project's: `npm run db:stop -- <name>`. Never stop another program's process |

Close other terminals and editor windows that may hold old values.

### Step 2 — Backup

The copy **contains the current secrets**. It stays outside the repository and cloud-synchronized folders.

```powershell
& {
  $ErrorActionPreference = 'Stop'
  $PSNativeCommandUseErrorActionPreference = $false
  $data = '<dev-root>\data\bankmanager'
  $backup = '<dev-root>\backup\bankmanager-pre-rotation'
  if (Get-Process mongod -ErrorAction SilentlyContinue) { throw 'A mongod process is running. Nothing was copied.' }
  if (-not (Test-Path "$data\secrets")) { throw "Nothing to back up under $data" }
  if (Test-Path $backup) { throw "Backup folder already exists, nothing was copied: $backup" }
  New-Item -ItemType Directory $backup | Out-Null
  icacls $backup /inheritance:r /grant:r "$($env:USERDOMAIN)\$($env:USERNAME):(OI)(CI)F" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "icacls failed, nothing was copied: $backup" }
  robocopy $data $backup /E /COPY:DAT /R:1 /W:1 /NFL /NDL
  if ($LASTEXITCODE -ge 8) { throw "robocopy failed with exit $LASTEXITCODE, the backup is incomplete" }
  Set-Content "$backup\backup-complete.marker" (Get-Date -Format o)
  'Backup complete.'
}
```

If it fails and **no rotation has ever run**, remove the partial backup folder and run it again. Once Step 3 has started, never delete or overwrite this folder before Step 4 has passed.

### Step 3 — Rotate development, then test

```powershell
& {
  $ErrorActionPreference = 'Stop'
  $PSNativeCommandUseErrorActionPreference = $false
  if (-not (Test-Path '<dev-root>\backup\bankmanager-pre-rotation\backup-complete.marker')) { throw 'No completed backup. Nothing was rotated.' }
  foreach ($target in @(@('development', 27117), @('test', 27118))) {
    $name, $port = $target
    $label = "$name (127.0.0.1:$port)"
    $before = (@(npm run --silent db:status -- $name) -join ' ').Trim()
    if ($LASTEXITCODE -ne 0 -or $before -ne "${label}: stopped") { throw "$name is not confirmed stopped, it was not rotated: $before" }
    $output = @(npm run --silent db:rotate -- $name)
    $code = $LASTEXITCODE
    $output
    $after = (@(npm run --silent db:status -- $name) -join ' ').Trim()
    $statusCode = $LASTEXITCODE
    if ($code -ne 0) { throw "ROTATION FAILED for $name (exit $code). Status now: $after" }
    if (@($output | Where-Object { $_ -like "${label}: *replaced*" }).Count -ne 4) { throw "$name did not report all four replacements." }
    if ($statusCode -ne 0 -or $after -ne "${label}: stopped" -or (Get-Process mongod -ErrorAction SilentlyContinue)) { throw "$name was rotated but is NOT confirmed stopped: $after" }
  }
  'Rotation finished for development and test.'
}
```

Expected for each instance, after its label: three lines `password of <user> replaced` (the application user, the `_owner` user, and the administrator) and `key file replaced and instance restarted`.

### Step 4 — Verify both and stop them

```powershell
& {
  $ErrorActionPreference = 'Stop'
  $PSNativeCommandUseErrorActionPreference = $false
  foreach ($target in @(@('development', 27117, 'bankmanager_dev'), @('test', 27118, 'bankmanager_test'))) {
    $name, $port, $database = $target
    $label = "$name (127.0.0.1:$port)"
    $problem = $null
    try {
      $started = (@(npm run --silent db:start -- $name) -join ' ').Trim()
      if ($LASTEXITCODE -ne 0 -or $started -ne "${label}: started") { throw "start: $started" }
      $running = (@(npm run --silent db:status -- $name) -join ' ').Trim()
      if ($LASTEXITCODE -ne 0 -or $running -notlike "${label}: running, process *") { throw "status: $running" }
      $json = @(npm run --silent db:verify -- $name) -join [Environment]::NewLine
      if ($LASTEXITCODE -ne 0) { throw 'db:verify failed' }
      $r = $json | ConvertFrom-Json
      $checks = [ordered]@{
        'server version 8.0.38'        = $r.server.version -eq '8.0.38'
        'replica set rs0'              = $r.server.replicaSet -eq 'rs0'
        'writable primary'             = $r.server.writablePrimary -eq $true
        'bound to 127.0.0.1 only'      = $r.server.bindIp -eq '127.0.0.1'
        'expected port'                = $r.server.port -eq $port
        'expected database'            = $r.database -eq $database
        'authorization enabled'        = $r.server.authorization -eq 'enabled'
        'unauthenticated read refused' = "$($r.unauthenticatedRead)" -like 'refused*'
        'nine collections exist'       = @($r.collections | Where-Object { $_.exists -eq $true }).Count -eq 9
        'no schema problems'           = ($null -ne $r.schemaProblems) -and (@($r.schemaProblems).Count -eq 0)
      }
      foreach ($check in $checks.GetEnumerator()) { '{0}  {1}  {2}' -f $name, $(if ($check.Value) { 'PASS' } else { 'FAIL' }), $check.Key }
      $failed = @($checks.GetEnumerator() | Where-Object { -not $_.Value } | ForEach-Object Key)
      if ($failed) { throw "failed checks: $($failed -join ', ')" }
    }
    catch { $problem = $_.Exception.Message }
    finally {
      $stopped = (@(npm run --silent db:stop -- $name) -join ' ').Trim()
      $stopCode = $LASTEXITCODE
      $final = (@(npm run --silent db:status -- $name) -join ' ').Trim()
      $finalCode = $LASTEXITCODE
    }
    if ($stopCode -ne 0 -or $finalCode -ne 0 -or $final -ne "${label}: stopped" -or (Get-Process mongod -ErrorAction SilentlyContinue)) {
      throw "$name is NOT confirmed stopped ($stopped / $final). Verification problem: $problem"
    }
    if ($problem) { throw "VERIFICATION FAILED for $name - $problem" }
  }
  'Verification passed for development and test; both are stopped.'
}
```

Step 3 proves the new application and maintenance passwords by signing in; this step signs in with the new maintenance and administrator credentials. After the success line, continue with Step 6.

### Step 5 — Recovery, only if something failed

| Situation | Action |
|---|---|
| Rotation failed or was interrupted | Run `npm run db:rotate -- <name>` again for **that** instance; it continues from staged files and restores the old key file if the key step was cut off. Then `npm run db:stop -- <name>`, and run Step 3 again (rotating twice is harmless; keep the backup) |
| Message about `rotate.lock` | Confirm that no rotation is running, delete the named lock file, then as above |
| `db:status` shows `foreign` after an interruption | Rerun the rotation for that instance. If another program holds the port, identify it yourself |
| An instance is left running | `npm run db:stop -- <name>`, then `npm run db:status -- <name>` must show `stopped` |
| A start failed or timed out | A `mongod` process may still be starting: wait a minute, check the status, stop it. Read `<dev-root>\data\bankmanager\logs\<name>.log` yourself |
| `db:stop` refuses a `foreign` instance | Identify the process yourself. Do not restore while any `mongod` of this project runs |
| Only the collection or schema checks fail, on **test** | `npm run db:start -- test`, `npm run db:init -- test` (drops nothing), `npm run db:stop -- test`, then Step 4 again |
| The same checks fail on **development**, or any other check fails | Stop and report the check names only |
| A rerun cannot recover | Both instances stopped: run the restore block below. It restores the **old** secrets, so rotation is still required |

```powershell
& {
  $ErrorActionPreference = 'Stop'
  $PSNativeCommandUseErrorActionPreference = $false
  $data = '<dev-root>\data\bankmanager'
  $failed = '<dev-root>\data\bankmanager-failed'
  $backup = '<dev-root>\backup\bankmanager-pre-rotation'
  if (Get-Process mongod -ErrorAction SilentlyContinue) { throw 'A mongod process is running. Stop this project''s instances first.' }
  if (-not (Test-Path "$backup\backup-complete.marker") -or -not (Test-Path "$backup\secrets")) { throw "No completed backup, nothing was changed: $backup" }
  if (Test-Path $failed) { throw "Folder already exists, nothing was changed: $failed" }
  Rename-Item $data bankmanager-failed
  New-Item -ItemType Directory $data | Out-Null
  icacls $data /inheritance:r /grant:r "$($env:USERDOMAIN)\$($env:USERNAME):(OI)(CI)F" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "icacls failed, nothing was restored: $data" }
  robocopy $backup $data /E /COPY:DAT /R:1 /W:1 /NFL /NDL /XF backup-complete.marker
  if ($LASTEXITCODE -ge 8) { throw "robocopy failed with exit $LASTEXITCODE, the restore is incomplete" }
  'Restore complete.'
}
```

If the restore itself fails, delete nothing and ask for help. Do not delete or edit files in the `secrets` folder. If a `mongod` process that is not this project's blocks a block, do not stop it; ask for help first.

### Step 6 — Dispose of the backup

Only after Step 4 passed:

```powershell
& {
  $ErrorActionPreference = 'Stop'
  $backup = '<dev-root>\backup\bankmanager-pre-rotation'
  if (Get-Process mongod -ErrorAction SilentlyContinue) { throw 'A mongod process is running. Nothing was removed.' }
  Remove-Item -Recurse -Force -LiteralPath $backup
  if (Test-Path $backup) { throw "The backup still exists: $backup" }
  'Backup removed.'
}
```

If `<dev-root>\data\bankmanager-failed` exists, delete it too. Do not move either folder to the Recycle Bin or a cloud folder. Deletion is not secure erasure.

Then reply: **"Credentials rotated and verified for development and test."** with no secret output. Only then is rotation recorded as complete, and an agent may run `npm run test:db` and `npm run test:e2e`. Rotation does not address the legacy credential exposure.

### Dry run of the blocks

2026-11-30, PowerShell 7, the six `& {` blocks taken from this document, with dummy folders and stand-ins for `npm`, `Get-Process`, and `Get-NetTCPConnection`, each fed line by line on standard input. **38 of 38 checks PASS**, including every refusal and failure path listed below. No database command ran and no real data or backup path was touched.

| Covered | Result |
|---|---|
| Preflight: clean state; running process; busy port; instance variable; `.env` names without values; lock file | PASS |
| Backup: refusal while running, without a source copy, and on a second run | PASS |
| Rotation: refusal without a completed backup; both succeed; first failure stops the second; instance left running; incomplete output | PASS |
| Verification: success; open unauthenticated read; schema problem; stop failure; stop after each failure | PASS |
| Restore and disposal: success and refusals | PASS |
| Real `npm.ps1` of the isolated runtime passes the argument and exit code (dummy package) | PASS |

The review also found why the blocks changed: `db:rotate` can exit successfully while an instance stays running; `db:verify` exits successfully even when a check is wrong; the earlier loop ignored a failed stop; the backup could copy a running instance; the restore accepted a partial backup.

NOT_TESTED: the blocks against the real instances, Windows PowerShell 5.1, and an interrupted (Ctrl+C) run.

## 4. Changes in this stage

| Area | Change |
|---|---|
| Runtime | `package.json` (`engines`, `devEngines`), `.nvmrc`, CI matrix, `runtime-guard.mjs` and its type file, one import in seven configuration and tool files |
| Dependencies | `server/package.json`, `package-lock.json`, the `ajv` override, one ESLint restriction |
| Tests | `server/src/tests/runtime-guard.test.ts`, `auth-dependencies.test.ts` |
| Documentation | Four Stage 04A documents, plan, status, next tasks, `CLAUDE.md`, `README.md`, one line in [07](../specifications/07_PROJECT_STRUCTURE.md) |

`README.md` and 07 were updated beyond the requested list, to document the runtime and the new root file. No application source under `client/src` or `server/src` changed apart from the two test files.

## 5. Restrictions observed

| Restriction | Observed |
|---|---|
| No authentication implementation | Yes |
| No database change or process | Yes; no MongoDB process was started |
| Protected secrets, data, logs | Not opened, listed, or copied |
| Global Node.js, `PATH`, registry | Unchanged |
| Approved UI/UX | Unchanged |
| Tests or security requirements weakened | No |
| Commit or push | None |
| Other processes | Only the project's development server was stopped, with permission |

Outbound requests: the npm registry, official documentation pages, and three Pwned Passwords range requests used only to estimate size; none carried user data. On 2026-11-30 the owner authorized the blocklist research ([requests made](STAGE_04A_BLOCKLIST_RESEARCH.md#6-requests-made)).
