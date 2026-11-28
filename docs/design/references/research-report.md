# Stage 03 — UX Research and Information Architecture Report

Access date for all sources: 2026-11-27. Source IDs (S01, F01) refer to [sources.md](sources.md). Visual companion: [visual-moodboard.html](visual-moodboard.html).

Status: historical design input (written before the 2026-11-28 approval; the [approval status](../DESIGN_APPROVAL_STATUS.md) supersedes its **PROPOSED** marks). Design input only. Nothing here changes an approved specification. Items marked **PROPOSED** need owner confirmation before implementation. The identity (Premium Hybrid, Midnight Indigo) and the scope in [04](../../specifications/04_DESIGN_SYSTEM.md) and [05](../../specifications/05_UI_UX_SPECIFICATION.md) are treated as fixed.

## 1. Method

- Read specifications 04 and 05, then searched and fetched public guidance on the Stage 03 topics.
- Preference order: W3C, official design systems and product documentation, Nielsen Norman Group, MDN, then vendor pages.
- Each finding is separated into **Verified** (taken from a page that was fetched, with its source ID), **Search only** (seen in a search result excerpt, page not read), and **Prior knowledge / judgment** (not verified in this research).
- **Decision** states what the finding supports for BankManager.

## 2. Limits

- Pages were read through a fetch tool that converts them to text and returns a model-written extraction. Wording and nuance may be lost; re-open a source before quoting it or relying on it for conformance.
- Long pages were truncated. WCAG 2.2 was read for the first 200,000 of about 269,700 characters; the two MDN pages on `font-variant-numeric` and `prefers-reduced-motion` were read for the first 100,000 characters.
- No product interface was inspected. The Linear source is a design article and the Mercury source is a marketing page; neither is evidence of how those interfaces behave. No screenshots were captured or stored.
- Apple HIG, Material window size classes, SAP Fiori currency, and the legacy Polaris data visualization address did not load (F01–F04).
- No user research, usability test, browser rendering check, screen reader test, or contrast re-measurement was performed. Contrast figures are those recorded in specification 04 §2.
- Several sources address public services, commerce, or payment APIs, not internal banking tools. Transfer to this product is a judgment.

## 3. Findings and decisions

### 3.1 Application shell and navigation

**Verified**

- Hidden navigation reduced use and discoverability on both desktop and mobile, with a larger penalty on desktop; the authors advise visible navigation on desktop and accept partial hiding on mobile when there are more than four top-level items (S22).
- Linear describes reducing chrome noise, aligning sidebar icons and labels precisely, expressing surface elevation through the color system, and limiting accent color for a calmer result (S28).
- A common sidebar implementation offers off-canvas and icon-collapse modes, sticky header and footer around a scrolling middle, and a sheet on mobile (S30).

**Decision**

- Desktop (≥1024px): full 248px sidebar, always visible, with the three groups from 05 §2. Do not offer a hidden-by-default desktop menu.
- Tablet: 72px icon sidebar; every item keeps an accessible name and a tooltip, and the user can expand it.
- Mobile: drawer (there are up to nine items). Show the current page title in the header, and keep dashboard quick actions and in-page links so key tasks do not depend on opening the drawer.
- Align all 20px icons on one axis and labels on a second. Active item: `--sidebar-accent` indicator, a background change, and `aria-current="page"` (the last point is prior knowledge), so state is not color alone.
- The shadcn width default (16rem) and keyboard shortcut are not adopted; 04 sets the width and no shortcut is specified.

### 3.2 Dashboard composition

**Verified**

- Length and 2D position are read most accurately; bar and line charts are preferred. Pie, donut, gauge, treemap, and 3D forms are weak for comparison, and color should not encode magnitude. A dashboard should communicate its critical information on one screen (S21).
- Mercury's public page presents available funds and money movement as one overview (S29, marketing claim).

**Decision**

- Order: stat cards, activity chart, recent transactions, quick actions (05 §4). On desktop, aim for the stat cards and the top of the chart to be visible without scrolling.
- Stat card: muted label, large tabular value, optional period caption. No decorative sparkline or trend arrow (not specified).
- Total customer balances is the visual lead through position and size, not a new color.
- Unauthorized cards are removed and the grid reflows; leave no placeholder (05 §4, BR-RPT-05).

