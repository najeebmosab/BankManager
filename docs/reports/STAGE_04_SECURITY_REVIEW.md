# Stage 04 — security review

Date: 2026-12-01 (completes the interim review of 2026-11-30). Reviewers were read-only agents that wrote none of the reviewed code. They read code; they ran no tests, application, or exploit. Fixes were made by the main agent or the authoring agent and verified by the test runs of the [test matrix](STAGE_04_TEST_MATRIX.md).

**Result: PASS for the Stage 04 scope in local development and test.** No Critical or High finding is open. This is not approval for a production deployment, which stays blocked (section 5).

## 1. Gates

| Gate | Date | Scope | Result |
|---|---|---|---|
| G1 | 2026-11-30 | Server | First FAIL (one High), then PASS after fixes |
| G3 round 1 | 2026-12-01 | Five reviewers: security, backend, client, database, testing | All PASS; no Critical or High |
| G3 round 2 | 2026-12-01 | Re-review of the fixes (security, client) | PASS |
| G3 round 3 | 2026-12-01 | Fixes not yet re-reviewed, the dependency update, and the last fixes | PASS; Low and Info findings only, fixed. The last two-line fix (V-2a) was tested, not re-reviewed |

Reports of rounds 1 and 2: [WP8 review reports](../progress/STAGE_04_WP8_REVIEW_REPORTS.md). Round 3: [code review](STAGE_04_CODE_REVIEW.md#3-round-3).

## 2. Security findings and their state

| ID | Severity | Finding | State |
|---|---|---|---|
| H-1 | High | A quadratic expression reachable through profile names let one employee block the server | Fixed, re-reviewed |
| M-1 | Medium | Any website could consume the address limits of a visiting branch | Fixed (owner approval of 2026-12-01), reviewed |
| L-1, L-2, L-3 | Low | Unlimited refused tokens; uncapped password normalization; readable mail outbox | Fixed, re-reviewed (limits of L-3 in section 4) |
| N-1 | Medium | A database outage consumed a shared limit | Fixed, re-reviewed |
| R1-1 | Medium | A shared limit could block sign-out and token renewal | Fixed, re-reviewed |
| R1-2, R1-4 | Low, Info | Foreign requests without fetch metadata counted; the origin rule of two routes was implicit | Fixed, re-reviewed |
| R1-3 | Low | Some cross-site navigations are refused | Accepted, documented in 11 §11 |
| R1-5 | Info | API document omitted refusals | Fixed |
| R1-6 | Low | A mail failure was logged without its cause code | Fixed, reviewed in round 3 |
| R3-1 | Medium | A message of one employee stayed for the next | Fixed, re-reviewed |
| R3-2 | Medium | A signed-in browser discarded a reset link | Fixed, re-reviewed |
| R3-13 | Low | Leaving the reset page opened a colleague's session without saying so | Fixed, reviewed in round 3 |
| R3-10 | Info | A revealed password stayed visible after a failure | Fixed, reviewed in round 3 |
| R4-1 | Low | A profile change could commit after the session was revoked | Fixed, re-reviewed |
| R4-2 | Info | A session replaced at sign-in has no audit action of its own | Open: needs a change of the BR-AUD-02 catalogue (owner) |
| R4-3 | Info | Heavy concurrent sign-in of one account could answer 409 | Accepted: fails closed, follows the approved design |
| R4-4 | Info | Test variables in a root `.env` could redirect the end-to-end API server to another local test database | Accepted: loopback and a `_test` name are still required, and the server has no destructive path |

## 3. Dependencies and secrets

| Check | Result |
|---|---|
| `npm audit` | 0 advisories on the final lockfile |
| Registry signatures | 502 packages verified, 215 with attestations |
| `cross-spawn` 7.0.6 to 7.1.2 | For [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) (CVE-2026-137199, critical, Windows command injection), a development dependency of ESLint only. The lockfile differs in three lines. The published packages were compared: the changes are in argument quoting and escaping, with no new network, install script, or runtime dependency. Integrity and installed files match. The release was two days old; 8.0.0 exists and is stricter but breaking |
| T-SEC-18 | PASS (pattern scan on the final files): 855 text files, 894 binary files skipped, 12 matches, each a synthetic test fixture or a code identifier, the same as the earlier scan. It is not a complete secret scanner, and it never opens ignored files |

## 4. Accepted or recorded limits

Preflights and CSRF-rejected requests are not limited. A malformed sign-out clears the cookie without revoking. Background mail work has no queue cap and is lost on a crash or after the 4 s drain. Rate-limit counters are in memory, for one instance; a shared branch address can still be limited by its own traffic. A bcrypt cost change would make old hashes differ in timing from the dummy hash. Timing differences are reduced, not eliminated; enumeration timing was sampled once, not proven. A limited address still has a body parsed before 429. A foreign access-control entry placed explicitly on the mail outbox survives its restriction, and a replaced or parent folder is not restricted again. A client that is not a browser can set any origin header; it is counted like any other. A new password equal to the current one is accepted. Control characters in names are not forbidden. `__Secure-` does not stop a sibling host setting a cookie of the same name: use a dedicated host.

## 5. Blocking a deployment or publication

| Item | State |
|---|---|
| Compromised-password screening (S4-9) | `DEFERRED`: no password is checked against breached lists; `NOT_TESTED`; production start is refused |
| Production mail transport | None: production start is refused |
| Legacy credential remediation | `OWNER_ACTION_REQUIRED`: blocks any push or publication |

## 6. Not reviewed or not tested

No penetration test, fuzzing, or runtime probe by the reviewers (the G1 reviewer's local probes aside). Dependencies other than the advisory above were not audited by reading. Other operating systems, browsers other than Edge, screen readers, the compiled server, the real process signal path, and GitHub Actions are `NOT_TESTED`.
