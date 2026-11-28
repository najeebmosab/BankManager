# Financial flows

Status: design visually **APPROVED** on 2026-11-28; resolution behaviour follows the rules amended that day ([05 §7](../../specifications/05_UI_UX_SPECIFICATION.md#7-financial-review-flow), [09 §5–6](../../specifications/09_BUSINESS_RULES.md#5-financial-operations)). Wording of financial steps (D-08) and the replacement rule (D-12) await the owner. Screens: `TXN-D1`, `TXN-D2`, `TXN-D3`, `TXN-03`.

## States

| From | Event | To | Key |
|---|---|---|---|
| Details | Valid, Review | Review | Created for this payload |
| Review | Back, then change | Details | Discarded |
| Review | Confirm | Sending | Stored with payload and employee ID before the request |
| Sending | 201 | Receipt | Removed |
| Sending | Business error, no earlier unresolved attempt | Details with message | Discarded; a new one on the next confirmation |
| Sending | Network error, timeout, 5xx, unknown outcome | Outcome not confirmed | Kept |
| Sending | Back, reload, or leaving the page | Outcome not confirmed | Kept |
| Not confirmed | Retry safely | Sending (same key) | Kept |
| Not confirmed | Retry returns any error | Not confirmed | Kept |
| Not confirmed | Transaction returned with `Idempotent-Replayed: true` | Receipt, "original result" | Removed |
| Not confirmed | Transaction returned without that header | Receipt, "performed by this retry" | Removed |
| Not confirmed | History viewed, with or without a similar record | Not confirmed | Kept |
| Not confirmed | Tab closed, or session storage lost | Still unconfirmed; the prototype no longer shows it | Lost by the prototype; production requirement below |
| Not confirmed | Any waiting time | Not confirmed; guidance escalates after 2 minutes | Kept |

## Presentation rules

1. Amounts: typed text parsed to integer agorot; shown as `₪1,250.00` with "ILS" in words in the review.
2. Review shows operation, accounts, owner names when permitted, amount, currency, description. No predicted balance.
3. Confirm button: verb and amount ("Transfer ₪1,250.00"); it never has initial focus.
4. Sending: one busy button, nothing else to press, Escape ignored.
5. Rejections say that no money moved. Messages reveal no balance or ownership detail.
6. Unknown: amber, never red; "may or may not have been completed"; no wording such as "failed". The rule covers the outcome message and its surface; a button that destroys something, keeps the destructive style. The warning that closing the browser tab loses this record of the request, and does not cancel the operation, is in the message at the top.
7. While an entry is unresolved, every application page shows a persistent warning with a route to recovery (approved placement, D-07; the access rule of the recovery page awaits the owner).
8. While an entry is unresolved, a new financial dialog warns and requires the acknowledgement that it is a separate operation. The same operation with the same accounts and amount cannot be confirmed (**PROPOSED**, D-12; OI-24 forbids a replacement operation).
9. Recovery needs authentication only (proposed access rule, D-07). Retry needs the operation permission. History needs `transactions.view` and is information only (Q-11).
10. A retry is not a lookup: if the first attempt was not recorded, the retry performs the operation now. The unknown dialog and the recovery page say so before the retry (Q-12).
11. No resolution message says that nothing was sent, that the operation failed, or that no money moved.
12. Entry points: transaction list, account details (account preselected), dashboard quick actions.
13. A new entry is empty. Only an account passed as context is preselected; amount, other account, and description are typed by the employee. Back from the review keeps the entry.
14. The account picker shows its matches without scrolling inside itself, and a search never hides the selected account. Production shows a limited number of matches and asks to narrow the search.
15. A receipt, and the transaction it opens, show the same number, accounts, amount, and time.
16. There is no abandon, discard, or mark-as-completed action while the outcome is unknown (BR-IDM-07, BR-IDM-08). Elapsed time, history with or without a similar record, errors, reloads, tab closure, sign-out, and session interruption never release the key or authorize a replacement.
17. Once an operation is confirmed, no navigation or reload returns to an unsent review of it. The result is shown, or the outcome stays unconfirmed (BR-IDM-01, [05 §7](../../specifications/05_UI_UX_SPECIFICATION.md#7-financial-review-flow)).
18. Every unresolved entry blocks its own replacement and is resolved on its own. Returning from the history opens the entry that was being resolved. Going back to a resolved entry shows it as resolved and opens no other entry. A receipt is shown only for the request it belongs to, and opening an address never resolves an entry. A reload keeps every entry whose request was sent, with its block, from the tab-session store. In the prototype, states opened by their address show example entries that are not stored.
19. A key conflict never invites a new operation: the employee first finds out what was recorded. On a retry it releases nothing (BR-IDM-07).
20. History never resolves a request: the API returns no idempotency key, so no record can be proven to belong to it. Only a transaction returned by the server for the same key does (D-13).

## Prototype behaviour and production guarantees

| Subject | Prototype (illustration only) | Production requirement for Stage 08 |
|---|---|---|
| Server answers | Simulated; a retry always returns the transaction | Real idempotent execution and replay (BR-IDM-01 to 06) |
| Where the unresolved entry lives | Browser tab session, one browser | The original identity survives tab closure, sign-out, and another device |
| Replacement block | Same operation, accounts, and amount, in this tab only | No screen of the product offers a replacement while the original is unresolved |
| Proof that nothing happened | None, and none is claimed | Only an authoritative server answer that the key can never execute |
| Employee binding | **Not modelled**: switching the Studio role in one tab still shows the entry | The entry belongs to one employee and is never shown to or submitted by another |
| Storage failure | Ignored; unreadable storage is treated as empty | The request is not sent unless the durable write is confirmed; unreadable data is reported, never discarded silently |
| Mechanism | None | **Not in the approved architecture**: [ADR-014](../../decisions/ADR-014-server-side-financial-recovery.md) is PROPOSED and needs the owner |

Nothing in the prototype is evidence of a production financial guarantee.
