# Stage 03B — test matrix

Run on 2026-11-29, Windows 11, Node.js 24.8.0, npm 11.2.0, installed Microsoft Edge, 8 GB memory. **Final results** are for the final code, committed at the [Git checkpoint](GIT_CHECKPOINT_REPORT.md). Unique passing tests: **1,200** = 472 browser (§2) + 391 client + 337 server; no overlap between suites. At the checkpoint, section 1 was run again with the same results (`npm ci` excluded); the browser batches were reused because no file outside the documentation had been modified since they started.

## 1. Static checks, unit tests, build

| Command | Result |
|---|---|
| `npm run format:check` | PASS |
| `npm run typecheck` | PASS |
| `npm run lint` (`--max-warnings 0`) | PASS |
| `npm run test`, client | PASS: 27 files, 391 tests |
| `npm run test`, server (no database) | PASS: 19 files, 337 tests |
| `npm run build` | PASS, no chunk-size warning |
| `npm ls --all` | PASS |
| `npm audit`, `npm audit --omit=dev` | PASS: 0 vulnerabilities |
| `npm audit signatures` | PASS: 497 signatures, 211 attestations |

One server run earlier in the closure **failed**; its output was not captured and the cause is unknown. Later runs passed. Server code did not change in this stage's closure.

## 2. Browser tests

`npm run test:ui -- <files>`, one worker, eight sequential batches, development server on 5175 and production preview on 4175.

| Batch | Specifications | Runs | Result |
|---|---|---:|---|
| 1 | `a11y` | 101 | PASS |
| 2 | `dialogs`, `overlays`, `forms-table`, `motion`, `fonts-network` | 58 | PASS |
| 3 | `responsive`, `shell` | 56 | PASS |
| 4 | `touch` | 57 | PASS |
| 5 | `keyboard` | 55 | PASS |
| 6 | `popups`, `sorting` | 39 | PASS |
| 7 | projects `production`, `smoke` | 15 | PASS |
| 8 | `captures` (screenshot generation) | 98 | PASS |
| **Total** | | **479** | **PASS; 0 failed, 0 flaky, 0 skipped** |

**472 unique tests**: 471 plus one warm-up test. The warm-up runs in each of the eight batches, so 479 = 471 + 8.

| Specification | Tests | Specification | Tests |
|---|---:|---|---:|
| `a11y` | 100 | `popups` | 25 |
| `captures` | 97 | `sorting` | 13 |
| `touch` | 56 | `dialogs` | 20 |
| `keyboard` | 54 | `overlays` | 16 |
| `shell` | 28 | `forms-table` | 14 |
| `responsive` | 27 | `production` | 9 |
| `motion` | 6 | `smoke` (no server needed) | 5 |
| `fonts-network` | 1 | `warmup` | 1 |

## 3. Visible-window check

[Accessibility report §4](STAGE_03B_ACCESSIBILITY_REPORT.md#4-scripted-keyboard-walk-in-a-visible-edge-window). Scripted, not a human audit.

## 4. History (not final results)

| Run | Result |
|---|---|
| First full run of Stage 03B | 374 passed, 60 failed |
| One run | Stopped by the tool for low memory; incomplete |
| Pre-closure | Browser 423 passed, 11 failed (434); client 300; server 337 |
| Closure, before the last review fixes | All eight batches passed (479 runs); client 380 |
| **Final** | **479 runs passed; client 391; server 337** |

## 5. Evidence

Local, ignored by Git: `test-results/ui-reports/closure/` (logs and JSON per batch; `before-review-fixes/` for the earlier round) and `test-results/ui-captures/` (194 images). Durable: [evidence/stage-03b](evidence/stage-03b/README.md). Another end-to-end run or deleting `test-results` loses the local evidence.

## 6. NOT_TESTED

| Item | Reason |
|---|---|
| `npm run test:db`, `npm run test:e2e` | They write to the test database; excluded from this task. Last database result: 704 passed on 2026-11-28 |
| Smoke tests `T-DOM-13` and Swagger UI | Need the API server |
| Chrome, Firefox, Safari, WebKit | Only installed Edge was authorized |
| Physical devices, real touch, on-screen keyboard, safe areas | No devices |
| Screen readers, human accessibility audit, zoom, forced colours | Not run |
| Performance measurements | Outside the plan |
| `npm ci` after the closure | Not re-run; no dependency changed in the closure |
| GitHub Actions | Nothing pushed |
