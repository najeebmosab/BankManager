/** Written by hand from specification 03 §5.1 and §5.2, independently of the code. */
export const PERMISSION_KEYS_BY_MODULE: Record<string, readonly string[]> = {
  Customers: ['customers.view', 'customers.create', 'customers.update', 'customers.manageStatus'],
  Accounts: [
    'accounts.view',
    'accounts.create',
    'accounts.freeze',
    'accounts.unfreeze',
    'accounts.close',
  ],
  Transactions: [
    'transactions.view',
    'transactions.deposit',
    'transactions.withdraw',
    'transactions.transfer',
  ],
  Employees: [
    'employees.view',
    'employees.create',
    'employees.update',
    'employees.manageStatus',
    'employees.assignRole',
  ],
  Roles: ['roles.view', 'roles.create', 'roles.update', 'roles.delete'],
  System: ['dashboard.view', 'reports.view', 'auditLogs.view', 'settings.manage'],
};

type Row = readonly [string, string];

/** Columns: A = administrator, M = manager, T = teller, C = customer service, U = auditor. */
const ROWS: readonly Row[] = [
  ['customers.view', 'AMTCU'],
  ['customers.create', 'AMC'],
  ['customers.update', 'AMC'],
  ['customers.manageStatus', 'AMC'],
  ['accounts.view', 'AMTCU'],
  ['accounts.create', 'AMC'],
  ['accounts.freeze', 'AMC'],
  ['accounts.unfreeze', 'AMC'],
  ['accounts.close', 'AMC'],
  ['transactions.view', 'AMTCU'],
  ['transactions.deposit', 'AMT'],
  ['transactions.withdraw', 'AMT'],
  ['transactions.transfer', 'AMT'],
  ['employees.view', 'AM'],
  ['employees.create', 'AM'],
  ['employees.update', 'AM'],
  ['employees.manageStatus', 'AM'],
  ['employees.assignRole', 'A'],
  ['roles.view', 'A'],
  ['roles.create', 'A'],
  ['roles.update', 'A'],
  ['roles.delete', 'A'],
  ['dashboard.view', 'AMTCU'],
  ['reports.view', 'AMU'],
  ['auditLogs.view', 'AMU'],
  ['settings.manage', 'A'],
];

const column = (letter: string) =>
  ROWS.filter(([, holders]) => holders.includes(letter)).map(([key]) => key);

export const DEFAULT_MATRIX: Record<string, readonly string[]> = {
  'System Administrator': column('A'),
  'Bank Manager': column('M'),
  'Bank Teller': column('T'),
  'Customer Service Officer': column('C'),
  Auditor: column('U'),
};
