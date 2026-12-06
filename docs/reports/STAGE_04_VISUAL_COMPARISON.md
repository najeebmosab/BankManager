# Stage 04 — Visual comparison of the authentication and restore screens

Date: 2026-12-01 (replaces the comparison of 2026-11-30). Work package 7. Scope: AUTH-01 to AUTH-05, SYS-LOAD, SYS-503. Performed by the main agent; the corrections were included in the independent client review of work package 8.

**Result: PASS.** No unaccepted difference remains at 390×844, 768×1024, or 1440×900.

## 1. Method

- References: the approved prototype (`docs/design/prototype/app.html`) rendered in Microsoft Edge for every screen state at the three sizes. This adds references for the tablet size and for the states that have no committed screenshot. The committed files in `docs/design/screenshots/` come from the same prototype and were not re-rendered.
- Application: the real client rendered by `tests/ui/captures.spec.ts` with a stubbed API at the same sizes.
- Review: each reference and application image was placed side by side and viewed. The comparison is visual; no pixel difference was computed.
- 28 states: 27 with a reference and one application-only state (sign-in field errors).
- First pass on the source before the corrections of section 3; the four session-restore states were captured and viewed again afterwards. All authentication states were also re-captured; the correction to them is a refactor of the footer text with identical markup.
- Sample names, email addresses, and request IDs differ because the data differs. This is not counted.
- Evidence (outside the repository): `<dev-root>\tools\verify-stage04\vis` (`sheets.mjs`, `before\sheets`, `after\sheets`).

## 2. Decisions on the differences

The owner authorized the agent on 2026-12-01 to decide G-1 to G-4, V-1 to V-3, and the new interface copy, keeping the approved design and the quality of the user experience.

| ID | Screens | Difference (reference → application) | Decision | Reason |
|---|---|---|---|---|
| G-1 | All | "BankManager Demo" → "BankManager" | Accepted | The reference shows a sample bank name. Plan §6 keeps the product name until the bank name is available |
| G-2 | All | Footer "Design prototype · simulated actions · …" → "Educational project · simulated money · …" | Accepted | The reference text describes the prototype and would be false in the application. Same position and style |
| G-3 | SYS-LOAD, SYS-503 | No footer, so the content sat lower | **Corrected** | `BareLayout` now shows the footer, as every bare page of the prototype does. This also covers the anonymous not-found and bare error pages |
| G-4 | AUTH-01, AUTH-05 | Checkbox corners slightly rounder; disabled box white with reduced opacity instead of grey | Accepted | Shared component, visually approved in Stage 03B. The disabled state stays distinguishable (reduced opacity, muted label) |
| V-1 | AUTH-03, AUTH-04 refused or failed save | Password fields empty in the static reference → values kept | Accepted | Lets the employee correct or resend without typing 15 or more characters twice. The page specification requires no clearing; the reference itself keeps the value in the byte-limit state. Sign-in still clears the password, as specified |
| V-2 | SYS-503 at 390 px | One-line sample request ID → real ID on two lines (about 10 px higher content) | Accepted | Truncating would hide part of the support reference |
| V-3 | SYS-503 retrying | "Trying again…" → "Try again" beside the spinner | **Corrected** | `ErrorState` now reads "Trying again…" while busy, in every place that uses it |
| V-4 | SYS-503 | Copy icon beside the request ID slightly smaller | Accepted | Shared small icon button from Stage 03B; touch size is unchanged |

Previously approved differences, unchanged: **D4** (the password hint names only the length and context rules, because compromised-password protection is deferred, S4-9; the longer hint makes the card taller, and a refusal names the failed rule instead of "too common") and **S4-3** (activation uses the neutral AUTH-03 wording, because the link carries no purpose).

Required by the specifications and visible only in the application: focus on the password field after a failed sign-in, and focus on the first invalid field.

## 3. Corrections

