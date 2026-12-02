# Stage 04 — resume plan

**Closed on 2026-12-01 (evening): nothing remains to resume.** The stage waits for the owner's approval ([closure report](../reports/STAGE_04_FINAL_CLOSURE_REPORT.md)). The rest of this page is history.

Written at the [checkpoint](STAGE_04_SESSION_CHECKPOINT.md) of 2026-11-30. Resume only when the owner asks. The owner's start instruction still applies: finish work packages 6 to 8 continuously, stop only for an unapproved substantial decision, a security risk, or a data-integrity problem, then stop at the final approval gate. No Stage 05, no Git push, no commit without an instruction, no production deployment.

## 1. Restore context (read in this order)

1. `CLAUDE.md`
2. [Checkpoint](STAGE_04_SESSION_CHECKPOINT.md)
3. [Plan](STAGE_04_PLAN.md), [implementation design](STAGE_04_IMPLEMENTATION_DESIGN.md), [decision register](STAGE_04_DECISION_REGISTER.md)
4. [Interim security review](../reports/STAGE_04_SECURITY_REVIEW.md)
5. For the client work: design master reference, approval status, manifest, page specifications AUTH-01 to AUTH-05, and the prototype

Specifications and approved decisions win over the design document.

## 2. Owner's standing execution rules

Arabic with the owner; English for code and documents. Isolated Node (`. C:\Dev\tools\use-bankmanager-node.ps1`) in **every** shell that runs `node` or `npm`. One heavy process at a time (8 GB); never disable the system's memory protection. If a background run is stopped for memory, report it and ask. Main agent with specialized sub-agents, one code writer at a time, read-only reviewers, claims verified by the main agent. Never weaken tests. Re-review every Critical or High fix independently. Never open secrets.

## 3. First task

### Current first task (stop of 2026-12-01, about 16:00)

Read [checkpoint §000-A](STAGE_04_SESSION_CHECKPOINT.md) and follow its "Remaining tasks, in order". First: check Git and the `checkpoint4` manifest, then run only the two missing browser batches (`touch-390`, `touch-820`). Completed reviews, fixes, and passing runs are not repeated without a changed file or a recorded technical reason. This replaces section 4 rows 2 to 5.

The owner's authorization of 2026-12-01 stays valid when the owner asks to resume: technical decisions inside the Stage 04 scope, zero additional cost, no push, no commit, no Stage 05, and no final approval before the owner has tried the application.

### Resume prompt

```text
استأنف Stage 04 لمشروع BankManager في C:\Dev\BankManager.
اقرأ CLAUDE.md ثم القسم 000-A من docs/progress/STAGE_04_SESSION_CHECKPOINT.md
ثم القسم 3 من docs/progress/STAGE_04_RESUME_PLAN.md، وتحقق من Git وبصمات checkpoint4.
أوافق على استئناف العمل من "Current first task" حتى بوابة الموافقة النهائية.
موافقاتي السابقة (تعليمات البدء، D1–D4، M-1، وصلاحية القرارات التقنية داخل نطاق المرحلة) سارية.
لا تعد المراجعات والإصلاحات والاختبارات المكتملة دون سبب تقني موثق.
ميزانية إضافية صفر. لا Commit ولا Push ولا Stage 05 ولا إطفاء للجهاز. شغّل العمليات الثقيلة بالتسلسل.
عند الاكتمال جهّز التشغيل المحلي وأعطني خطوات التجربة وإنشاء المدير بأمان. تواصل معي بالعربية.
```

### Earlier first task (third stop, 2026-11-30 about 22:15)

Read [checkpoint §00](STAGE_04_SESSION_CHECKPOINT.md). Steps 1 and 2 below are done; step 3 (WP7) is PARTIAL. Then, in order:

1. Check Git and `sha256sum -c --quiet /c/Dev/tools/verify-stage04/checkpoint2/source-manifest.sha256`.
2. Review the 22:08 edit (`CopyableValue.tsx`, `responsive.spec.ts`) and the package 7 changes to tests, `playwright.config.ts`, and `with-database.ts`; learn why the 8 end-to-end tests failed and confirm no assertion was weakened.
3. Run gates `typecheck,lint,format:check,test,build,test:db,test:e2e` into `wp7b`.
4. Re-run browser batches affected by the last edit (`responsive`, captures states, a11y); investigate the intermittent `states-1440-other` failures; confirm no spec was left out.
5. Complete the visual comparison, then steps 4 to 7 of section 4 (WP8 and closure).

### Resume prompt

```text
استأنف Stage 04 لمشروع BankManager في C:\Dev\BankManager.
اقرأ CLAUDE.md ثم القسم 00 من docs/progress/STAGE_04_SESSION_CHECKPOINT.md
ثم القسم 3 من docs/progress/STAGE_04_RESUME_PLAN.md، وتحقق من Git وبصمات الملفات.
أطلب استئناف العمل من "Current first task" حتى بوابة الموافقة النهائية.
موافقاتي السابقة (تعليمات البدء و D1–D4) سارية. M-1 غير معتمدة.
لا Commit ولا Push ولا Stage 05. اقتصد في التوكنات، وشغّل العمليات الثقيلة بالتسلسل.
عند الاكتمال شغّل المشروع وأعطني خطوات التجربة. تواصل معي بالعربية.
```

