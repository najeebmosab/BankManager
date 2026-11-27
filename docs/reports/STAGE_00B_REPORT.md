# Stage 00B Report — Repository Preparation and Engineering Documentation

Date: 2026-11-27

## 1. Executive summary

The legacy project was preserved with two local annotated tags, a new independent repository was initialized on `rebuild/v2` without importing any legacy object, and the engineering documentation set was written, independently reviewed, corrected, and checked. No application code was created, nothing was installed, no database was contacted, and nothing was pushed.

Two matters stay open: legacy credential remediation (**OWNER_ACTION_REQUIRED**) and one unresolved security design issue (**OI-27**).

## 2. Stage status

| Item | Status |
|---|---|
| Stage 00B documentation and repository preparation | **PASS**, subject to the post-commit checks in §20 |
| Application build, type check, lint, unit, integration, E2E tests | NOT_APPLICABLE (no application) |
| Legacy credential remediation | OWNER_ACTION_REQUIRED |
| Publication | BLOCKED |
| MongoDB environment | DEFERRED |

## 3. Original repository verification

Revalidated before any change and again before the commit.

| Check | Result |
|---|---|
| Root | Original legacy clone `BankManeger` (local user directory) |
| Remote | `origin` = `https://github.com/najeebmosab/BankManeger.git` |
| Branch | `master`, matching `origin/master` |
| Status, staged, unstaged, untracked, ignored, stash | All empty |
| Tags before this stage | None |
| Worktrees | One (the clone itself) |
| `git ls-remote` | `HEAD` and `master` `20d5077…`; `UpdateAndSmallingCode` `212c47f…`; no other refs |
| Tracked files | 4587, of which 4554 under `node_modules` |

No unexpected change was found.

## 4. Legacy preservation results — PASS

- Branch commits unchanged; tree IDs `81ebf2d2761f6753e1a86907a91ca4647983980f` (master) and `7a3f0e4b44bff98bb40e5eec120a776d07daf634` (refactor) identical before and after.
- Working tree equals `HEAD`; status clean.
- The only changes to the original repository are the two tag objects and their references.
- No archive, bundle, or copy was created.

## 5. Local tags

| Tag (annotated) | Tag object | Commit |
|---|---|---|
| `legacy/v1-master` | `6a12b02cb8e1b2b23585223aeab8c406bdd94967` | `20d5077ec67935e20f069e5c2c68eccd9da47411` |
| `legacy/v1-refactor` | `d2e7fbc18ab0c4afc2bcbfb07978a92edf79b618` | `212c47fc2362b38e8125d3f1acec5b93ea123eb1` |

Neither tag was pushed.

## 6. New workspace verification — PASS

- `C:\Dev` and `C:\Dev\BankManager` did not exist beforehand; both were created.
- `git init --initial-branch=rebuild/v2`; `origin` added without fetch.
- Before the commit: `HEAD` → `refs/heads/rebuild/v2` (unborn), 0 refs, 0 objects.
- No object alternates; only Git's inactive `.sample` hooks.
- Global Git configuration was not modified; an existing global identity was used.

## 7. Independent history strategy

A fresh repository was used instead of an orphan branch inside a clone, so no historical secret objects were duplicated ([ADR-004](../decisions/ADR-004-independent-rebuild-history.md)). The original clone holds the legacy history and tags; the new repository holds only the rebuild history. They share only the remote URL. An unrestricted fetch in the new repository would import legacy objects and must not be run. Root-commit verification: §20.

## 8. Created files

36 files are committed:

| Group | Files |
|---|---|
| Root | `CLAUDE.md`, `README.md`, `.gitignore`, `.gitattributes`, `.env.example` |
| Specifications (13) | `docs/specifications/01_…` to `13_…` |
| Decisions (14) | ADR-001 to ADR-013 and an index |
| Reports (2) | `STAGE_00A_DISCOVERY.md`, `STAGE_00B_REPORT.md` |
| Progress (2) | `PROJECT_STATUS.md`, `NEXT_TASKS.md` |

Not committed: `.local/SECURITY_REMEDIATION.md`, the local remediation note, ignored by Git.

Modified legacy files: none. Removed files: none.

## 9. Documentation coverage

| Requirement | Location |
|---|---|
| Purpose, users, success criteria | 01 |
| Legacy audit | 02 |
| 58 requirements, roles, G1–G16, open items | 03 |
| Design tokens with computed contrast | 04 |
| Shell, pages, flows | 05 |
| Architecture and diagrams | 06 |
| Structure and boundaries | 07 |
| Nine collections, relationships, concurrency, seeds | 08 |
| 84 business rules | 09 |
| 50 endpoints and permission matrix | 10 |
| Threats, trust boundaries, controls | 11 |
| Stages 00–11 | 12 |
| 85 tests, 50 acceptance criteria | 13 |

