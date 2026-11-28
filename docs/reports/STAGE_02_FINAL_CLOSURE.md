# Stage 02 — Final closure

| Item | State |
|---|---|
| Date | 2026-11-28 |
| Authority | Owner instruction "Stage 02 & Stage 03 Final Closure and Git Checkpoint" of 2026-11-28 |
| Stage 02, database foundation | **PASS** (local verification), with the limits in [§6](#6-remaining-risks-and-limits) |
| GitHub Actions | NOT_TESTED (nothing pushed) |
| Local commit | `feat: complete and stabilize database foundation`; hash in the [Git checkpoint report](GIT_CHECKPOINT_REPORT.md) |
| Owner actions open | [§5](#5-decisions-and-owner-actions) |

Earlier records are kept as history, with only pointers to this closure and the L6 disposition added: [stage report](STAGE_02_REPORT.md), [security review](STAGE_02_SECURITY_REVIEW.md), [database verification](STAGE_02_DATABASE_VERIFICATION.md). The [test matrix](STAGE_02_TEST_MATRIX.md) is updated to this closure.

## 1. Verification on the committed code

Windows 11, Node.js 24.8.0, npm 11.2.0, MongoDB 8.0.38, run one command at a time after the last code change.

| Command | Status | Result |
|---|---|---|
| `npm run typecheck` | PASS | |
| `npm run lint` | PASS | Zero warnings allowed |
| `npm run format:check` | PASS | Markdown excluded by `.prettierignore` |
| `npm run test` | PASS | 30 client and 337 server tests |
| `npm run test:db` | PASS | 704 tests in 12 files, none skipped, isolated test instance only |
| `npm run build` | PASS | |
| `npm run test:e2e` (`PLAYWRIGHT_CHANNEL=msedge`) | PASS | 5 tests |
| `npm audit --audit-level=info` | PASS | 0 vulnerabilities (npm packages only) |
| `npm ls --all` | PASS | Exit 0 |
| Database processes afterwards | PASS | Development and test `stopped` |

The development database was not started by any check, and no test connects to it.

## 2. Verified scope

Confirmed by the tests above and an independent static review against the specifications. "Static" means read, not executed.

| Subject | Result |
|---|---|
| Nine collections, validators, 40 secondary indexes | PASS (tests; static) |
| Models, validators, specification 08, and database documents agree | PASS (static), after one omission in 08 §4.4 was added |
| Money as int64 agorot with limits | PASS |
| Transaction atomicity, session propagation, unknown commit never reruns the body | PASS; unknown and transient commit errors are simulated |
| Concurrency protection | PASS for primitives and test-only units of work; no banking service exists |
| Idempotency constraint `{performedBy, idempotencyKey}` | PASS; HTTP replay and recovery are Stage 08 |
| Seeds and bootstrap: repeat, concurrent, interrupted | PASS |
| Development and test isolation, loopback only | PASS |
| Least-privilege users | PASS; development maintenance role checked by definition only |
| Protected System Administrator role | PARTIAL: model and seed; deletion and demotion rules are Stage 05 |
| Ledger and audit immutability | PASS for the runtime user and application guards; limits documented |

### Permission counts

System Administrator **26**, Bank Manager **20**, Bank Teller **7**, Customer Service Officer **11**, Auditor **6**. The reviewer compared them key by key with the approved matrix ([03 §5.2](../specifications/03_REQUIREMENTS_AND_SCOPE.md)); the tests use a hand-written copy of it. The owner's instruction of 2026-11-28 states the same counts, which confirms the deviation recorded in the stage report. No permission was changed.

## 3. Fixes of this closure

| Finding | Source | Severity | Disposition |
|---|---|---|---|
| The API server accepted any `HOST` | Security L6 of 2026-11-27 | Low | Development and test accept only `127.0.0.1`, `::1`, `localhost`; production unchanged. **Material change** |
| No safe way to replace local credentials | Owner instruction | — | New `npm run db:rotate -- <environment>` ([procedure](../database/09_LOCAL_DATABASE_SETUP.md#rotating-credentials-and-the-key-file)) |
| Schema verification ignored capped, collated, or non-collection objects | Database review | Low | Reported as unsafe options; tested |
| `.env` tooling settings read by `db:*` but not by the test wrapper | Security review | Low | Both read the four instance settings only |
| System programs started by bare name | Security review | Low | Full `System32` paths |
| `BANKMANAGER_DB_EXTERNAL` accepted outside CI | Security review | Info | Requires `CI=true` |
| Credential file port and database not compared with the instance | Security review | Info | Compared |
| Protected role recovery, index list, `clusterAdmin` rights | Both reviews | Low, Info | Documented |
| Rotation: primary wait, lock takeover, masked errors, key-file recovery, backup write | Security re-reviews | Medium-Low, Low | Fixed |
| Orphaned server after a failed rotation test; shared test database poisoned by a failed test; unbounded wait | QA review | Medium, Low | Fixed |
| Standalone refusal only checked manually; tooling rules untested; stale test records | QA review | Medium, Low | Automated and recorded |

## 4. Independent reviews

| Review | Result |
|---|---|
| Database and architecture | No Critical, High, or Medium; 4 Low |
| Security, three rounds | No Critical or High. Round 1: S1–S7 (Low, Info). Round 2: 7 items up to Medium-Low in the new code. Round 3: no new Medium or higher; residual Low items then fixed |
| Testing and quality | No Critical or High; 3 Medium or Medium/Low and 5 Low |

Reviews were static: no reviewer ran a command. **Not independently reviewed:** the last small fixes after security round 3 (backup written through a partial file, one message, the expected error code in the standalone test), and the closure documents of this date apart from the later documentation review in the [Git checkpoint report](GIT_CHECKPOINT_REPORT.md).

## 5. Decisions and owner actions

| Item | Classification | State |
|---|---|---|
| Role counts 26/20/7/11/6 | Confirmed by the owner's instruction | Closed |
| Audit entity type `settings` in lowercase | Resolved engineering decision: specification 08 and the original stage instruction use it; retained | Closed unless the owner changes it before Stage 04 writes audit entries |
| mongosh feed checksum mismatch | Resolved: the local archive's SHA-256, recomputed on 2026-11-28, equals the documented value; acceptance rests on the PGP signature verified on 2026-11-27, not repeated | Closed; the mismatch itself stays unexplained |
| HTTP host restriction | Resolved, [§3](#3-fixes-of-this-closure) | Closed |
| Node.js 24.8.0 | Owner approved temporary use; **advisories remain open** | DEFERRED; revisit before Stage 04, any remote connection, or publication |
| Rotate local database credentials after the [rule breach](STAGE_02_SECURITY_REVIEW.md#rule-breach-during-verification) | Sensitive operation | OWNER_ACTION_REQUIRED ([security checkpoint](FINAL_SECURITY_CHECKPOINT.md#2-secrets-folder-violation-and-rotation)) |
| Legacy credential exposure | Separate legacy issue | OWNER_ACTION_REQUIRED; publication BLOCKED |

## 6. Remaining risks and limits

- Unknown commit outcome has no recovery path until Stage 08; the server mechanism it needs is to be proposed in the Stage 03 design closure.
- No reference integrity, ledger-to-balance guarantee, or service rule yet.
- The protected role can be deleted by the runtime database user; Stage 05 service duty.
- Local tooling has no lock between `db:start`, `db:stop`, and test runs; run one at a time.
- Rotation is not tested against a real process kill, a server rejecting the new key during the run, or server-log redaction; it has never run on the development instance. It is skipped in CI.
- NOT_TESTED: GitHub Actions, TTL deletion, `explain`, failover, write-concern timeouts, real network-induced unknown commits, signal-driven shutdown, code coverage, Playwright's bundled Chromium.
- Earlier residual risks in [stage report §32](STAGE_02_REPORT.md#32-remaining-risks) stay open unless listed as fixed above.

## 7. Files changed by this closure

On top of the Stage 02 change set of 2026-11-27, which the same commit contains:

- New: `server/scripts/db/lib/rotate.ts`, `environment.ts`; `server/src/tests/tooling.test.ts`; `server/src/tests/database/rotation.db.test.ts`, `standalone.db.test.ts`; this report; [final security checkpoint](FINAL_SECURITY_CHECKPOINT.md).
- Code: `server/scripts/db/cli.ts`, `with-database.ts`, `lib/{secrets,layout,instance,mongo}.ts`; `server/src/config/env.ts`, `env.test.ts`; `server/src/database/schema.ts`; `server/src/tests/database/indexes.db.test.ts`; `server/src/tests/support/server-process.ts`; `package.json` (script `db:rotate`); `.env.example`.
- Documents: `docs/database/{07,08,09,10}`; specifications 08, 11, 13; the Stage 02 report, security review, and test matrix; `CLAUDE.md`, `PROJECT_STATUS.md`, `NEXT_TASKS.md`.

No dependency was added or changed.
