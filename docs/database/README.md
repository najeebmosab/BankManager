# Database Documentation

Status: describes the **implemented** database foundation of Stage 02, extended in Stage 08 by the tenth collection `financialOperations` ([ADR-014](../decisions/ADR-014-server-side-financial-recovery.md) B+, 2026-12-04) (MongoDB 8.0.38, Mongoose 9.13.1). The specifications remain authoritative for requirements and design: [08 Database Design](../specifications/08_DATABASE_DESIGN.md), [09 Business Rules](../specifications/09_BUSINESS_RULES.md), [11 Security](../specifications/11_SECURITY_ARCHITECTURE.md), and [ADR-011](../decisions/ADR-011-mongodb-environment-selection.md). If a page here disagrees with a specification or with the code, report it.

| Document | Content |
|---|---|
| [01 Architecture](01_DATABASE_ARCHITECTURE.md) | Layers, files, connection lifecycle |
| [02 Entity relationships](02_ENTITY_RELATIONSHIP_DIAGRAM.md) | Diagram and referential rules |
| [03 Collection schemas](03_COLLECTION_SCHEMAS.md) | Fields, types, defaults, validators |
| [04 Index catalog](04_INDEX_CATALOG.md) | Every index |
| [05 Constraints](05_DATABASE_CONSTRAINTS.md) | What each layer does and does not guarantee |
| [06 Transactions and concurrency](06_TRANSACTION_AND_CONCURRENCY.md) | Retry limits, coordination writes, idempotency |
| [07 Security](07_DATABASE_SECURITY.md) | Authentication, privileges, sensitive data |
| [08 Seed and bootstrap](08_SEED_DATA_AND_BOOTSTRAP.md) | Reference data and permission matrix |
| [09 Local setup](09_LOCAL_DATABASE_SETUP.md) | Install, commands, troubleshooting |
| [10 Testing](10_DATABASE_TESTING.md) | Test isolation and traceability |

## Not part of this foundation

The banking services of Stages 05 to 08 (administration, customers, accounts, money movements and recovery) are built on this foundation; their guarantees are proven by their own database tests (`server/src/tests/database/`). Stage 04 added authentication, authorization checks, the audit writer, and the [development administrator seed](08_SEED_DATA_AND_BOOTSTRAP.md#development-administrator) on top of this foundation, without a schema or index change. Deposits, withdrawals, transfers, account closing, role administration, and idempotent request recovery belong to later [stages](../specifications/12_DEVELOPMENT_PLAN.md). The primitives here are building blocks and prove nothing about those future services.
