# Stage 04A — authentication dependencies

Date: 2026-11-29. Status: **APPROVED by the owner and installed.** Not yet used by application code; only tests import them. Not committed.

Policy ([Stage 03B](STAGE_03B_DEPENDENCY_REPORT.md)): official npm registry; exact versions; newest stable release at least 14 days old at selection (cut-off **2026-11-15**); no `--force` or `--legacy-peer-deps`; no global installation.

## 1. Installed versions

| Package | Version | Where | Licence | Published | Purpose and reason |
|---|---|---|---|---|---|
| `bcrypt` | **6.0.0** | server | MIT | 2025-05-11 | Password hashing, fixed by [ADR-010](../decisions/ADR-010-password-and-activation-policy.md) |
| `@types/bcrypt` | **6.0.0** | server, development | MIT | 2025-07-19 | `bcrypt` ships no types |
| `jose` | **6.2.17** | server | MIT | 2026-11-09 | JWT signing and verification |
| `express-rate-limit` | **8.7.4** | server | MIT | 2026-11-09 | Rate limiting |
| `cookie` | **2.0.2** | server | MIT | 2026-11-05 | **Required:** no declared dependency parses cookies; Express's own copy is transitive and must not be relied on |

Newer releases excluded by age: `jose` 6.2.18 and `express-rate-limit` 8.7.5 (both 2026-11-18); neither was described as a security fix. Re-check on the Stage 04 start day.

