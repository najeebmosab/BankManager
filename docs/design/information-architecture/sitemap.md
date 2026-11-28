# Sitemap

Status: routes **APPROVED** ([05 §2–3](../../specifications/05_UI_UX_SPECIFICATION.md#2-navigation)); placement of dialogs **APPROVED** with the visual design (D-09); subview addresses **PROPOSED** (D-10).

```mermaid
flowchart TD
  subgraph Public
    L["/login<br>AUTH-01"] --> F["/forgot-password<br>AUTH-02"]
    R["/reset-password<br>AUTH-03 reset, AUTH-04 activation"]
  end
  L --> H{{"First permitted page"}}
  subgraph Workspace
    O["/ Overview<br>DSH-01"]
    C["/customers<br>CUS-01"] --> CP["/customers/:id<br>CUS-02 to CUS-05"]
    A["/accounts<br>ACC-01"] --> AD["/accounts/:id<br>ACC-02, ACC-03"]
    T["/transactions<br>TXN-01"] --> TD["Details and operation dialogs<br>TXN-02, D1 to D3"]
    T --> TU["Unresolved recovery<br>TXN-03"]
  end
  subgraph Administration
    E["/employees<br>EMP-01, EMP-02"]
    RO["/roles<br>ROL-01 to ROL-03"]
  end
  subgraph System
    RP["/reports<br>RPT-01 to RPT-04"]
    AU["/audit-logs<br>AUD-01, AUD-02"]
    S["/settings<br>SET-01"]
  end
  H --> O
  M["User menu"] --> P["/profile<br>PRF-01, PRF-02"]
  X["/403 and unmatched<br>SYS-403, SYS-404"]
```

| Route | Screens | Permission | Parent |
|---|---|---|---|
| `/login` | AUTH-01, AUTH-05 | public | — |
| `/forgot-password` | AUTH-02 | public | Sign in |
| `/reset-password` | AUTH-03, AUTH-04 | public with token | — |
| `/` | DSH-01 | `dashboard.view` | — |
| `/customers` | CUS-01 | `customers.view` | — |
| `/customers/:id` | CUS-02 to CUS-05 | `customers.view` plus the section permission | Customers |
| `/accounts` | ACC-01 | `accounts.view` | — |
| `/accounts/:id` | ACC-02 to ACC-04 | `accounts.view` | Accounts |
| `/transactions` | TXN-01, TXN-02, TXN-D1 to TXN-D3 | `transactions.view`; operations add their key and `accounts.view` | — |
| Recovery of an unresolved operation | TXN-03 | Authentication; each action needs its own permission (D-07) | — |
| `/employees` | EMP-01, EMP-02, EMP dialogs | `employees.view` | — |
| `/roles` | ROL-01 to ROL-03, ROL dialogs | `roles.view` | — |
| `/reports` | RPT-01 to RPT-04 | `reports.view` | — |
| `/audit-logs` | AUD-01, AUD-02 | `auditLogs.view` | — |
| `/settings` | SET-01 | `settings.manage` | — |
| `/profile` | PRF-01, PRF-02 | any active employee | User menu |
| `/403`, unmatched | SYS-403, SYS-404 | — | — |

Addresses of tabs and subviews inside `/customers/:id`, `/accounts/:id`, `/reports`, and `/roles` (for example `?section=accounts`) are to be fixed during implementation; they add no route to the approved inventory.