### 3.3 Data density

**Verified**

- Carbon offers row heights of 24, 32, 40 (default), 48, and 64px, keeps header height matched to rows, and uses the tallest only for two-line content (S16).
- Linear aimed for denser navigation with clearer hierarchy (S28).

**Decision (PROPOSED)**

- One density only: 44–48px rows on desktop with 14px body text; 64px only for two-line rows such as name plus number. No user density switch (that would be a new feature).
- Controls and row actions are at least 24×24px (S01); 40px or more for primary touch controls on mobile is a judgment above the minimum.

### 3.4 Typography and tabular numerals

**Verified**

- `tabular-nums` gives digits equal width; `slashed-zero` helps distinguish zero from the letter O. The effect depends on the font providing the OpenType feature, and fails silently otherwise (S25).
- Linear uses a display cut of Inter for headings and regular Inter for body (S28).

**Search only**

- Currency symbols should be designed to align with tabular figures (S34); Shopify's number component applies tabular numerals, while symbols and letters keep their own widths (S35).

**Decision**

- Apply `tabular-nums` through one shared amount style and one identifier style: amounts, balances, account and transaction numbers, table figures, dates in tables.
- Consider `slashed-zero` for account and customer numbers only (**PROPOSED**).
- Stage 03 must confirm that the self-hosted Inter files keep the `tnum` feature after any subsetting and include the shekel sign. Not verified here.
- Keep one Inter family; a separate display cut is not requested.

### 3.5 Financial amount formatting

**Verified**

- `Intl.NumberFormat.prototype.format` accepts a string and uses its exact decimal value; older engines converted to Number. Output may contain non-breaking spaces or bidirectional characters and varies by implementation (S27).
- Numbers being compared in columns should be right-aligned, including their headers (S11).

**Search only**

- Negative amount conventions differ (leading minus or accounting parentheses) by locale and system (S36).

**Prior knowledge / judgment**

- Build an exact decimal string from integer agorot by string or integer operations and pass it to the formatter; do not divide into floating point. Check TypeScript typings and target browser support before relying on string input.
- Proposed display: `₪1,250.00`, always two decimals, `en-IL` locale (**PROPOSED**; verify rendered output).

**Decision**

- One `formatAmount` path for tables, cards, review, and success states.
- Right-align amount cells and headers.
- Never abbreviate (no "1.2K") or truncate an amount; let it wrap to its own line on narrow screens.
- Show direction with a word or sign plus icon (for example "Withdrawal"); do not rely on red and green. Whether a signed amount appears in account history is **PROPOSED** and must follow the data in specification 10.
- No count-up animation in review, submitting, unknown, or success states (04 §9). For dashboard number animation, expose the final value to assistive technology (judgment).

### 3.6 Data tables

**Verified**

- First column should be a human-readable identifier; order columns by importance; keep headers visible; help the eye follow rows with borders, striping, or hover; make active filters obvious (S19).
- Use a native `table`, label it, and set `aria-sort` on the sorted header; use the grid pattern only for interactive grids (S04).
- Sort arrows can show on hover for unsorted columns and persist for the sorted column; pagination sits below the table (S16).
- Captions help users find and understand tables; header cells need `scope` (S11).
- Reflow at 320px exempts content that needs two-dimensional layout, including data tables, but not the rest of the page (S01).
- NN/g prefers non-modal side panels to modals for deep editing, because users often need surrounding records (S19).

**Decision**

- Native table with a visible or visually hidden caption; header sort control is a button; `aria-sort` on the active column.
- Define priority columns per table. Below 768px show identifier, amount or status, and one context field; the rest is reachable on the record page or details dialog. If a table still scrolls, only its container scrolls, with a visible cue and keyboard access.
- Keep the identifier first. The specified columns put number before name for customers and employees; keep that order and give the name the strongest weight (judgment).
- Sticky header on long tables, without hiding focused rows (S01, 2.4.11).
- At most one visible row action plus an overflow menu.
- Keep Modal First (05 §6). To answer the context concern in S19, edit dialogs show the record's name and number in the header, and complex information stays on pages. No side panel is proposed.
- Bulk selection, column hiding, and reordering are not in scope.