Command used, with the [project runtime](STAGE_04A_RUNTIME_VERIFICATION.md#2-activation-and-verification):

```powershell
npm install --save-exact --before=2026-11-16T00:00:00Z --workspace server bcrypt@6.0.0 jose@6.2.17 express-rate-limit@8.7.4 cookie@2.0.2
npm install --save-exact --save-dev --before=2026-11-16T00:00:00Z --workspace server '@types/bcrypt@6.0.0'
```

## 2. Lockfile change

Compared with the committed lockfile. **No existing package changed version.**

| Change | Entries |
|---|---|
| Added | The five above, plus `ip-address` 10.7.6, `node-addon-api` 8.9.2, `node-gyp-build` 4.8.4 (all MIT) |
| Removed | `client/node_modules/ajv` 8.20.0, `client/node_modules/json-schema-traverse` 1.0.0, `node_modules/fast-uri` 3.1.9 ([§5](#5-npm-ls-root-cause-and-resolution)) |
| Metadata | Root `engines`; server manifest; `peer` flags removed from 32 optional platform entries by npm 11.19.1; `dev` flags of `ajv` 6 and its dependencies became `devOptional` (and the reverse for `require-from-string`) |

SHA-256 of the resulting `package-lock.json`: `242287cdb88ffde9b44123678c1bed78a70dc5a3fefed98cdee25c3829f5b246`.

**`ip-address`:** advisories of 2026 are fixed by 10.7.4, so **10.7.3 and earlier must not be locked**. The range `^10.2.0` would now resolve to 10.7.7 (published 2026-11-28, too new); the date filter selected 10.7.6, published 2026-11-03. Only the lockfile holds it.

## 3. Verification before and after installation

| Check | Status | Result |
|---|---|---|
| Registry integrity of the six pinned packages against the lockfile of an isolated trial project | PASS | Equal; none deprecated |
| `npm audit` and `--omit=dev` | PASS | 0 vulnerabilities |
| `npm audit signatures` (workspace) | PASS | 502 verified signatures, 215 attestations |
| `bcrypt` native load on Windows x64 | PASS | Prebuilt binary, nothing compiled (no `build` folder); SHA-256 `1d950663d7ccedb7e7ec7703f0253fce786eed5e9f5ab669c164852954d6571c`, equal in both installations |
| TypeScript type check | PASS | |
| Behaviour tests ([`auth-dependencies.test.ts`](../../server/src/tests/auth-dependencies.test.ts)) | PASS | Hash, verify, salting, Unicode, invalid input; JWT refusals; cookie parsing; HTTP 429 |
| Linux binary (CI) | NOT_TESTED | Nothing pushed |
| Independent review | NOT_TESTED | |

Integrity of the direct packages:

```text
bcrypt@6.0.0              sha512-cU8v/EGSrnH+HnxV2z0J7/blxH8gq7Xh2JFT6Aroax7UohdmiJJlxApMxtKfuI7z68NvvVcmR78k2LbT6efhRg==
@types/bcrypt@6.0.0       sha512-/oJGukuH3D2+D+3H4JWLaAsJ/ji86dhRidzZ/Od7H/i8g+aCmvkeCc6Ni/f9uxGLSQVCRZkX2/lqEFG2BvWtlQ==
jose@6.2.17               sha512-wOuK9V1yujQFH5S0ZWmLcDZN7+IKh9bUCC2ZPCf2HDlol3WWHy+PPyNjEI75FXRLMp3vDKQcupP59xhVU95hcg==
express-rate-limit@8.7.4  sha512-LKBXzX700wz3zAGNNmVnjRI5mEbYkLv7UbMI4+9Xa+JPcg2UZh6AgY/2CZh9RrJjFM5ttC/N1lD+KzyFoZITCw==
cookie@2.0.2              sha512-SL0cVuEdETEp7pN0FuZb01toc3vnODEfVUCooxG1SJN0yIirh7JMb9X9bvfCFf0vzzbT68RdbKDHYTiWy7a7iw==
```

### Behaviour Stage 04 must guard against (observed)

| `bcrypt` behaviour | Required guard |
|---|---|
| Bytes beyond 72 are ignored: two such passwords match | Enforce the limit before hashing and comparing |
| Cost 3 is silently raised to 4; the library default is 10 | Always pass a validated cost ([S4-13](../progress/STAGE_04_DECISION_REGISTER.md#s4-13--bcrypt-cost)) |
| An empty password hashes | Policy check first |
| Non-text input and a missing hash throw; a malformed hash compares false | Validate types; never treat a thrown error as success |

`express-rate-limit` custom address keys use `ipKeyGenerator`. `cookie` 2.x exports `parseCookie`; Express sets cookies with its own copy (0.7.2).

## 4. Security and maintenance risks

| Package | Past advisories (fixed before the installed version) | Provenance attestation | npm maintainers (2026-11-29) |
|---|---|:-:|--:|
| `bcrypt` | `< 5.0.0` (2020) | **No** | 5 |
| `jose` | Old major lines (2021–2024) | Yes | **1** |
| `express-rate-limit` | `8.0.0`–`8.2.1` (high, 2026-03) | Yes | 2 |
| `cookie` | `< 0.7.0` (2024) | Yes | 3 |

npm 11.19.1 lists three install scripts not covered by `allowScripts`: `bcrypt` (`node-gyp-build`), `esbuild`, `@scarf/scarf` (analytics, disabled in `package.json`). It is a notice; the scripts run. Approving or blocking them is a possible later hardening. If a prebuild ever fails to load, compiling needs system build tools: stop and ask.

Alternatives considered before approval: `bcryptjs` (no native binary, slower), `jsonwebtoken` (ten dependencies, CommonJS), an in-project limiter, `cookie` 0.7.2 or 1.1.1.

## 5. `npm ls` root cause and resolution

**Symptom:** after a clean `npm ci` under npm 11.19.1, `npm ls --all` failed: `invalid: ajv@6.15.0`, required `^8.12.0` by the **optional** peer of `@hookform/resolvers`.

**Cause**, reproduced in a minimal project (one workspace using the resolvers, `eslint` at the root):

| Step | Result |
|---|---|
| `npm install` without a lockfile, 11.19.1 | Installs `ajv` 8.20.0 beside the workspace; `npm ls` passes |
| `npm ci` from that same lockfile, 11.19.1 | Skips that `ajv` 8; `npm ls` **fails** |
| Lockfile written by npm 11.2.0, then `npm ci` with 11.19.1 | Fails the same way |
| Same dependencies without workspaces, then `npm ci` | Passes: the linter's `ajv` 6 is nested, so the peer is simply absent |

| Candidate | Finding |
|---|---|
| npm behaviour | **Primary cause.** npm treats a package reachable only through an optional peer as extraneous and prunes it from an existing lockfile, leaving the edge to resolve elsewhere. Open upstream: [npm/cli#10086](https://github.com/npm/cli/issues/10086) (reported for 11.20.0 and 12.1.0) and [#9249](https://github.com/npm/cli/issues/9249); documentation says [optional peers are not installed automatically](https://docs.npmjs.com/cli/v11/configuring-npm/package-json#peerdependenciesmeta) |
| Optional peer resolution | **Contributing.** With `ajv` 8 gone, the root `ajv` 6 (required by `eslint`) is found and does not match |
| Workspace layout | **Contributing.** It places `ajv` 6 where the workspace can see it |
| Lockfile consistency | Not the cause: a fresh lockfile reproduces it |
| Dependency compatibility | No runtime effect: only `@hookform/resolvers/zod` is imported; only the unused `ajv` adapter needs `ajv` 8 |

**Resolution** (supported npm [`overrides`](https://docs.npmjs.com/cli/v11/configuring-npm/package-json#overrides); installs nothing):

```json
"overrides": { "@hookform/resolvers": { "ajv": "^6.14.0 || ^8.12.0" } }
```

| Check | Result |
|---|---|
| Minimal reproduction: install, `ci`, `ls` | PASS |
| Workspace: `npm ci`, then `npm ls --all` | **PASS** (exit 0; `ajv-errors` and `ajv-formats` shown as unmet *optional*) |
| Override pinned to 8.20.0 instead | Rejected: still fails |
| Declaring `ajv` 8 as a client development dependency | Works, but adds an unused package only to satisfy `npm ls`; rejected |

**Trade-off:** the override declares a range the unused `ajv` adapter does not support. An ESLint rule therefore refuses importing `@hookform/resolvers/ajv` in the client (verified with a temporary probe). To use that adapter later: remove the override and the rule and add `ajv` 8 deliberately. Remove the override when the upstream issue is fixed or `eslint` no longer needs `ajv` 6. No exception for `npm ls` is needed.

**Security impact:** none known; no advisory, and the production code is unchanged. A server-only production install may include `ajv` 6 and its dependencies because they are now `devOptional` (not tested).

## 6. Common-password blocklist

The SecLists subset proposed earlier is **withdrawn**: its breach data has no verified licence. The source decision is [S4-9](../progress/STAGE_04_DECISION_REGISTER.md#s4-9--blocklist-source-and-format), **DEFERRED** on 2026-11-30: no list is in use. Nothing was downloaded into the project.
