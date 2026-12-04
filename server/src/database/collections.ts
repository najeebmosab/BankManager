/** The ten approved collections (08 §1; the tenth by owner decision FD-01, Stage 08). No other collection may be added. */
import { accountCollection } from '../modules/accounts/account.model.js';
import { auditLogCollection } from '../modules/audit-logs/audit-log.model.js';
import { sessionCollection } from '../modules/auth/session.model.js';
import { customerCollection } from '../modules/customers/customer.model.js';
import { financialOperationCollection } from '../modules/transactions/financial-operation.model.js';
import { employeeCollection } from '../modules/employees/employee.model.js';
import { permissionCollection } from '../modules/roles/permission.model.js';
import { roleCollection } from '../modules/roles/role.model.js';
import { settingsCollection } from '../modules/settings/settings.model.js';
import { transactionCollection } from '../modules/transactions/transaction.model.js';
import type { CollectionDefinition } from '../shared/model-support.js';

export const COLLECTIONS: readonly CollectionDefinition[] = [
  customerCollection,
  accountCollection,
  transactionCollection,
  financialOperationCollection,
  employeeCollection,
  roleCollection,
  permissionCollection,
  sessionCollection,
  auditLogCollection,
  settingsCollection,
];