Architectural decisions are recorded as ADRs. No business rule is implemented.

## 10. G1–G16 resolution matrix

"Specified" means written into the documents; implementation is NOT_TESTED.

| ID | Status | Where | Related proposals |
|---|---|---|---|
| G1 | Specified | 03 §5.2, BR-EMP-02, API-30 | — |
| G2 | Specified; residual issue open | BR-RBAC-03/04, BR-EMP-03..05 | OI-03, OI-26, **OI-27** |
| G3 | Specified | BR-AUTH-07, 08 §4.4 | OI-02 |
| G4 | Specified | 08 §4.4, BR-AUTH-08 | OI-21 |
| G5 | Specified | 08 §7, BR-CON-01..08 | OI-12, OI-21 |
| G6 | Specified | 08 §3, BR-ID-01 | OI-12 |
| G7 | Specified | 11 §4, BR-AUTH-04/05 | OI-08 |
| G8 | Specified | 11 §6, BR-AUTH-06 | OI-13, OI-23 |
| G9 | Specified | API-05, API-50 | OI-14, OI-19 |
| G10 | Specified | BR-SET-01, API-49 | OI-24 |
| G11 | Specified | BR-EMP-08, 05 §1 | — |
| G12 | Specified | BR-AUD-05, API-47 | OI-16 |
| G13 | Specified | BR-RBAC-07, API-34 | — |
| G14 | Specified | BR-RPT-05 | OI-05 |
| G15 | Specified | BR-LIM-01..03 | — |
| G16 | Specified | BR-RBAC-05/06 | OI-04 |

## 11. Additional business rules

| Rule group | Where | Status |
|---|---|---|
| Customer lifecycle | BR-CUS-04 | Specified |
| Account lifecycle | BR-ACC-03..05 | Specified |
| Idempotency and safe retry | BR-IDM-01..07 | Specified |
| Nested resource permissions | BR-RBAC-08 | Specified |
| Audit, nullable actor, redaction, Stage 04 writer | BR-AUD-01..06 | Specified |
| Development email | BR-AUTH-10 | Specified |
| Synthetic data, nine-digit IDs | BR-CUS-02; see 08 §8 | Specified |

## 12. API inventory — PASS

The script compared 10 with the master inventory: 48 master endpoints + `PATCH /api/v1/auth/me` = 49 versioned, + `GET /health` = **50**. No duplicates; matrix and definitions match. Documentation routes are outside the count (OI-14, PROPOSED).

## 13. Permission catalog — PASS

**26** keys equal to the master catalog; five default roles with totals Administrator 26, Manager 20, Teller 7, Customer Service 11, Auditor 6; the endpoint matrix agrees with the role matrix. Excluding `roles.view` from Manager is PROPOSED (OI-01).

## 14. Database specification — PASS (document check only)

Exactly **nine** collections. Required additional fields are listed in 08 §6 (OI-21). MongoDB behavior (BSON types, validators, conflict and index behavior) is **NOT_TESTED**.

## 15. Cross-specification review

Method: automated checks (§19) and three independent read-only reviews, followed by corrections and one verification pass by the security reviewer.

| Review | Findings | Outcome |
|---|---|---|
| Security | 3 High, 7 Medium, 4 Low | Corrected, except the email-change takeover (OI-27, left to the owner) |
| Architecture, database, business logic | 2 High, 5 Medium, 4 Low | Corrected |
| Documentation and acceptance criteria | 4 High, 10 Medium, 5 Low | Corrected in substance; see limitation below |
| Security verification pass | Confirmed most fixes; reported 6 new gaps (4 Medium, including 2 double-execution paths; 2 Low) and minor items | Corrected afterwards |

No reviewer reported a Critical finding. Findings overlap between reviewers.

Principal corrections: sign-in, token issuance, and password change now conflict with revocation; unresolved financial operations keep their idempotency key across errors, reloads, and identity changes; balance snapshots require `accounts.view`; rate limits no longer assume one address per employee; development mail and seed guards fail closed; default roles are not recreated; seeds and stage acceptance moved to feasible stages; indexes, OpenAPI scope, and traceability completed.

**Limitations:** the last correction round was checked by the main agent and the automated script only, not re-reviewed independently. The database and documentation reviewers did not re-verify their findings. Lifecycle and critical-rule formatting was completed for the highest-risk rules; simpler rules remain single-row statements. Some register entries group several small proposals.

### Specification issues found

| Issue | State |
|---|---|
| OI-27: email change can lead to retained account takeover after later privilege gain | **Unresolved**, owner decision before Stage 05 |
| Common **and compromised** password blocking: only a local list is specified | OI-13, PROPOSED narrowing |
| "Support network interruptions" versus never crediting a replayed token: a lost refresh response forces sign-in | Accepted trade-off, OI-08 |
| 50-endpoint total versus documentation routes | OI-14 |
| Default Manager holds `employees.create` but cannot create (G1) | Intentional |
| Master Settings page listed profile and General Preferences | Superseded by G10, G11 |

