# User journeys

Status: journeys document the approved scope and design (2026-11-28); undecided items are in the [approval status](../DESIGN_APPROVAL_STATUS.md). Roles follow the [permission matrix](../../specifications/03_REQUIREMENTS_AND_SCOPE.md#52-default-role-matrix). Each journey can be followed in the Design Studio by selecting the role.

| ID | Journey | Role | Path | Decision points and recovery |
|---|---|---|---|---|
| J-01 | Activate and sign in | New employee | AUTH-04, AUTH-01, landing page | Expired link: request another (AUTH-02) |
| J-02 | Forgot password | Any | AUTH-01, AUTH-02, AUTH-03, AUTH-01 | Same neutral answer whether the account exists |
| J-03 | Session expires | Any | any page, AUTH-05, AUTH-01, intended page | No refresh loop; unresolved operations are kept |
| J-04 | Cash deposit | Teller | CUS-01, ACC-02, TXN-D1, review, receipt | Frozen account, inactive customer, limit |
| J-05 | Withdrawal | Teller | ACC-02, TXN-D2, review, receipt | Insufficient funds; unknown outcome leads to J-07 |
| J-06 | Internal transfer | Teller | TXN-01, TXN-D3, review, receipt | Same account; balance limit |
| J-07 | Unknown outcome | Teller | TXN-D2 unknown, retry, or history and TXN-03 | Never a replacement of the unresolved operation (D-12); a retry says whether it performed the operation |
| J-08 | Onboard a customer | CSO | CUS-01, CUS-D1, CUS-02, ACC-D1, ACC-02 | Duplicate national ID; the CSO cannot deposit |
| J-09 | Suspend and reactivate | CSO | CUS-02, CUS-D3, CUS-D4 | Suspension does not change accounts |
| J-10 | Deactivate a customer | CSO or Manager | CUS-02, ACC-D4 per account, CUS-D5 | Open accounts block; frozen must be unfrozen; a non-zero balance needs a teller or manager to move the money |
| J-11 | Add an employee | Administrator | EMP-01, EMP-D1, EMP-02 | Needs create and assign-role; the Manager has no entry point |
| J-12 | Change a role | Administrator | ROL-01, ROL-D2, EMP-D3 | Escalation, protected role, last administrator |
| J-13 | Review activity | Auditor | AUD-01, AUD-02 | Read-only; redacted values |
| J-14 | Period report | Manager | RPT-01, range, RPT-02 to RPT-04 | Range over 366 days; aggregate out of range |
| J-15 | Correct a mistake | Teller or Manager | TXN-02, new compensating operation with a description | No edit or reverse action exists |
| J-16 | Rename the bank | Administrator | SET-01 | Unsaved changes protection |

```mermaid
flowchart LR
  A[Find account] --> B[Enter amount and description] --> C{Review name, account, amount}
  C -- Back --> B
  C -- Confirm once --> D[Sending]
  D -- Result --> E[Receipt]
  D -- No answer --> F[Outcome not confirmed]
  F -- Same request --> D
  F -- Same request returns the transaction --> E
  F -- History viewed, or waiting --> F
```
