/**
 * The default role matrix of 03 §5.2. Only the System Administrator role is protected;
 * the others are created at first bootstrap and may be edited or deleted afterwards.
 * Authorization never depends on these names.
 */
import { PERMISSION_KEYS, type PermissionKey } from './permission-catalog.js';

export const SYSTEM_ADMINISTRATOR_KEY = 'SYSTEM_ADMINISTRATOR';

export interface DefaultRole {
  readonly name: string;
  readonly description: string;
  readonly permissionKeys: readonly PermissionKey[];
}

export const SYSTEM_ADMINISTRATOR_ROLE: DefaultRole = {
  name: 'System Administrator',
  description: 'Protected role with every permission.',
  permissionKeys: PERMISSION_KEYS,
};

export const ORDINARY_DEFAULT_ROLES: readonly DefaultRole[] = [
  {
    name: 'Bank Manager',
    description: 'Oversees customers, accounts, transactions, employees, reports, and audit logs.',
    // OI-01: every key except `employees.assignRole`, `roles.*`, and `settings.manage`.
    permissionKeys: [
      'customers.view',
      'customers.create',
      'customers.update',
      'customers.manageStatus',
      'accounts.view',
      'accounts.create',
      'accounts.freeze',
      'accounts.unfreeze',
      'accounts.close',
      'transactions.view',
      'transactions.deposit',
      'transactions.withdraw',
      'transactions.transfer',
      'employees.view',
      'employees.create',
      'employees.update',
      'employees.manageStatus',
      'dashboard.view',
      'reports.view',
      'auditLogs.view',
    ],
  },
  {
    name: 'Bank Teller',
    description: 'Looks up customers and accounts and performs transactions.',
    permissionKeys: [
      'customers.view',
      'accounts.view',
      'transactions.view',
      'transactions.deposit',
      'transactions.withdraw',
      'transactions.transfer',
      'dashboard.view',
    ],
  },
  {
    name: 'Customer Service Officer',
    description: 'Manages customers and accounts and views transaction history.',
    permissionKeys: [
      'customers.view',
      'customers.create',
      'customers.update',
      'customers.manageStatus',
      'accounts.view',
      'accounts.create',
      'accounts.freeze',
      'accounts.unfreeze',
      'accounts.close',
      'transactions.view',
      'dashboard.view',
    ],
  },
  {
    name: 'Auditor',
    description: 'Read-only oversight of records, reports, and audit logs.',
    permissionKeys: [
      'customers.view',
      'accounts.view',
      'transactions.view',
      'dashboard.view',
      'reports.view',
      'auditLogs.view',
    ],
  },
];