### Earlier progress

**Progress after the resume (2026-11-30, evening):** step 1 PASS (evidence `wp6a`; regression tests for `start()` added and shown to fail without the fix). Step 2 PASS (evidence `wp6b`; main agent: typecheck, lint, format, 575 client and 1018 server tests, build, 8 end-to-end). One `dialogs.spec.ts` case failed intermittently in the UI agent's runs; the test now waits until the question has focus (cause inferred, not proven). Next: step 3.

The source manifest was re-checked at about 18:08 on 2026-11-30 and matched ([checkpoint §0](STAGE_04_SESSION_CHECKPOINT.md#0-second-stop-order--re-verification-2026-11-30-about-1808-local)). Check it again, because files may change between sessions.

**Step 1 — verify the client work before adding to it.**

1. `git status`, HEAD, and the manifest check (checkpoint §2). Report unexpected changes.
2. `typecheck, lint, format:check, test, build, test:e2e` (the client agent's results are unverified; `PLAYWRIGHT_CHANNEL=msedge`). Use a new evidence folder `C:\Dev\tools\verify-stage04\wp6a`.
3. Browser specs `shell` and `keyboard` (stale since the last edit), one at a time. Other batches run in package 7.
4. Add the regression test for `start()` after `signIn()`.

Do not repeat server database tests unless `server/` or a setting affecting them changes. Step 5 (final regression) runs them once more because it closes the stage. Passed work is not redone without a changed file or setting, or a recorded technical reason.

## 4. Remaining order

| Step | Work | Exit condition |
|---|---|---|
| 2 | WP6 UI (UI/UX Implementation agent): `AuthLayout`, `PasswordInput`, three pages, AUTH-01 to 05 states, D4 wording, component tests (checkpoint §5.2, §5.3) | typecheck, lint, format, tests, build pass; existing assertions not weakened; deviations listed |
| 3 | WP7 / G2 (Testing and QA agent): real end to end with the test database and file outbox (sign-in, reload restore, multi-tab refresh, sign-out, recovery, activation, session expiry; T-SEC-07, 19, T-DOM-12, T-UI-01 to 03, 11), accessibility, comparison with the design at 390×844 and 1440×900, all browser batches | All pass or recorded; visual comparison written |
| 4 | WP8 / G3 (read-only code, security, QA reviewers, plus database security if server data code changes): include re-review of **N-1**, the whole client, and the M-1 state | No open Critical or High; fixes re-tested and re-reviewed |
| 5 | Final regression: all gates, `test:db`, `test:e2e`, all browser batches, `npm audit`, signatures, secret scan, T-SEC-18, T-API-02 | Recorded per test ID; unrun items NOT_TESTED |
| 6 | Documentation (checkpoint §10) and deliverables in `docs/reports/`: `STAGE_04_REPORT.md`, `STAGE_04_SECURITY_REVIEW.md` (complete the interim), `STAGE_04_CODE_REVIEW.md`, `STAGE_04_TEST_MATRIX.md`, `STAGE_04_VISUAL_COMPARISON.md`, `STAGE_04_FINAL_CLOSURE_REPORT.md`; progress, context, decision files | Consistent with evidence |
| 7 | Arabic instructions to run and try everything; **stop for final approval** | |

## 5. Completion requirements for Authentication and Authorization

- Sign-in, reload restoration, Remember Me, multi-tab refresh, sign-out, forgot, reset, activation, profile and password APIs work against real Express and MongoDB from the real client where a page is in scope.
- No session fixture on production paths; deny by default; permission keys only.
- All Stage 04 tests of the plan §8 recorded; G2 and G3 passed.
- AC-SEC-02 and AC-FUN-01 stay PARTIAL while S4-9 is deferred; compromised-password screening NOT_TESTED.
- Open owner points (checkpoint §8) presented, not decided by the agent. M-1 may be changed only after the owner approves it.

## 6. Draft of the owner's run instructions (verify before giving them)

1. In the root `.env` (not read by the agent): `NODE_ENV=development`, `APP_BASE_URL=http://localhost:5173`, `CLIENT_ORIGIN` equal to it, `PASSWORD_BLOCKLIST_MODE=rules-only`, `MAIL_TRANSPORT=file`, `MAIL_OUTBOX_DIR=.local/mail-outbox`.
2. Activate the isolated Node; `npm run db:setup` (or `db:start` if already set up); `npm run auth:secrets -- development`.
3. In the owner's own terminal: set `SEED_ADMIN_EMAIL` (synthetic) and `SEED_ADMIN_PASSWORD` (`Read-Host -MaskInput`), run `npm run db:seed-admin`, remove both variables.
4. `npm run dev`, open `http://localhost:5173`. Recovery mail appears as JSON files in `.local/mail-outbox`.
5. When finished: stop the dev processes and `npm run db:stop`.
