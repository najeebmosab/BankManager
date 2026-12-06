# Stage 02 Readiness — Database Foundation

Prepared: 2026-11-27, during Stage 01 Closure.

**Stage 02 is not approved and has not started.** This document prepares decisions. Nothing in it is approved unless it says **APPROVED**; every "recommended" entry is a proposal for the owner. No database software was installed, no database was created or contacted, and no model was written. MongoDB and Mongoose behaviour described here is **NOT_TESTED** in this project.

## 1. Readiness summary

| Prerequisite | Status |
|---|---|
| Stage 01 foundation, verified locally | PASS ([closure report](STAGE_01_CLOSURE_REPORT.md)) |
| Stage 01 commit | OWNER_ACTION_REQUIRED |
| Stage 02 approval | OWNER_ACTION_REQUIRED |
| OI-01, 04, 10, 12, 21, 22 and the rest of OI-24 | OWNER_ACTION_REQUIRED (§3) |
| OI-24 body limit and OI-28 | **APPROVED** |
| Specification gaps without an open item | OWNER_ACTION_REQUIRED (§5) |
| MongoDB environment ([ADR-011](../decisions/ADR-011-mongodb-environment-selection.md)) | DEFERRED, awaiting selection (§6) |
| Installation approval | OWNER_ACTION_REQUIRED |
| Node.js update (recommended first) | OWNER_ACTION_REQUIRED ([closure report §5–6](STAGE_01_CLOSURE_REPORT.md#5-nodejs-security-assessment)) |
| Legacy credential remediation | OWNER_ACTION_REQUIRED; blocks publication, not local work |

**Assessment: not ready to implement.** The foundation is ready; the decisions above are missing.

## 2. How to read the decision entries

Quoted wording is copied from the [open items register](../specifications/03_REQUIREMENTS_AND_SCOPE.md#9-open-items-register) as it stood before this closure. "Mandatory" means the register or the [development plan](../specifications/12_DEVELOPMENT_PLAN.md) requires owner confirmation before the stage named.

## 3. Open items due at Stage 02

### 3.1 OI-01 — Bank Manager and role permissions

- **Original wording:** "Bank Manager excludes all `roles.*` keys, including `roles.view`."
- **Status:** PROPOSED.
- **Why needed:** Stage 02 seeds the default role matrix.

| Option | Advantages | Disadvantages |
|---|---|---|
| A. Exclude all `roles.*` (written in 03 §5.2; Manager has 20 keys) | Least privilege; authority configuration stays with the protected role; matches current matrices | A Manager cannot list roles, so the `roleId` filter of API-28 cannot be filled for them |
| B. Grant `roles.view` (21 keys) | Managers understand and filter by roles | Exposes the full authority configuration; requires matrix, total, and test changes |

- **Recommended:** A. The interface hides the role filter without `roles.view`.
- **Database schema:** none; seed data only.
- **Security and business logic:** defines who can read authority configuration. Independent of the approved rule that a default Manager lacks `employees.assignRole` (G1).
- **Future stages:** 05 (roles and employees pages and tests).
- **Mandatory:** yes, before Stage 02.

### 3.2 OI-04 — Protected role

- **Original wording:** "The protected role is entirely read-only through the API and assignable only by its holders."
- **Status:** PROPOSED. The identification of the role by `systemKey` is already APPROVED (G16).
- **Why needed:** shapes the role schema, the seed, and the administration guard.

| Option | Advantages | Disadvantages |
|---|---|---|
| A. Fully read-only; assigned only by holders (proposed) | Cannot be weakened or renamed; simple to test | Changing its name or description needs a seed or code change |
| B. Name and description editable | Cosmetic flexibility | More cases to protect; little value |
| C. Assignable by anyone whose permissions cover it | No special assignment rule | A custom role holding all 26 keys could hand out the protected role |

- **Recommended:** A, **and** state the holder-only rule explicitly for role assignment. Found gap: [11 §8](../specifications/11_SECURITY_ARCHITECTURE.md#8-dynamic-rbac-and-escalation-prevention) "Assign role" and API-33 do not say it; implemented literally, option C would result. "Read-only through the API" should also say that seeds and internal coordination writes (`guardVersion`, `version`) are allowed.
- **Database schema:** `isSystemRole`, `systemKey` (unique partial index), `guardVersion`.
- **Security and business logic:** central to escalation prevention and last-administrator protection.
- **Future stages:** 04, 05.
- **Mandatory:** yes, before Stage 02.

### 3.3 OI-10 — Customer fields

- **Original wording:** "Customer field validation in [08 §4.1](../specifications/08_DATABASE_DESIGN.md#41-customers): all fields required, email not unique, single-line address, no minimum age. National ID editability and list masking (masked in lists) need a decision."
- **Status:** PROPOSED; editability and masking are **undecided**.
- **Why needed:** defines the customer schema, its unique indexes, and what the API may return.

National ID editability:

| Option | Advantages | Disadvantages |
|---|---|---|
| A. Immutable | Strong identity stability | A typing error is permanent, because customers are never deleted |
| B. Editable with `customers.update`; uniqueness enforced; change audited as `[REDACTED]` | Errors are correctable; no new permission; API-12 already lists `DUPLICATE_NATIONAL_ID` | Any holder of `customers.update` can change identity data |
| C. Editable only with a new permission | Tighter control | Changes the approved 26-key catalog |

National ID display:

| Option | Advantages | Disadvantages |
|---|---|---|
| A. Masked in lists, full in the detail view (partly written in 10 §2 and 05) | Less bulk exposure | Anyone with `customers.view` can still open each record |
| B. Full everywhere | Simple | Easy bulk disclosure |
| C. Masked everywhere with a reveal permission | Strongest | New permission and endpoint; changes approved inventories |

- **Recommended:** editability B; display A with only the last four digits visible (the format is not yet specified), and national ID search matching the complete nine digits only, so that partial search cannot reconstruct a masked value. Accept: all fields required; email not unique; address one line of 1–200 characters with line breaks rejected; no minimum age; names 1–50; phone `^\+?[0-9]{7,15}$`; email up to 254; birth date in the past by the Asia/Jerusalem date and at most 120 years ago.
- **Database schema:** required fields, validators, unique `nationalId`, non-unique `email`.
- **Security and business logic:** personal data exposure and identity correction. The phone rule is also used for employees.
- **Future stages:** 06, 10 (audit viewer).
- **Mandatory:** yes, before Stage 02.

### 3.4 OI-12 — Identifiers and retry limits

- **Original wording:** "Identifier alphabet (Crockford Base32), 5 collision retries, 5 transaction attempts."
- **Status:** PROPOSED.
- **Why needed:** identifier utility, validators, and transaction runner are Stage 02 deliverables.
- **Contradiction to resolve:** the register says "5 collision **retries**" and BR-CON-06 "**retried** at most 5 times" (6 attempts), while 08 §3, 08 §7, and ADR-006 say "at most 5 **attempts**".

| Alphabet option | Advantages | Disadvantages |
|---|---|---|
| A. Crockford Base32, 8 characters (about 1.1 × 10¹²) | Readable, no I, L, O, U confusion | Slightly custom |
| B. Digits only | Familiar | Far smaller space at the same length |
| C. Hexadecimal | Trivial to generate | 8 characters give about 4.3 × 10⁹; more collisions |

| Limit option | Advantages | Disadvantages |
|---|---|---|
| A. 5 attempts in total for both | Matches the design documents and the APPROVED ADR-006 text | Register and BR-CON-06 wording must change |
| B. 1 attempt plus 5 retries | Matches the register wording | Contradicts ADR-006 |

- **Recommended:** alphabet A; limit A. Also decide: short jittered backoff of about 5–100 ms; a bounded number of commit retries for `UnknownTransactionCommitResult` (currently unspecified; propose 3); and that an identifier collision inside a transaction counts against the identifier budget.
- **Database schema:** identifier pattern validator and unique indexes.
- **Security and business logic:** identifiers are never authorization; bounds decide when `CONCURRENT_MODIFICATION` or `IDENTIFIER_GENERATION_FAILED` is returned.
- **Future stages:** 05–08; test T-CON-05 is due in Stage 02.
- **Mandatory:** yes, before Stage 02.

### 3.5 OI-21 — Schema additions

- **Original wording:** "Schema additions within the nine collections listed in [08 §6](../specifications/08_DATABASE_DESIGN.md#6-additions-to-the-master-field-lists)."
- **Status:** PROPOSED. The behaviour behind them is APPROVED (G3, G4, G5, G7, G12, G16); the exact names are not.
- **Fields:** customers `activityVersion`; accounts `version`; employees `activatedAt`, `passwordChangedAt`, `credentialToken`, `version`, nullable `passwordHash`; roles `systemKey`, `version`, `guardVersion`; sessions `previousTokenHash`, `rotatedAt`, `rotationCount`, `rememberMe`, `revokedReason`, timestamps; auditLogs `requestId`, nullable `employeeId`.

| Option | Advantages | Disadvantages |
|---|---|---|
| A. Accept as listed | Consistent with 08–11; no rework | Session fields precede the Stage 04 decisions (OI-08) |
| B. Rename some fields | Owner preference | Edits across 08, 09, and ADR-006 |
| C. Defer session and token fields to Stage 04 | Smaller Stage 02 | The nine models would be incomplete and revisited |

- **Recommended:** A, with: Mongoose `__v` disabled in favour of the explicit version fields; `guardVersion` present only on the protected role; a stated rule on whether coordination writes change `updatedAt` (propose: they do not); and an added employees index `{createdAt, _id}`, which is missing although `createdAt` descending is the default list order.
- **Database schema:** all of it. A choice under OI-27 may add one employee field (§4).
- **Security and business logic:** these fields carry concurrency safety, session rotation, and single-use tokens.
- **Future stages:** 04–08.
- **Mandatory:** yes, before Stage 02.

### 3.6 OI-22 — Default role seeding

- **Original wording:** "Default roles are seeded only on first bootstrap, so renamed or deleted roles are never recreated; later seed runs ensure only the permission catalog, the protected role, and settings."
- **Status:** PROPOSED.
- **Why needed:** reference-data seeds are a Stage 02 deliverable.

| Option | Advantages | Disadvantages |
|---|---|---|
| A. Seed five roles only when the roles collection is empty (proposed) | Respects administrator edits and deletions; simple | New default roles never reach an existing database |
| B. Upsert by name on every run | Self-repairing | Recreates deleted roles and contradicts "re-seeding never overwrites edits" |
| C. Record a seed version | Controlled upgrades | New field and more logic than this version needs |

- **Recommended:** A. Also decide: the seeded bank name; permission display names and descriptions and role descriptions (not defined anywhere); that permission metadata is overwritten on each run because the application owns it; failure if a custom role already uses the protected role's name; no seed audit entries before the Stage 04 audit writer.
- **Database schema:** none; seed behaviour.
- **Security and business logic:** prevents silent restoration of removed authority.
- **Future stages:** 04 (development administrator, OI-18), 08 (synthetic data).
- **Mandatory:** yes, before Stage 02.

### 3.7 OI-24 — Contract details

- **Original wording:** "Contract details: 100 KB body limit; `error.details`; `Idempotent-Replayed` header; transaction description required (1–200); search up to 100 characters; recent-transactions limit 1–20 (default 10); role name 2–60 and description up to 250; bank name 2–100; settings update metadata visible only with `settings.manage`; employee report population and sorting; 2-minute wait before an unresolved financial operation can be abandoned."
- **Status:** body limit **APPROVED** (102,400 bytes) and implemented. All other parts PROPOSED.
- **Why needed:** the register sets Stage 02 for the whole item. Only parts marked "schema" affect Stage 02 models.

For each part the options are: accept, change the value, or move its confirmation date to the implementing stage (which changes the register and needs the owner).

| Part | Schema | Recommended | Trade-off and impact | Used in |
|---|:-:|---|---|---|
| Transaction description required, 1–200 | yes | Accept | Better audit trail; one more mandatory input | 02, 08 |
| Role name 2–60, description ≤250 | yes | Accept | Bounds storage and layout; arbitrary limits | 02, 05 |
| Bank name 2–100 | yes | Accept | Same | 02, 10 |
| `error.details` `[{field, message}]` | no | Accept; never include submitted values | Better forms; must not echo sensitive input | 04+ |
| `Idempotent-Replayed: true` | no | Accept; add to CORS exposed headers | Clients can tell a replay apart; one more contract item | 08 |
| Search ≤100 characters | no | Accept | Limits costly queries | 06+ |
| Recent transactions 1–20, default 10 | no | Accept | Bounded dashboard query | 09 |
| Settings metadata only with `settings.manage` | no | Accept | Hides who changed settings from others | 10 |
| Employee report: employees with ≥1 transaction; sort `lastName` or `employeeNumber` | no (index exists) | Accept | Simple; inactive-in-period employees are omitted | 09 |
| 2-minute wait before abandoning an unresolved operation | no | Accept for now; revisit with real timeouts | Shorter raises double-execution risk; longer blocks staff. Security-relevant | 08 |

- **Mandatory:** yes. The three schema parts must be decided before Stage 02; the others must be confirmed or re-dated.

### 3.8 OI-28 — Unknown routes (resolved)

- **Original wording (added in Stage 01):** "An unmatched method or path answers 404 with the code `ROUTE_NOT_FOUND`. Implemented in Stage 01 because the specification defines no code for unknown routes."
- **Final resolution:** **APPROVED** in Stage 01 Closure. 404, standard error envelope with request ID, no internal detail; distinct from entity codes such as `CUSTOMER_NOT_FOUND`; no 405. Verified by T-API-02.
- **Options considered:** a dedicated code (chosen; unambiguous), reusing `NOT_FOUND` (ambiguous with missing records), or 405 for known paths (more code, little value).
- **Database schema:** none. **Future stages:** every new route keeps T-API-02 passing. **Owner action:** none.

## 4. OI-27 — Unresolved security issue (due before Stage 05)

- **Original wording:** "**Open security issue, no rule adopted yet.** An actor with `employees.update` may change the email of an employee within their authority, take over the account through recovery, and keep that control if the employee is later given more authority. Recommended: only holders of the protected role may change another employee's email; this would still allow one System Administrator to take over another (OI-26). The owner must decide before Stage 05."
- **Status:** unresolved. **No option is adopted here.**
- **Dependencies:** OI-03, OI-26; BR-EMP-03, 04, 05; API-31; password recovery (Stage 04); T-SEC-10; AC-SEC-05; FR-RBAC-04. While open, AC-SEC-05 cannot fully pass and the "no unresolved high finding" gate affects Stage 05.

| Option | Advantages | Disadvantages | Schema |
|---|---|---|---|
| A. Only protected-role holders change another employee's email (register recommendation) | Simple; removes the path for other roles | Administrators can still take over each other; less delegation | none |
| B. New address must be confirmed by the employee before it replaces the old one | Employee stays in control | Needs a new flow and endpoint | pending-email and token fields |
| C. Block a later authority increase while the email was last set by someone who lacks that authority, until verified | Targets the retained-control path | Most complex | for example `emailChangedBy` |

Option B or C changes the employees schema. Deciding the direction before Stage 02 avoids revisiting the model.

## 5. Specification gaps without an open item

Found by the independent documentation review. None is decided. Items 1–10 should be settled before Stage 02 implementation.

| # | Gap | Proposal |
|---|---|---|
| 1 | A test database must be "explicitly marked" (06 §8), but the marker is undefined | Require a database name ending in `_test` and a loopback host |
| 2 | `MONGODB_URI` is only a commented provisional name: required modes, database name, `replicaSet`, test URI, log redaction undefined | Validate at startup; never log it |
| 3 | `NODE_ENV` alone does not stop seeding a remote database | Seeds also require a loopback or explicitly allowed host |
| 4 | Mongoose settings undefined: `strictQuery` value, update validators, `autoIndex`, `autoCreate`, version key, timestamps on coordination writes | `strictQuery: "throw"`, `runValidators`, explicit index creation step, `versionKey: false` |
| 5 | BSON numeric type for money, collection validators, who creates them (08 §9) | Decide and test in Stage 02 |
| 6 | Collation, partial-index and TTL options not fully specified; employees lack `{createdAt, _id}` | Specify in 08 |
| 7 | Idempotency key letter case not normalized; the same UUID in another case could execute twice | Store lowercase |
| 8 | `settings._id` is the string `system`, but `auditLogs.entityId` is ObjectId or null | Use null for the settings entity |
| 9 | Driver `withTransaction` has its own time-based retry, which would not honour the attempt limit; read preference and time limits unstated | Own bounded runner; primary reads |
| 10 | Behaviour without transaction support is stated as refusal, without detection or exit behaviour | Fail startup |
| 11 | OI-19 defers database readiness to Stage 02, but Stage 02 scope defines none; a new endpoint needs approval | Keep `/health` as liveness; check the database at startup only |
| 12 | CI has no MongoDB; database tests need a service in CI | Replica-set service container, decided with §6 |
| 13 | Stage 02 tests (constraints, indexes, rollback, money limits, seed repeatability) have no IDs; only T-CON-05 is tagged 02 | Add IDs when the stage is planned |
| 14 | No seed command is defined | Add an npm script in Stage 02 |

## 6. MongoDB environment decision (ADR-011)

### 6.1 Why transactions are required

The approved model ([ADR-006](../decisions/ADR-006-atomic-financial-operations.md), NFR-DATA-02, BR-FIN-04) changes several documents as one unit: a transfer debits one account, credits another, writes both customers' coordination field, inserts the ledger record with its idempotency key, and writes an audit entry. If any step fails, none may remain. Competing operations must also conflict (suspension against a withdrawal, two withdrawals). MongoDB provides multi-document transactions on replica sets and sharded clusters, not on a standalone server, and the application must never fall back to non-atomic updates. A **single-node replica set** supports transactions for development; it provides no redundancy or failover.

### 6.2 Development machine (measured 2026-11-27)

Windows 11 Home; 8,066 MB RAM, of which about 1,383 MB was free at the time; 91 GB free on `C:`; virtualization-based security running; WSL not installed; no `mongod`, `mongosh`, or Docker on the PATH.

### 6.3 Comparison

| Criterion | A. Community Server, local single-node replica set | B. MongoDB Atlas (Free cluster) | C. Docker with a replica set |
|---|---|---|---|
| Installation | ZIP (no service) or MSI; `mongosh` separate | Account, cluster, database user, network allowlist | WSL 2, Docker Desktop, an image; system features and probably a restart |
| Windows compatibility | 8.0 documentation lists 64-bit Windows 11 (editions not named) | Any | Requires WSL 2.1.5+. Docker's page lists Pro, Enterprise, or Education for Windows 11, yet also says Home runs Linux containers: **support on Home needs verification** |
| Download | 8.0.38: ZIP 809 MB or MSI 786 MB; `mongosh` about 45 MB (2.5.0 archive) | none | Installer 625 MB, plus WSL and the image (not measured) |
| Disk after installation | Not measured; plan several GB with data | none locally; 0.5 GB data limit | Not measured; larger than A (virtual disk) |
| Memory | Default cache is 50% of (RAM − 1 GB), about 3.5 GB here; **cap it** (for example 0.5 GB) | none locally | Virtual machine plus database; Docker lists 8 GB RAM, which this machine only just meets |
| Cost | Free (Community licence) | Free tier | Free for personal and educational use; paid for larger businesses |
| Offline development | Yes | No | Yes, after downloads |
| Security | Local only if bound to loopback; authentication is a setup choice | Real credentials and internet exposure to manage; sensitive given the open legacy incident | Local if ports are published to loopback only |
| Setup complexity | Medium (`rs.initiate` once) | Low to medium | High on this machine |
| Transactions | Yes | Yes (replica set of 3 nodes) | Yes |
| Integration tests | Fast and repeatable; separate test database | 100 operations per second, 500 connections, transfer limits, network latency; poor for concurrency tests; CI would need secrets | Good; closest to a CI service container |
| Reproducibility | Medium: documented version and start script | Low: remote shared state, auto-pause after 30 idle days | High |
| Deployment implications | Production needs a separate design | Natural later hosting path | Container knowledge reusable; production still separate |
| Effect on other projects | Small with ZIP, own folders, and a non-default port; no service | None locally | Machine-wide: WSL, virtualization stack, memory use |

Release facts (MongoDB download feed and lifecycle page): current production releases include 9.0.8, 8.3.17, and 8.0.38. The lifecycle page gives end of life 31 October 2029 for 8.0 (table headed Enterprise Advanced; Community dates are not listed separately). Latest `mongoose` 9.13.1 and `mongodb` 7.9.1 accept Node.js ≥20.19; their compatibility with a chosen server version must be confirmed before installation.

### 6.4 Recommendation

**Option A: MongoDB Community Server 8.0 from the ZIP archive, as a single-node replica set.**

- Fits this machine: no virtual machine, adjustable memory.
- Offline, free, no cloud account and no new internet-facing credential.
- No Windows service and no global PATH change; remove it by deleting its folders.
- Real transactions and concurrency tests without free-tier throttling.

Proposed shape, to be confirmed with exact commands before any installation: binaries in `<dev-root>\tools\mongodb-8.0.x`, data in `<dev-root>\data\bankmanager`, started on demand, bound to `127.0.0.1`, a non-default port, replica set name `rs0`, cache capped. Decide whether to enable authentication (a replica set then also needs a key file); recommended for habit and safety, optional for loopback synthetic data.

Choose C if reproducibility matters more than memory and Home support is confirmed. Choose B only if local installation is not acceptable. A fourth possibility recorded in ADR-011, an in-memory replica set for tests, adds a package that downloads database binaries and does not cover development use.

### 6.5 Development versus production

The choice above is for development and tests only. A production deployment (a later, unapproved phase) needs a multi-node replica set or managed cluster, authentication and least-privilege users, TLS, a network allowlist, backups, and monitoring.

## 7. Further dependencies and risks

| Item | Note |
|---|---|
| New packages | `mongoose` and possibly test helpers; exact versions need approval |
| Node.js 24.8.0 | Has TLS client advisories that matter if a remote database (option B) is used |
| Free memory | Low on this machine; close other heavy tools or cap the cache |
| Concurrency design | Unproven until tested on a real replica set |
| Other projects | Do not reuse any existing database, port, or credential |

## 8. Owner approvals required

1. Approve the Stage 01 commit.
2. Decide OI-01, 04, 10 (including editability and masking), 12, 21, 22, and the remaining parts of 24.
3. Decide the §5 gaps, at least items 1–10; preferably give a direction for OI-27.
4. Select the MongoDB environment, then approve the exact installation proposal.
5. Decide the Node.js update.
6. Approve Stage 02 and its dependencies.

## Sources

- [MongoDB 8.0: install on Windows](https://www.mongodb.com/docs/v8.0/tutorial/install-mongodb-on-windows/)
- [MongoDB transactions](https://www.mongodb.com/docs/manual/core/transactions/)
- [MongoDB support lifecycles](https://www.mongodb.com/legal/support-policy/lifecycles)
- [MongoDB production notes (cache size)](https://www.mongodb.com/docs/manual/administration/production-notes/)
- [Atlas Free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/)
- [Docker Desktop on Windows](https://docs.docker.com/desktop/setup/install/windows-install/)
- [MongoDB download feed](https://downloads.mongodb.org/current.json); download sizes from HTTP headers, without downloading
