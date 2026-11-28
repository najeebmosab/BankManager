/**
 * The application-owned catalog of 26 permission keys (03 §5.1). The seed synchronizes
 * names, modules, and descriptions; no API creates or edits permissions.
 */
export const PERMISSION_CATALOG = [
  {
    key: 'customers.view',
    module: 'Customers',
    name: 'View customers',
    description: 'List, search, and view customer records.',
  },
  {
    key: 'customers.create',
    module: 'Customers',
    name: 'Create customers',
    description: 'Register new customers.',
  },
  {
    key: 'customers.update',
    module: 'Customers',
    name: 'Update customers',
    description: 'Edit customer information, including the national ID.',
  },
  {
    key: 'customers.manageStatus',
    module: 'Customers',
    name: 'Manage customer status',
    description: 'Suspend, reactivate, and deactivate customers.',
  },
  {
    key: 'accounts.view',
    module: 'Accounts',
    name: 'View accounts',
    description: 'List and view bank accounts and their balances.',
  },
  {
    key: 'accounts.create',
    module: 'Accounts',
    name: 'Open accounts',
    description: 'Open accounts for active customers.',
  },
  {
    key: 'accounts.freeze',
    module: 'Accounts',
    name: 'Freeze accounts',
    description: 'Freeze active accounts.',
  },
  {
    key: 'accounts.unfreeze',
    module: 'Accounts',
    name: 'Unfreeze accounts',
    description: 'Return frozen accounts to active.',
  },
  {
    key: 'accounts.close',
    module: 'Accounts',
    name: 'Close accounts',
    description: 'Permanently close active accounts with a zero balance.',
  },
  {
    key: 'transactions.view',
    module: 'Transactions',
    name: 'View transactions',
    description: 'List and view transaction records.',
  },
  {
    key: 'transactions.deposit',
    module: 'Transactions',
    name: 'Make deposits',
    description: 'Deposit money into accounts.',
  },
  {
    key: 'transactions.withdraw',
    module: 'Transactions',
    name: 'Make withdrawals',
    description: 'Withdraw money from accounts.',
  },
  {
    key: 'transactions.transfer',
    module: 'Transactions',
    name: 'Make transfers',
    description: 'Transfer money between internal accounts.',
  },
  {
    key: 'employees.view',
    module: 'Employees',
    name: 'View employees',
    description: 'List, search, and view employees.',
  },
  {
    key: 'employees.create',
    module: 'Employees',
    name: 'Create employees',
    description: 'Register new employees; also requires role assignment.',
  },
  {
    key: 'employees.update',
    module: 'Employees',
    name: 'Update employees',
    description: 'Edit employee information other than the sign-in email.',
  },
  {
    key: 'employees.manageStatus',
    module: 'Employees',
    name: 'Manage employee status',
    description: 'Activate and deactivate employees.',
  },
  {
    key: 'employees.assignRole',
    module: 'Employees',
    name: 'Assign roles',
    description: 'Assign a role to an employee.',
  },
  {
    key: 'roles.view',
    module: 'Roles',
    name: 'View roles',
    description: 'View roles and the permission catalog.',
  },
  {
    key: 'roles.create',
    module: 'Roles',
    name: 'Create roles',
    description: 'Create custom roles.',
  },
  {
    key: 'roles.update',
    module: 'Roles',
    name: 'Update roles',
    description: 'Edit custom roles and their permissions.',
  },
  {
    key: 'roles.delete',
    module: 'Roles',
    name: 'Delete roles',
    description: 'Delete unassigned custom roles.',
  },
  {
    key: 'dashboard.view',
    module: 'System',
    name: 'View the dashboard',
    description: 'Open the overview dashboard.',
  },
  {
    key: 'reports.view',
    module: 'System',
    name: 'View reports',
    description: 'View financial, customer, account, and employee reports.',
  },
  {
    key: 'auditLogs.view',
    module: 'System',
    name: 'View audit logs',
    description: 'Browse the audit record.',
  },
  {
    key: 'settings.manage',
    module: 'System',
    name: 'Manage settings',
    description: 'Change the bank name.',
  },
] as const;

export type PermissionKey = (typeof PERMISSION_CATALOG)[number]['key'];

export const PERMISSION_KEYS: readonly PermissionKey[] = PERMISSION_CATALOG.map(
  (permission) => permission.key,
);

export const PERMISSION_MODULES = [
  'Customers',
  'Accounts',
  'Transactions',
  'Employees',
  'Roles',
  'System',
] as const;
