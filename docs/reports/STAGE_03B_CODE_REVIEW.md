# Stage 03B — code review and defect log

Date: 2026-11-29. All reviews were read-only and static; fixes were made by the main agent.

## 1. Review sequence

| # | Review | Critical | High | Medium | Low | Outcome |
|---|---|---:|---:|---:|---:|---|
| 1 | First code review (pre-closure) | 0 | 1 | 4 | 9 | All fixed; L9 fixed in the closure |
| 2 | Second code review (closure) | 0 | 0 | 1 | 3 | §3 |
| 3 | Design consistency review (closure) | — | 0 | 2 | 2 | §3 |
| 4 | Review of the fixes made after 2 and 3 | 0 | 0 | 1 | 3 | All four fixed |
| 5 | Review of those fixes and the header fix | 0 | 0 | 0 | 0 | All resolved; no new finding |

## 2. First review (history)

| ID | Finding | State |
|---|---|---|
| H1 | Busy button label unreadable on hover | Fixed; contrast tests PASS |
| M1 | Focus moved to an invalid field before it was marked | Fixed (second attempt); browser tests PASS |
| M2 | Select options without a focus indicator | Superseded: the select is now native |
| M3 | Dirty or busy dialog lost on navigation | Fixed: navigation guard; tests PASS |
| M4 | No accessibility or responsive verification | Closed by the browser suite |
| L1–L3 | Disabled menu link navigated; "Clear all" kept pending search; confirmation closed after a drag | Fixed with tests |
| L4, L5 | Focus lost on table content change; empty state announced as alert | Fixed; no dedicated assertion |
| L6–L8 | Style differences; duplicate component; stale scroll focusability | Fixed; the content-change case of L8 has no dedicated test |
| L9 | Raw error logged to the console | **Fixed in the closure:** `lib/error-reporting.ts` writes allowlisted reports only; ESLint forbids other console use; tests PASS |

Browser defects D1–D9 (dialog focus, short-height scrolling, record title overlap, accessible name, link target, busy text, label line height) and A1–A3 (duplicate landmarks, menus hiding the page, popup axe failures) are all fixed; see the [accessibility report](STAGE_03B_ACCESSIBILITY_REPORT.md#2-the-earlier-failures).

## 3. Closure reviews

| Finding | State |
|---|---|
| Native select showed another option for an unknown value (Medium) | Fixed with tests |
| Refusals (4xx) reported by query caches (Low) | Fixed with tests |
| Options looked disabled while the placeholder showed (Medium) | Fixed; checked in a visible window |
| Disabled search field stretched (Medium) | Fixed; checked in a visible window |
| 4xx responses without the API envelope silently dropped (Medium, review 4) | Fixed: `INVALID_RESPONSE` is reported |
| Unknown value with a placeholder styled as a real selection (Low) | Fixed: one `data-placeholder` option |
| Refusal tests covered one cache and two statuses (Low) | Fixed: both caches; 0, 400, 409, 499, 500, unreadable 404 |
| Stale Radix Select documentation and comments (Low) | Fixed |

Found by the visual measurement, not by a review: sortable headers 42.5px against 40.5px after the line-height change. Fixed; measurement matches. No automated test guards this height.

## 4. Open Low items

Not accepted individually; each has an assigned stage in the [final closure](STAGE_03B_FINAL_CLOSURE.md#5-remaining-limitations-and-where-they-belong).

| Item | Effect |
|---|---|
| A route render error can be reported twice (`react-caught`, `route`); a rejected mutation inside a form possibly twice | Duplicate safe reports; no data exposure |
| A TanStack development-only console message can include a query key | Cannot be intercepted; keep personal data out of query keys |
| Enveloped 4xx codes that indicate a client bug (`ROUTE_NOT_FOUND`, `MALFORMED_REQUEST`, `IDEMPOTENCY_KEY_REQUIRED`, `CSRF_REJECTED`) are not reported by the query caches | Design choice; revisit in Stage 04 |
| `SelectField` keeps an unknown value while the control shows nothing | A schema that depends on membership must check it; the server must reject |
| Radix tooltip may not reopen within about 40ms | Cosmetic |
| Sort control over empty and error states; weaker scroll cue in the short error dialog | Design |

## 5. Test changes

No assertion was removed or relaxed and no axe rule disabled. Earlier timing fixes: a longer debounce in the pending-search test, waiting for the toast animation, human-paced tooltip key presses, and waiting for the page after the address changes. The refusal test was replaced by a broader parametrized set.

## 6. Not covered

The reviews did not run code. Licences, server code, screen readers, and other browsers were outside them.