## 16. Agents

| Agent | Roles covered | Access |
|---|---|---|
| Main | Decisions, all writing, verification, integration | Read and write |
| Reviewer 1 | Security (and verification pass) | Read-only by instruction |
| Reviewer 2 | Architecture; database and business logic | Read-only by instruction |
| Reviewer 3 | Documentation and specification; QA and acceptance | Read-only by instruction |

Five requested roles were combined into three agents to avoid redundant launches. Reviewer claims about MongoDB behavior were not executed.

## 17. Security review results

| Check | Result |
|---|---|
| Comparison of the committed files against legacy secret and test values (values never printed) | PASS: 0 matches |
| Pattern scan: credentialed connection strings, keys, tokens, email addresses, user-profile paths, assigned secrets | PASS: no hits in 36 files |
| `.env.example` contains placeholders only | PASS |
| Ignore rules | PASS |
| Legacy credential remediation | **OWNER_ACTION_REQUIRED**, not resolved |

The committed audit documents describe the exposure by path and category; this is a reason publication stays blocked. The repository URL contains the owner's account name, and commit metadata carries the configured Git identity.

## 18. Commands executed

- Original repository: `git rev-parse`, `remote`, `branch`, `status`, `diff`, `stash list`, `tag`, `worktree list`, `for-each-ref`, `log`, `ls-remote` (read-only network), `ls-files`, `config --get`; `git tag -a` twice.
- Workspace: `mkdir`, `git init --initial-branch=rebuild/v2`, `git remote add`, `count-objects`, `for-each-ref`, `check-ignore`, `check-attr`, `ls-files`; then `add` and `commit`.
- Local Node.js scripts kept outside the repository: extract the approved specifications from the session record, compute contrast ratios, apply review corrections, run documentation checks.
- One shell command that would have created the ADR files failed with a quoting error and created nothing; the files were then written individually. Two correction-script attempts failed their exact-match guard and wrote nothing before succeeding.

No package installation, server start, database connection, email, push, or merge.

## 19. Acceptance check results

Run with a local script using Node.js built-ins.

| Check | Result |
|---|---|
| Required files; 13 ADRs with all sections; ADR-011 deferred | PASS |
| Markdown structure (headings, fences, table columns) | PASS |
| Internal links and anchors | PASS |
| Unique IDs: 58 requirements, 84 rules, 85 tests, 27 open items, 50 criteria | PASS |
| No references to undefined IDs | PASS |
| API count, duplicates, master comparison, matrix coverage | PASS |
| Permission catalog, role totals, matrix consistency | PASS |
| Nine collections, ILS, timezone, limits, exclusions | PASS |
| Requirements, rules, APIs, and tests traced | PASS |
| No application item marked PASS | PASS |
| Sensitive content | PASS |
| Git ignore behavior; `.env.example` trackable | PASS |
| Rendered Mermaid diagrams | NOT_TESTED |
| External links | NOT_TESTED |

The script checks structure and identifiers; it cannot prove semantic consistency.

## 20. Local commit

One commit with message `docs: establish BankManager v2 engineering specifications`. Its hash, parent count, resulting status, and remote comparison are verified after creation and reported in the session response; this file does not contain its own commit hash.

## 21. Final Git status

Expected after commit: clean on `rebuild/v2`, no upstream. Confirmed in the session response.

## 22. Remaining risks

1. Exposed legacy credentials remain a live risk until remediated.
2. OI-27 account takeover path.
3. Concurrency, session, and database designs are unproven until tested.
4. An accidental fetch in the new repository would import legacy objects.
5. The original clone, inside a cloud-synced folder, is the only holder of the preservation tags.
6. Large specification set: drift is possible if code changes without document updates.
7. No MongoDB environment yet.

## 23. Owner actions required

1. Rotate or revoke the legacy database credential; review access logs and network allowlist; replace the signing secret and reused passwords; consider making the repository private (steps in the local note).
2. Keep the original clone.
3. Decide OI-27.
4. Confirm open items by their stage.

## 24. Deferred decisions

MongoDB environment (Stage 02); package versions and Node.js policy (Stage 01); bcrypt benchmark (Stage 04); publication, default branch, history remediation, and deployment (later, with approval).

## 25. Stage 01 readiness

**Ready, pending approval.** Before it starts: approve Stage 01, decide OI-14 and OI-19, and choose the Node.js version policy. The MongoDB environment and credential remediation do not block local Stage 01 work.

## 26. Recommended next action

Complete credential remediation, review this report, then open a new session in `C:\Dev\BankManager` and explicitly approve Stage 01. Do not start it before approval.