### 3.7 Filters and search

**Verified**

- Interactive filtering suits exploratory use and fast results; batch filtering suits multi-criteria use or slow responses, and NN/g leans to batch when intent is unclear. For interactive filtering it advises dimming results with a progress indicator and not moving the user's scroll position (S24).

**Search only**

- DWP research reportedly favors batch filtering (S37).

**Decision**

- Keep the specified model: debounced search (about 300ms), URL state, return to page 1, previous rows marked as updating (05 §5). This matches the dimming advice. Add a text "Updating" indicator so the state is not visual only.
- Show applied filters and a "Clear filters" control; announce the result count through a polite status region (S05).
- Do not move focus or scroll when results change.
- Date ranges: query only when both dates are valid; show the Asia/Jerusalem label next to report ranges. Whether date ranges need an Apply button is an open design question (**PROPOSED**).
- Customer search text stays out of the URL (05 §5).

### 3.8 Forms

**Verified**

- Validate when the user tries to continue, not on blur or while typing, unless research supports inline checks (S10).
- GOV.UK shows an error summary linked to fields and moves focus to it, with the same wording inline (S09).
- Disabled buttons are discouraged because they are low contrast and confusing; double-submit prevention must also exist on the server (S12).
- Do not ask users to re-enter information already given in the same process (3.3.7); do not require a memory or puzzle test at login without an alternative or assisting mechanism (3.3.8) (S01).

**Decision**

- Validate on submit; after the first failed submit, clear an error as the field becomes valid (judgment).
- Follow 05 §8: inline linked messages and focus on the first invalid field. The GOV.UK summary-first pattern is not adopted; for the 800px dialogs a short summary could be added later only with approval.
- Keep submit enabled for invalid forms; disable it only while submitting, with a loading label. Where an action is unavailable by rule, show the reason in text (04 §7).
- Login and password fields allow paste and password managers, with correct `autocomplete` values (technique detail is prior knowledge).
- Amount field: text input with decimal keypad hint, a visible "ILS" affix, no live reformatting that moves the caret (prior knowledge).

### 3.9 Modal dialogs

**Verified**

- Focus moves in on open, is trapped, and returns to the trigger; provide a visible close control; label with the visible title. For irreversible actions such as completing a financial transaction, consider initial focus on the least destructive control. For long content, focus the start so it is not scrolled away (S02).
- `alertdialog` is for interruptions needing a response, with title and message associated (S03).
- Radix traps focus, closes on Escape, returns focus, and exposes handlers for dismissal events and initial focus (S31).
- Confirm only consequential actions, name the consequence and the object, and label buttons with outcomes (S20).

**Decision**

- Confirmations (status change, freeze, unfreeze, close, deactivate, delete role) use alert dialog semantics, name the record, state the effect, and label buttons by outcome, for example "Freeze account" / "Keep account active". Initial focus on the safe choice.
- While submitting, intercept Escape and outside interaction (05 §6) and keep a visible, announced progress state.
- Dialog widths 400, 560, 800px (04 §6); on mobile fit the viewport with a scrolling body and fixed footer that never covers the focused field.
- "Don't ask again" and type-to-confirm (S20) are not adopted: neither is specified.

### 3.10 Review before submit

**Verified**

- Financial submissions need at least one of reversal, error checking with correction, or review and confirmation (3.3.4) (S01).
- A check-answers step shows entered data in sections, says the transaction is not complete until confirmed, offers change links, preserves values on return, and labels the submit button with the action (S08).
- Initial focus on the least destructive control applies to transaction completion (S02).

**Decision**

- Review step content exactly as 05 §7: operation, account numbers, permitted customer names, formatted amount, description (show "Not provided" when empty). No predicted balance.
- Visible line: "Nothing has been sent yet."
- Amount is the largest element; source and destination are stacked with explicit "From" and "To" labels, including on mobile.
- Primary button states action and amount, for example "Confirm transfer of ₪1,250.00" (**PROPOSED** wording).
- "Back" keeps all entries; initial focus on the review heading or "Back", never on Confirm.

