# 01 — Project Overview

Status: **APPROVED** (derived from the Master Engineering Specification). No functionality described here is implemented yet.

## 1. Purpose

Rebuild a legacy personal MERN project (`BankManeger`) as **BankManager**, a modern internal bank management system for bank employees. The working product name may change later.

The rebuild is a new implementation with an independent Git history, not an in-place migration. The reasons are recorded in [02 §9](02_LEGACY_PROJECT_AUDIT.md#9-why-rebuild-instead-of-migrate). No legacy data is migrated.

## 2. Target users

Bank employees of a single branch. Banking customers are records in the system and never sign in.

| Default role | Primary work |
|---|---|
| System Administrator | Full administration |
| Bank Manager | Customers, accounts, transactions, employees, reports, audit logs |
| Bank Teller | Look up customers and accounts; deposit, withdraw, transfer |
| Customer Service Officer | Manage customers and accounts; view transaction history |
| Auditor | Read-only oversight |

Permissions, not role names, determine access. See [03 §5](03_REQUIREMENTS_AND_SCOPE.md#5-user-roles-and-permissions).

## 3. Portfolio objectives

The project should demonstrate, at a Mid-Level Software Engineer standard:

- Professional MERN architecture with TypeScript on both sides and a feature-based monorepo.
- Secure authentication, session management, and dynamic role-based access control.
- Reliable financial logic: integer money, atomic operations, concurrency protection, idempotency.
- A consistent REST API, reusable UI components, and a premium accessible interface.
- Meaningful automated tests, clear documentation, and disciplined Git workflows.

## 4. Product boundaries

Included modules: Authentication, Dashboard, Customer Management, Customer Profiles, Bank Account Management, Financial Transactions, Employee Management, Dynamic Roles and Permissions, Reports, Audit Logs, Bank Settings, Employee Profile.

Fixed boundaries: one branch; one currency (ILS); one business timezone (Asia/Jerusalem); internal transfers only; no overdraft. The full exclusion list is in [03 §4](03_REQUIREMENTS_AND_SCOPE.md#4-explicit-exclusions).

Engineering restraint is a requirement: no microservices, no additional infrastructure, and no abstraction without a demonstrated need.

## 5. Educational and simulated nature

- All money is simulated. All customer and employee information is synthetic.
- The monetary limits are technical limits of this portfolio application, not banking regulations.
- The project must never be presented as certified, regulated, or production-ready.

## 6. Success criteria

| ID | Criterion |
|---|---|
| SC-01 | Every in-scope requirement is traceable to rules, API contracts, tests, and a stage ([13](13_ACCEPTANCE_CRITERIA.md)). |
| SC-02 | The critical financial and security test suites pass against isolated databases with transaction support. |
| SC-03 | Balance reconciliation holds after concurrent-operation tests. |
| SC-04 | Build, type check, and lint succeed with no unresolved critical or high security findings. |
| SC-05 | The interface passes the documented accessibility and responsive checks. |
| SC-06 | A new engineer or agent session can resume work from the repository documentation alone. |
| SC-07 | The published repository contains no secrets and no real personal data. |
