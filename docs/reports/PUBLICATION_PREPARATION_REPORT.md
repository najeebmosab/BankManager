# BankManager — GitHub publication preparation report

Date: 2026-12-06. Branch `rebuild/v2`. Objective set by the owner: show engineering skills to recruiters and interviewers through a public source repository and, later, a safe online demo. **No commercial product, no production banking platform.** Simulated money and synthetic data only.

**Status:** development complete. Local publication preparation: **complete**. Publication itself: **blocked on owner actions** (§10). Online demo: **strategy ready for owner approval** (§11). Nothing was pushed, no remote was created or changed, no history was rewritten, no external account was accessed, nothing was purchased.

## 1. Recommended GitHub repository strategy

Facts verified (read-only; the legacy project was not fetched or modified):

| Fact | Evidence |
|---|---|
| `origin` is `https://github.com/najeebmosab/BankManeger.git` (note the spelling) | `git remote -v` |
| It is the **legacy** repository, public, with branches `master` (20d5077) and `UpdateAndSmallingCode` | `git ls-remote` (list of references only) |
| `Server/.env` (remote database connection string with credentials, weak signing secret) is tracked in the legacy history since 2023-03-26 | [legacy audit §7](../specifications/02_LEGACY_PROJECT_AUDIT.md#7-security-findings-sanitized) |
| `rebuild/v2` has an independent history: root commit `8c26b86`, 31 commits, no shared ancestor with the legacy commits (the legacy commit object does not exist locally) | `git rev-list --max-parents=0` |
| `rebuild/v2` has no upstream configured | `git config` |

| Criterion | A. Push to the existing `BankManeger` repository | B. New clean `BankManager` repository |
|---|---|---|
| Security | The credentials stay one click away in the same public repository (legacy branches, history, forks, caches). Visitors and recruiters browsing history can find them. | Rebuild is published with no link to the exposed objects. Does **not** invalidate them (§3). |
| Legacy history | Mixed with the rebuild unless the owner force-rewrites, which is destructive and also does not un-leak anything | Separate; the legacy repository can be made private or archived independently |
| Preservation of the old project | Kept, but exposed | Kept untouched; becomes private after rotation |
| Professional presentation | Misspelled name; two unrelated histories under one name; default branch `master` is the legacy code | Correct name, `main` is the rebuild, one coherent story |
| Commit history | Rebuild branch would sit beside legacy branches | 31 staged, descriptive commits |
| Existing remote configuration | Reuses `origin` | Add a second remote (`publish`); `origin` is left alone |

**Recommendation: Option B.** Create a new public repository `najeebmosab/BankManager`, push `rebuild/v2` as `main` through a separate remote, and keep `origin` pointing at the legacy repository until the owner rotates the credentials and makes the legacy repository private. Keep the 31-commit history (scanned clean, §2); a squash is optional and not needed. This is the simplest and safest path. Alternative if a single squashed commit is preferred: `git checkout --orphan` into a new branch (owner decision D5).

## 2. Publication security review

Scope: every tracked file at `HEAD` and every file in all 31 reachable commits (`git grep` across `git rev-list --all`), plus ignored files by listing only. Secret values were never printed; only counts, paths, and masked fragments of obviously synthetic strings.

| Check | Result |
|---|---|
| Credentialed connection strings (`mongodb://user:pass@…`) | 6 matches in 5 test files, all synthetic (`user:pw@host`, `u:p@h`, `unit-test-only-secret-value`) used to test redaction |
| Private key blocks | none, any commit |
| Token formats (GitHub, AWS, Slack, API keys, JWT shape) | only 4 synthetic JWT-shaped fixtures in tests (`…sig`, `…signature`, `ACCESS-SYNTHETIC`) |
| Assigned secrets in source | only test constants (`synthetic-link-token`, `unit-test-only-secret-value`, `REFRESH-SYNTHETIC-…`) |
| Files in history but not in `HEAD` | 5 early client files (app pages and a session fixture), no secrets |
| Environment files | `.env` and `.local/` are ignored and untracked; `.env.example` and `client/.env.example` hold placeholders only |
| Real email addresses | none; all addresses end in `.example`, `.example.test`, or `bank.example` |
| Personal information | the GitHub handle `najeebmosab` appears in 5 documents (remote URL) and in every commit author line (`najeebmosab <najeebmosab@gmail.com>`; the author email is part of the Git commit metadata and will be public) |
| Local paths | many documents mention `C:\Dev\BankManager` and `C:\Dev\tools`; 5 early reports mention the Windows user-profile folder name. No credential. Low sensitivity; optional scrub (§10, D6) |
| Binary assets | 597 tracked images, all design prototype captures and evidence of synthetic data; fonts and icons carry their own licenses in the repository (`docs/design/prototype/vendor/*/LICENSE`) |
| Third-party code | Inter (SIL OFL) and Lucide licenses present |
| AI attribution | all 31 commits carry `Co-Authored-By: Claude …`; this is honest disclosure of AI-assisted development, keep unless the owner prefers otherwise (D7) |
| `.gitignore` | covers `.env*`, keys, `.local/`, database files and dumps, test output, build output |
| Protected directories | the database `secrets` folder, database data and logs were **not opened** |

**Result: no credential or personal secret found in the rebuild history.** This is a pattern-based review, not a certification. The comprehensive independent review of the application's own security is the [Stage 11 security review](STAGE_11_SECURITY_REVIEW.md).

## 3. Legacy credential remediation (owner action, mandatory before publication)

Creating a clean repository or deleting a file does **not** invalidate previously exposed credentials. Anyone who cloned, forked, or cached the legacy repository since 2023-03-26 may hold them. Treat them as compromised; their validity was never tested and will not be.

| # | What | Where | Owner steps |
|---|---|---|---|
| 1 | Legacy **database user credential** inside the connection string in `Server/.env` (remote database) | The hosting account of the legacy database (most likely MongoDB Atlas) | Sign in to the database provider. Database Access: **delete the database user** named in the old connection string, or reset its password and update nothing that still uses it. If the cluster is no longer needed, delete it (this also removes any data left in it). |
| 2 | Database **network allowlist and access** | Same account, Network Access | Remove `0.0.0.0/0` and any address you do not use. Review the access and activity logs for unknown sign-ins or reads since 2023; look for unknown users and unexpected data or collections. |
| 3 | **Token-signing secret** (weak) in `Server/.env` | Wherever the legacy server was ever deployed | Replace it with a new random value (32+ bytes) in every place it is still used. Existing legacy tokens become invalid. If the legacy app is not running anywhere, record that. |
| 4 | **Test password and email** in `Server/Test/Server.test.js` | Any account that used them | Change the password anywhere it was reused (email, GitHub, hosting). Enable two-factor authentication on the GitHub, database-provider, and email accounts. |
| 5 | Legacy repository exposure | GitHub, `najeebmosab/BankManeger` | Make it **private** (Settings → Danger Zone → Change visibility) once steps 1 to 4 are done, or delete it if the old project is not needed. Optional: ask GitHub Support to purge cached views and orphaned objects. Do not rely on history rewriting; it does not remove forks, clones, or caches. |
| 6 | Reuse | Every other service | Anywhere the same strings were reused, rotate them. |
| 7 | Confirm | Project record | Tell the agent "steps 1 to 4 done" (no values). Update the checklist in [Stage 01 closure §21](STAGE_01_CLOSURE_REPORT.md#21-owner-actions-required). |

The agent did not access any external account and did not rotate anything.

## 4. Files approved for publication

Everything tracked at `HEAD` (2,000+ files after this preparation): `client/`, `server/`, `tests/`, `docs/` (specifications, ADRs, database documentation, design record and prototype, reports, progress), `.github/`, root configuration, `README.md`, `.env.example` files, and the new `docs/images/` screenshots. `CLAUDE.md` is tracked; see D7.

## 5. Files that must remain private

`.env` and any `.env.*` except the examples; `.local/` (including `SECURITY_REMEDIATION.md` and the mail outbox); the database `secrets` folder, data, and logs (outside the repository); `node_modules/`, `dist/`, `test-results/`; any credential-bearing connection string. All are ignored by `.gitignore` today.

## 6. Updated README

Rewritten: introduction and disclaimer, Source Code and Live Demo table (no invented URL), screenshots, purpose, features, stack, architecture (Mermaid), database (Mermaid ER), authentication and RBAC, financial integrity, idempotency and recovery (Mermaid sequence), testing strategy with verified results, synthetic demo data, known limitations. Existing setup, runtime, configuration, commands, CI, and documentation sections were kept. The "do not push" notice was replaced by a pointer to this report.

## 7. Diagrams

In the README: system architecture flowchart, entity relationships (including the tenth collection, `financialOperations`, which the older document [02](../database/02_ENTITY_RELATIONSHIP_DIAGRAM.md) predates), and the idempotent registration, execution, and recovery sequence. They follow the implemented modules, collections, and ADR-014.

## 8. Screenshots

`docs/images/` (15 PNG files, about 1.5 MB): login, dashboard (full page), customers, customer profile, accounts, account details, transactions, employees, roles and permissions, reports, settings, audit logs, and three mobile captures (390 × 844). Taken from the real application at 1440 × 900 on the **isolated test database** (`bankmanager_test`), with reduced motion, by the new capture specification `tests/showcase/portfolio-screenshots.spec.ts` (run with `npm run test:e2e -- -c playwright.showcase.config.ts`; it is not part of the 90 end-to-end tests). The development database was not touched. All people, numbers, and amounts are synthetic; the administrator password is generated per run and typed only into the sign-in form. I inspected the dashboard, transactions, audit log, employees, customer profile, and mobile captures; the others were not individually reviewed at full size and the owner should glance through them. The strongest for the README: dashboard, transactions, customer profile, roles, audit logs, and the three mobile views.

Test-support change (not product code): a `showcase-data` command in `server/src/tests/e2e/data-tool.ts`, guarded like every command there (test database only), and the `tsconfig.json` include for the new files.

## 9. Documentation corrections and dependency review

**Stage 08 manual acceptance.** Corrected in the final delivery report (§5, §7 item 10), the Stage 11 closure report, the traceability matrix, and the portfolio summary: T01 to T13 accepted by the owner, T14 accepted with the final balance and single record not separately confirmed by hand, T15 to T25 waived (including the visual check T25); Stages 09 to 11 manual checks waived. The recorded transaction numbers and limits in the [Stage 08 owner acceptance report](STAGE_08_OWNER_ACCEPTANCE_REPORT.md) were left as they were.

**Test counts.** The portfolio summary said "~4,700"; the recorded sum is **4,511 executions** (1274 + 1002 + 1376 + 769 + 90). Distinct tests are about 4,150: the 769 browser runs repeat 406 distinct titles across viewports. The listing today shows 758 runs rather than 769; the 769 figure comes from the Stage 11 verification and was not re-run.

**Dependencies (fresh, 2026-12-06).** `npm audit --omit=dev`: 0 vulnerabilities. `npm audit`: 1 low, `minimatch` 11.0.6 to 11.0.9 (cache-key weighting, GHSA-3924-r96c-gp9w), reached through ESLint only, never shipped. **Does not block source publication or a demo.** Fix is `npm audit fix` (a lock-file change); not applied, needs approval (D8). Note the CI audit job fails on any advisory by policy, so it would be red on first run until this is fixed or explicitly accepted.
**Node.js:** the isolated runtime is 24.22.3; a security release is pre-announced for 2026-12-09. It does not block publishing source. Apply it (runtime update, approval needed) **before any internet-facing demo**.

## 10. Remaining publication blockers

| # | Blocker | Blocks |
|---|---|---|
| B1 | Legacy credential remediation (§3), `OWNER_ACTION_REQUIRED` | Publication of the new repository, per the project's own gate |
| B2 | Owner decisions D1 to D4 (§14) | Publication |
| B3 | License not chosen | Public reuse terms (publishing without one is possible, but all rights stay reserved) |
| B4 | S4-9, no production mail, per-process rate limits | Only an internet-accessible demo or deployment, **not** source publication |
| B5 | `minimatch` advisory turns the first CI audit run red | Cosmetic for publication; fix needs approval |
| B6 | GitHub Actions never ran | Unknown until first push; expect small fixes |

Not blockers: the waived manual checks (disclosed in the README), AC-PERF measurements, and the missing human accessibility audit (disclosed).

## 11. Online demo strategy

Requirements for **publishing source** (B1 to B3) differ from those for **hosting an internet-accessible demo** (B4 and more).

**Hard fact.** The server refuses to start with `NODE_ENV=production` while no compromised-password source and no production mail transport exist (`auth-env.ts`). Running the demo as `development` or `test` just to get it online would disable protections (secure-cookie and docs-router behavior, production refusals, Swagger exposure) and is **not** recommended.

| Option | Description | Verdict |
|---|---|---|
| **A. Static interactive demo** | The real React client with an in-browser fake API serving synthetic data; hosted as static files (GitHub Pages, free) | No security surface, no cost, no cold start. Cost: new code (a mock API layer; the existing Playwright stubs are test-only), and it proves the interface but not the server guarantees. Needs approval for new code and likely a dependency. |
| **B. Full stack** | Client and Express on one small host, MongoDB Atlas free cluster | Shows the real thing. Needs: a MongoDB with transactions (Atlas free clusters are 3-node replica sets, so transactions are available; per the Atlas docs, with ops-rate and data-transfer limits and possible idle disabling), a Node host (Render's free web service spins down after 15 minutes idle, first request takes up to about a minute; 750 free hours a month; filesystem is not persistent), HTTPS (provided by the host), a demo account, a reset job. Needs **owner-approved product changes** below. |
| **C. Video / GIF walkthrough in README** | Recorded tour of the real app | Zero risk, zero maintenance; a good complement |

**Recommended architecture: stage it.**
1. **Now:** publish source with the README and screenshots (no demo).
2. **Next, option C**, then **option A** if the owner wants a clickable demo with no hosting risk.
3. **Option B only if** the owner approves the changes below; it is the strongest demonstration but the highest effort and risk.

Changes option B would need (all require owner approval, none were made):
- **S4-9:** choose a compromised-password source (for example a downloaded breached-password hash list, approval required) **or** define a narrow, explicit "demo profile" that needs no user-chosen passwords. Never claim the protection while it is rules-only.
- **Mail:** a `disabled` transport for the demo (recovery and activation unavailable), or a real transport. No email in the demo is the simplest.
- **Visitor isolation and abuse:** a shared demo login lets visitors change each other's data. Options: read-mostly demo role plus a scheduled reset (Render cron or GitHub Actions) that re-seeds through the existing demo-data command; per-visitor sandboxes would be new, larger work. Rate limits exist but are per process, which is acceptable with a single instance.
- A production-like start path for the demo (HTTPS `APP_BASE_URL`, secrets set in the host's secret store, never in the repository), the Node security release, and a restricted Atlas user plus IP policy.
- Cold start notice in the README ("first load may take a minute").

**Estimated cost.** Option A: free. Option C: free. Option B: free tiers exist for both the host and the database, so the money cost can be zero, but with cold starts and idle limits; always-on hosting is a paid plan (typically single-digit to low double-digit USD a month; verify current pricing before choosing). Maintenance for B: monthly dependency and Node updates, a reset schedule, watching free-tier policy changes, and secret rotation; for A and C almost none.

No account was created and nothing was deployed or purchased.

## 12. Repository description, topics, license

- **Description (proposal):** "Simulated bank back-office system: React 19, Express 5, MongoDB transactions, dynamic RBAC, idempotent financial operations. Portfolio project, synthetic data only."
- **Topics (proposal):** `typescript`, `react`, `express`, `mongodb`, `mongoose`, `rbac`, `idempotency`, `playwright`, `vitest`, `tailwindcss`, `monorepo`, `portfolio`, `banking-simulation`.
- **License options (not selected):** MIT (simplest, permissive), Apache-2.0 (permissive with a patent grant), PolyForm Noncommercial or no license (all rights reserved: viewable, not reusable). For a portfolio, MIT is the common choice; the owner decides (D3).

## 13. Exact proposed GitHub commands (not executed)

Run only after B1 is confirmed and D1 to D4 are decided. PowerShell, from `C:\Dev\BankManager`:

```powershell
# 1. Final local check
git status --short            # expect clean
git log --oneline -3

# 2. Create the new empty repository (no README, no license, no .gitignore)
#    Browser: github.com/new -> name BankManager, Public, nothing added.   (or, with GitHub CLI:)
gh repo create najeebmosab/BankManager --public --description "Simulated bank back-office system: React 19, Express 5, MongoDB transactions, dynamic RBAC, idempotent financial operations. Portfolio project, synthetic data only."

# 3. Add it as a second remote; origin (legacy) is left untouched
git remote add publish https://github.com/najeebmosab/BankManager.git
git remote -v

# 4. Push the rebuild as main (no tags, no other branches, no force)
git push publish rebuild/v2:main

# 5. Optional: topics, then license (if chosen) as a normal commit before or after
gh repo edit najeebmosab/BankManager --add-topic typescript --add-topic react --add-topic express --add-topic mongodb --add-topic rbac --add-topic idempotency --add-topic playwright --add-topic portfolio

# 6. Watch the first CI run (expect the dependency audit to flag the minimatch advisory, B5)
gh run list --repo najeebmosab/BankManager
```

Do **not** push `origin`, do not push tags, do not use `--force`. If the owner prefers a squashed history (D5), run `git checkout --orphan portfolio-main; git commit -m "..."` first and push that branch instead.

## 14. Owner decisions required before publication

| # | Decision | Recommendation |
|---|---|---|
| D1 | Confirm legacy credential steps 1 to 4 are done (§3) | Required |
| D2 | Repository strategy: new `BankManager` repository | Option B |
| D3 | License | MIT, or state "none" |
| D4 | Review the 15 screenshots and approve them for public view | Yes, after a quick look |
| D5 | Keep the 31-commit history or squash | Keep |
| D6 | Scrub machine paths and the user-profile folder name from the 5 early documents and optionally `CLAUDE.md`/handoffs | Optional; low sensitivity |
| D7 | Keep `CLAUDE.md` (shows the AI-assisted workflow rules and contains local tool paths) and the `Co-Authored-By` trailers | Keep, disclose in README if desired |
| D8 | Approve `npm audit fix` for the `minimatch` advisory (lock-file change only) | Approve, then re-run the quality gate |
| D9 | Demo path: C then A, or B with the §11 changes | C then A |
| D10 | Apply the Node.js security release after 2026-12-09 | Before any hosted demo |

## 15. Verification performed in this preparation

| Check | Result |
|---|---|
| `npm run typecheck`, `lint` (zero warnings), `format:check` after the test-tool and spec additions | PASS |
| Screenshot capture on the isolated test database | PASS (1 test, ~45 s; test database stopped afterwards) |
| Full unit, database, UI, and end-to-end suites | **NOT re-run**: only test-support files and documentation changed since the recorded verification; the existing evidence ([Stage 11 test plan](STAGE_11_TEST_PLAN.md)) stands |
| `npm audit` | 0 production, 1 low development-only |
| Secret and personal-data scan of all 31 commits | no real credential found |
