# 02 — Entity Relationships

```mermaid
erDiagram
    CUSTOMER ||--o{ ACCOUNT : owns
    EMPLOYEE ||--o{ CUSTOMER : creates
    EMPLOYEE ||--o{ ACCOUNT : opens
    EMPLOYEE ||--o{ TRANSACTION : performs
    ACCOUNT |o--o{ TRANSACTION : "is source of"
    ACCOUNT |o--o{ TRANSACTION : "is destination of"
    ROLE ||--o{ EMPLOYEE : "is assigned to"
    ROLE }o--o{ PERMISSION : grants
    EMPLOYEE ||--o{ SESSION : "signs in with"
    EMPLOYEE |o--o{ AUDIT_LOG : "acts in"
    EMPLOYEE |o--o{ SETTINGS : "last updates"

    CUSTOMER {
        objectId _id PK
        string customerNumber UK
        string nationalId UK
        string status
    }
    ACCOUNT {
        objectId _id PK
        string accountNumber UK
        objectId customerId FK
        long balanceMinor
        string status
    }
    TRANSACTION {
        objectId _id PK
        string transactionNumber UK
        string type
        objectId sourceAccountId FK
        objectId destinationAccountId FK
        long amountMinor
        objectId performedBy FK
        string idempotencyKey
    }
    EMPLOYEE {
        objectId _id PK
        string employeeNumber UK
        string email UK
        objectId roleId FK
        string status
    }
    ROLE {
        objectId _id PK
        string name UK
        string systemKey UK
        array permissionIds FK
    }
    PERMISSION {
        objectId _id PK
        string key UK
    }
    SESSION {
        objectId _id PK
        objectId employeeId FK
        date expiresAt
    }
    AUDIT_LOG {
        objectId _id PK
        objectId employeeId FK
        string entityType
        objectId entityId
    }
    SETTINGS {
        string _id PK
        objectId updatedBy FK
    }
```

`transactions.idempotencyKey` is unique together with `performedBy`.

## Referential integrity

MongoDB does not enforce references; a Mongoose `ref` only enables population. The rules below are obligations of the services that write the data.

| Reference | Required check, inside the writing transaction | Stage |
|---|---|---|
| `accounts.customerId` | Customer exists and is active (`touchActiveCustomer`) | 07 |
| `transactions.sourceAccountId`, `destinationAccountId` | Account exists and is active (conditional balance write) | 08 |
| `transactions.balanceSnapshots.accountId` | Same accounts as above; the validator compares the identifiers within the document | 08 |
| `employees.roleId` | Role exists (`touchRole`) | 05 |
| `roles.permissionIds` | Permissions exist; the seed verifies this | 02, 05 |
| `sessions.employeeId` | Employee exists and is active | 04 |
| `auditLogs.employeeId`, `entityId` | Written with the audited change | 04 onwards |
| `createdBy`, `openedBy`, `performedBy`, `updatedBy` | The authenticated employee | With each feature |

No deletion cascades. Customers, accounts, transactions, and employees are never hard-deleted by the application: the runtime database user has no `remove` privilege on them. `auditLogs` and `transactions` can be neither changed nor removed by it. The runtime user may remove roles (Stage 05 must refuse that for the protected role and for assigned roles). It has no `remove` privilege on sessions: expired sessions are removed by the TTL index.