| Item | Date | Change | Verified by |
|---|---|---|---|
| Spinner colour | 2026-11-30 | Body text colour, as in the reference | `tests/ui/responsive.spec.ts`; viewed |
| Restore placeholder | 2026-11-30 | Dialog-small card with three detail rows | Same |
| Request ID row on phones | 2026-11-30 | The value wraps as text; the copy button follows its last characters | Same |
| Footer on bare pages (G-3) | 2026-12-01 | `BareLayout`; the text is one constant, `SIMULATION_NOTE` | Unit test in `session-routes.test.tsx`; viewed at three sizes |
| Busy retry label (V-3) | 2026-12-01 | `ErrorState` `loadingText` | `DataTable.test.tsx`, `tests/ui/auth-states.ts`, end-to-end `session-end` and `multi-tab`; viewed |

## 4. New interface copy

Texts of the application that the prototype does not contain. All are **accepted**: they are plain, state what to do, and promise no protection that does not exist.

| Text | Where |
|---|---|
| "Educational project · simulated money · synthetic data · not a banking system" | Footer |
| Password hint without the common-password sentence (D4) | AUTH-03, AUTH-04 |
| "Something went wrong. Try again." | Sign-in and forgot-password, other errors |
| "Something went wrong. Try again. If the link is then refused, try signing in with the new password." | Reset, other errors |
| "Choose a different password." | Reset, fallback when the server names no rule |
| "Email is required.", "Password is required.", "New password is required.", "Confirm new password is required.", "Enter an email address, such as name@example.com.", "Use at least 15 characters.", "The two passwords do not match.", "This password contains a character that is not allowed." | Field errors |
| "The server returned an error. Try again.", "Too many requests. Wait a moment, then try again." | Session restore failure |

## 4a. Additions after the comparison (2026-12-01, evening)

Not in the prototype, so there is no reference to compare with. Checked: axe, keyboard pass, and responsive layout at the batch viewports (all PASS); the captures at 1440×900 and 390×844 (default and failure) were viewed by the main agent. The owner has not inspected them.

| Addition | Note |
|---|---|
| "Someone is signed in on this browser" | Authentication layout and approved buttons and alert: heading (focused), the signed-in name, "Sign out and continue" (busy "Signing out…"), "Go to the application"; failure "Sign-out could not be confirmed" |
| "Signing out…" banner in the shell | Information banner while sign-out runs |
| Focus after sign-in | The first page heading takes focus |
| Notice after a refusal | The signed-out or session-ended notice stays hidden once an attempt was refused |
| Revealed password | Hidden again around every submission |
| Screen reader only | The sign-in notice is also read with the heading; a failed restore retry is announced. `NOT_TESTED` with a screen reader |

## 5. Status per screen

Each state: PASS at 390×844, 768×1024, and 1440×900, with the accepted differences listed.

| Screen | States | Accepted differences |
|---|---|---|
| AUTH-01 Sign in | default, error, rate-limited, unavailable, submitting, signed-out; field errors (no reference) | G-1, G-2, G-4 |
| AUTH-02 Forgot password | default, submitting, sent, rate-limited, unavailable | G-1, G-2 |
| AUTH-03 Reset password | default, submitting, policy-error, byte-limit, invalid, success, rate-limited, unavailable | G-1, G-2, D4, V-1 |
| AUTH-04 Account activation | Same page and captures as AUTH-03; the activation flow is tested in `tests/e2e/recovery.spec.ts` | G-1, G-2, D4, S4-3, V-1 |
| AUTH-05 Session expired | default, no-return-route, submitting | G-1, G-2, G-4 |
| SYS-LOAD Session restoration | default, slow, failed | G-1, G-2 |
| SYS-503 Service unavailable | default, retrying | G-1, G-2, V-2, V-4 |

AUTH-01 `password-changed` is NOT_APPLICABLE: the client has no change-password screen yet, so the state cannot be reached.

## 6. Not covered

- Other viewports were not compared with references. Layout at further widths and landscape is checked automatically in `tests/ui/responsive.spec.ts`.
- Firefox, Safari, physical devices, and screen readers: `NOT_TESTED`.
- Application captures are generated under `test-results/ui-captures/` (not committed) and are replaced by each capture run.
