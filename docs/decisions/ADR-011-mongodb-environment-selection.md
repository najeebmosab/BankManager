# ADR-011 — MongoDB Environment Selection

- **Status:** APPROVED (Stage 02)
- **Related requirements:** NFR-DATA-02, NFR-QA-01

## Context
Stage 00A found no `mongod`, `mongosh`, or Docker and no MongoDB service. Financial operations and tests require transactions, which need a replica set. The development computer has 8 GB of memory.

## Decision
- MongoDB Community Server **8.0.38** from the official Windows ZIP, and the official `mongosh` ZIP, extracted into project-specific folders outside the repository. No Windows service, `PATH`, registry, Docker, WSL, or administrator change.
- Single-node replica set `rs0` with authentication and an internal key file, bound to `127.0.0.1`, on non-default ports.
- **Separate instances** for development (27117, `bankmanager_dev`) and test (27118, `bankmanager_test`) with separate data, secrets, and users; cache limited to 0.25 GB; started only when needed.
- Least-privilege runtime and maintenance users, distinct from the administrator; credentials generated locally and stored outside the repository.
- Mongoose **9.13.1** as the only new runtime dependency.
- CI uses the official container image pinned by version and digest, with throwaway credentials.

## Alternatives considered
- **MongoDB Atlas:** needs an external account, network access, and new remote credentials.
- **Docker:** not installed; excluded on this computer because of resources and system changes.
- **In-memory test server:** adds a dependency that downloads binaries and differs from the development setup.
- **Windows service installation:** needs administrator changes and runs permanently.

## Rationale
Real transactions and authentication with an isolated, removable footprint and no system-wide change.

## Consequences
- No redundancy, backup, TLS, or production readiness. A hosted or multi-node deployment needs a new decision.
- Updating MongoDB is manual: verify the new archive, change the version in the tooling and CI together.
- About 3.3 GB of disk for binaries and archives, plus data.
- Legacy databases and credentials remain excluded.

Operating instructions: [local database setup](../database/09_LOCAL_DATABASE_SETUP.md). The earlier comparison is kept in [Stage 02 readiness §6](../reports/STAGE_02_READINESS.md#6-mongodb-environment-decision-adr-011).