### 3.11 Unknown or pending outcome and idempotency

**Verified**

- Idempotency keys allow safe retry after connection errors; a changed payload under the same key is rejected; a server may replay a saved result (S13).
- After a lost connection or 500 the outcome is indeterminate; retry the same key and parameters, do not start a new key until the original is reconciled; some 4xx responses, such as a concurrent-request conflict, do not justify a new key (S14).
- Another payment vendor advises not recommending a new payment while status is unknown, due to duplicate risk (S15).

**Important difference**

- Stripe's replay of `500` responses and its retention window are specific to Stripe. BankManager stores only successful operations, permanently (BR-IDM-03), and 05 §7 governs the client. Do not copy Stripe's timings or caching behavior.

**Decision**

- Unknown is a distinct state with warning icon and the title "Outcome not confirmed" (**PROPOSED** wording). Never style or word it as success or failure.
- Content: what was attempted (amount, accounts), time of last attempt, that money may or may not have moved, and "Do not create this transaction again elsewhere".
- Actions in order: "Retry safely" (same key), "Check transaction history", then abandonment, available no sooner than 2 minutes after the last attempt (OI-24) and after the history check, behind an explicit confirmation. Explain the wait in text; announce availability once, not each second. **Superseded on 2026-11-28:** the design offers no abandonment while the outcome is unknown; see [financial flows](../interaction-specifications/financial-flows.md) and D-13.
- An error on retry keeps the unresolved state and adds the message and request ID (BR-IDM-07).
- Unresolved attempts restored after reload need a persistent, findable entry point in the shell for that employee only. Its placement is a design task; it must not introduce a notification feature.
- Submitting state: "Sending. Do not close this tab." with an announced status (S05).

### 3.12 Status communication

**Verified**

- Status messages must be programmatically determinable without moving focus (4.1.3) (S01); `role="status"` for success and state, `role="alert"` only for important, time-sensitive errors (S05).
- Combine color with icon or shape and a text label; use indicators with restraint; non-text parts need 3:1 (S18). Color alone is never sufficient (S01).
- Error messages say what happened and the next step, without guessing causes; warnings precede problems and errors follow them (S32).

**Decision**

- StatusBadge always has icon and text, with a distinct icon shape per tone; mapping follows 04 §6.
- Badge text uses `--text` or the proposed accessible variants; never `#059669` or `#D97706` as text.
- Toasts only for success and non-critical notices. Unknown, rejected, and blocking errors stay inline until resolved.
- Keep live regions mounted before text is inserted (prior knowledge).

### 3.13 Empty states

**Verified**

- Distinguish first-use, no-result after user action, and cannot-display cases; explain and give one clear next step; replace the empty structure (S17).
- Never show "no records" while loading; communicate status and offer a direct path to the task (S23).

**Decision**

- Four renderings: loading (skeleton), no data (explanation plus permitted primary action), filtered empty (name the condition, "Clear filters"), error (ErrorState). Permission-hidden sections are omitted, not shown as empty (05 §4).
- No third-party or decorative illustrations; a Lucide icon at most. No sample-data or onboarding flow (not specified).

### 3.14 Error recovery

**Verified**

- Lead with the most likely fix, avoid blame and technical detail, use specific action verbs (S32).
- Error wording should be the same wherever the same error appears on a page (S09).

**Decision**

- ErrorState: plain title, one or two sentences, "Try again", request ID in selectable text.
- Business rejections explain the rule and keep entered values. Login errors stay generic (05 §4).
- For `TRANSACTION_OUTCOME_UNKNOWN` on non-financial saves, say "Checking whether your change was saved", refetch, then offer resubmission (05 §8).

### 3.15 Mobile navigation and layout

**Verified**

- Partial hiding of navigation is a reasonable mobile tradeoff above four items (S22).
- Content must reflow at 320px; focused components must not be entirely hidden by author content (2.4.11); targets at least 24×24px with listed exceptions (S01).

