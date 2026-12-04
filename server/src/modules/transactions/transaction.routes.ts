/**
 * API-15, API-23 to 27, and the financial operation endpoints API-51 to 55 (10 §4, §6;
 * FD-01). Static paths come before parameterized ones (10 §1). Nested resources require
 * both permissions (BR-RBAC-08). The operation endpoints need authentication: the
 * service requires the operation's permission for registration and execution, and only
 * ownership for cancellation (FD-03).
 */
import type { ApiRoute } from '../../middlewares/route-registry.js';
import type { FinancialService } from './financial.service.js';
import { createTransactionController } from './transaction.controller.js';
import type { TransactionService } from './transaction.service.js';

export function transactionRoutes(
  transactions: TransactionService,
  financial: FinancialService,
): ApiRoute[] {
  const controller = createTransactionController(transactions, financial);
  const authenticated = { kind: 'authenticated' } as const;
  return [
    {
      method: 'get',
      path: '/customers/:id/transactions',
      access: { kind: 'permissions', permissions: ['customers.view', 'transactions.view'] },
      handlers: [controller.listForCustomer],
    },
    {
      method: 'get',
      path: '/transactions',
      access: { kind: 'permissions', permissions: ['transactions.view'] },
      handlers: [controller.list],
    },
    {
      method: 'post',
      path: '/transactions/deposit',
      access: { kind: 'permissions', permissions: ['transactions.deposit'] },
      handlers: [controller.deposit],
    },
    {
      method: 'post',
      path: '/transactions/withdraw',
      access: { kind: 'permissions', permissions: ['transactions.withdraw'] },
      handlers: [controller.withdraw],
    },
    {
      method: 'post',
      path: '/transactions/transfer',
      access: { kind: 'permissions', permissions: ['transactions.transfer'] },
      handlers: [controller.transfer],
    },
    {
      method: 'post',
      path: '/transactions/operations',
      access: authenticated,
      handlers: [controller.register],
    },
    {
      method: 'get',
      path: '/transactions/operations/pending',
      access: authenticated,
      handlers: [controller.pending],
    },
    {
      method: 'post',
      path: '/transactions/operations/cancel',
      access: authenticated,
      handlers: [controller.cancelByKey],
    },
    {
      method: 'post',
      path: '/transactions/operations/:id/execute',
      access: authenticated,
      handlers: [controller.executeById],
    },
    {
      method: 'post',
      path: '/transactions/operations/:id/cancel',
      access: authenticated,
      handlers: [controller.cancelById],
    },
    {
      method: 'get',
      path: '/transactions/:id',
      access: { kind: 'permissions', permissions: ['transactions.view'] },
      handlers: [controller.get],
    },
  ];
}
