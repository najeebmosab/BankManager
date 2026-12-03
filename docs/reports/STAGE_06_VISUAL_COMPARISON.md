# Stage 06 — visual comparison (gate G2)

Date: 2026-12-03. Captures from `tests/e2e/customers-visual.spec.ts` on the real API, database, and client, with synthetic data only, in `test-results/stage06-captures/` (not committed). Compared with the approved references in `docs/design/screenshots/CUS-*` and the page specifications. Automated checks are not a WCAG claim.

## 1. Method

- Every Stage 06 screen and dialog in its default state at 1440×900, 820×1180, 768×1024, and 390×844, plus these states: CUS-01 no-results, CUS-02 suspended, inactive, and not-found, CUS-D1 validation errors, CUS-D2 duplicate national ID, CUS-D5 blocked; the profile with two 50-character names and the list at 320×640.
- Other states (loading, error, updating, submitting, concurrent, outcome-unknown, outcome-checked, invalid-transition) are verified by the component tests only (`client/src/features/customers/*.test.tsx`), not captured or scanned in a browser (G3-QA-1, PARTIAL).
- axe with every rule enabled. AAA, experimental, and deprecated results are recorded but do not fail.
- Page overflow is measured on every capture.
- The keyboard paths are tested separately: open and close the add dialog, the row menu, and a status dialog from the row menu, with focus returning to the opener.

## 2. Results

| Check | Result |
|---|---|
| Captures | 35 (11 screens or states × 3 widths, plus 2 at 320 px) |
| axe blocking violations | 0 |
| axe advisory | `color-contrast-enhanced` (AAA) on every capture, inherited from the approved tokens; the same as in Stage 05 |
| Page overflow | 0 on every capture |
| Keyboard | PASS |

## 3. Comparison with the references

| Screen | Reference | Result |
|---|---|---|
| CUS-01 list | `CUS-01/default-1440`, `default-390` | Matches: header and action, filter bar, columns (name with number, masked national ID, phone, status badge, created), row menu, pagination with server totals |
| CUS-02 profile | `CUS-02/default`, `suspended`, `inactive`, `not-found`, `long-content` | Matches: back link, name, number and badge, actions, banners, personal information and record cards, wrapping of long names at 320 px |
| CUS-D1 add | `CUS-D1/default-1440` | Matches: two columns, helper texts, full-width address, footer |
| CUS-D2 edit | `CUS-D2/default-1440` | Matches, prefilled from the record |
| CUS-D3, D4 | `CUS-D3/default`, `CUS-D4/default` | Match |
| CUS-D5 | `CUS-D5/default`, `blocked-open-accounts` | Default matches. The blocked view differs only by the accepted S6-01 deviation (below). The order of its customer summary and warning was corrected to match the reference during G2 |

## 4. Deviations

**Owner decision (2026-12-03):** V-01 to V-07 are **accepted as implemented**. No cosmetic change follows. After this decision, the only UI change is in CUS-D2 for P6-03: the stale-edit notice ("Someone else changed this customer", with the fields changed on both sides and their newer values) and the "Save after review" label. They use the existing `OutcomeNotice` component and token utilities; they were checked by component tests, not by a new browser capture.

| ID | Deviation | Status |
|---|---|---|
| S6-01 | The profile shows only the "Personal information" tab. The CUS-D5 blocked view has no open-account list and no "View accounts" button, and it sends no account request (Stage 07) | Accepted by the owner |
| S6-05 | The breadcrumb reads "Customers / Customer profile", not the customer's name | Accepted by the owner |
| V-01 | The list masks the national ID with `*` (the API value, 10 §2); the prototype draws `•` | Minor; the contract value is displayed as is |
| V-02 | The filter row and the profile tabs sit about 8 to 16 px lower than in the reference (the shared filter labels and the tab spacing of the Stage 03B components) | Minor; shared approved components unchanged |
| V-03 | The sidebar shows only the sections the synthetic test role may open. The prototype shows an administrator | Not a deviation: permission-aware navigation |
| V-04 | "Save changes" with no change shows a warning inside the form (the Stage 05 employee pattern), not an information toast | Minor; recorded for the owner |
| V-06 | CUS-D1 to D5 `outcome-checked`: a matching record is not reported as this request's success (I-09): D1 keeps the dialog open with the found customer; D2 to D5 close with a neutral information toast | Required by the owner's unknown-outcome rules; recorded |
| V-07 | CUS-02 suspended banner: the sentence "To deactivate, reactivate the customer first" is shown only to an actor who may change the status | Minor; recorded |
| V-05 | After an unknown outcome in CUS-D1, the fields stay locked until "Send again" or Cancel. The prototype's `outcome-checked` state was editable. Locking keeps the national-ID uniqueness argument for a safe resend true | Stricter; recorded for the owner |