**Decision**

- Drawer with focus trap, close button, Escape, focus return, and closing on navigation.
- Stack cards and filters in one column; page padding 16px.
- Add scroll padding so sticky headers and footers do not cover focus.

### 3.16 Responsive charts and chart accessibility

**Verified**

- Complex images need a short description and an equivalent long description, which can be a table available to everyone (S06).
- Prefer bar or line encodings; color is secondary (S21).

**Search only**

- Polaris guidance asks for accurate, clearly labelled charts answering one question each (S33).

**Decision**

- Activity chart: one question ("How much activity in the selected range?"), 7/30/90-day control, visible one-line summary, and a "View as table" disclosure with the same data.
- Series differ by pattern, marker, or direct label as well as color. Volume and balances never share an axis without distinct labels.
- Narrow screens: fewer axis labels, no horizontal page scroll, values available without hover (judgment).

### 3.17 Accessibility (WCAG 2.2 AA)

**Verified** (S01): WCAG 2.2 is a W3C Recommendation (12 December 2024 version read). Relevant criteria include 1.4.1, 1.4.10, 1.4.11, 2.4.11, 2.5.8, 3.3.4, 3.3.7, 3.3.8, 4.1.3. Animation from Interactions (2.3.3) is level AAA.

**Decision**

- Turn these criteria into a per-component checklist in Stage 03. Test keyboard, 320px, 200% zoom, and screen reader announcements during implementation; all are `NOT_TESTED` now.
- Muted `#64748B` fails on soft primary (04 §2.2); use `#475569` there. `#E5E7EB` is decorative only; controls need the control border.

### 3.18 Micro-interactions and reduced motion

**Verified**

- Non-essential interaction motion should be suppressible; `prefers-reduced-motion` is a sufficient technique (S07).
- The preference signals removing, reducing, or replacing non-essential motion, with scaling and panning as common triggers; subtle opacity changes can preserve feedback (S26).

**Decision**

- Use 04 §9 durations. Under reduced motion remove transforms, stagger, chart entrance, and number animation as specified; state changes appear immediately.
- Motion never blocks input; table updates are not animated; no celebratory effect on financial success.

## 4. Anti-patterns to avoid

| Anti-pattern | Why | Sources |
|---|---|---|
| Hidden desktop navigation | Lower discoverability and slower tasks | S22 |
| Pie, donut, gauge, or 3D charts for comparison | Hard to read accurately | S21 |
| Color as the only status or series cue | Fails 1.4.1 | S01, S18 |
| `#059669` or `#D97706` as text | Below 4.5:1 per 04 §2.2 | Spec 04 |
| Floating-point conversion or abbreviated amounts | Wrong or ambiguous money | S27, spec 05 |
| Animated or predicted balances in a financial flow | Could be read as real | Spec 04, 05 |
| Generic "Are you sure?" with Yes/No | Gives nothing to check | S20 |
| Confirming routine actions | Habituates click-through | S20 |
| Treating a timeout as failure, or offering a fresh submission | Duplicate transaction risk | S14, S15 |
| New idempotency key after an unresolved attempt | Duplicate transaction risk | S14, spec 05 |
| Toast as the only record of an unknown or failed outcome | Information disappears | Judgment |
| "No records" shown during loading | Misleads | S23 |
| Validation on blur or while typing by default | Interrupts entry | S10 |
| Unexplained disabled controls | Confusing, low contrast | S12 |
| Full-page horizontal scroll | Fails reflow | S01 |
| Chart without a text or table equivalent | Content unavailable | S06 |
| Copying a reference product's interface or branding | Prohibited by spec 04 | Spec 04 |

## 5. Open questions for the owner or design lead

1. Amount display format and locale (proposed `₪1,250.00`, `en-IL`).
2. Whether account history shows signed amounts.
3. Date range filtering: immediate when valid, or an Apply button.
4. Row density (proposed 44–48px).
5. Placement of the restored unresolved-transaction entry point (05 §7 requires the behavior; the visual location is not specified).
6. Wording of the review button and the unknown-outcome title.
7. Accessible color variants remain PROPOSED (OI-17).
