/**
 * API-14 and API-16 to 22 (10 §4, §5). Static paths come before parameterized ones
 * (10 §1). Nested resources require both permissions (BR-RBAC-08).
 */
import type { ApiRoute } from '../../middlewares/route-registry.js';
import { createAccountController } from './account.controller.js';
import type { AccountService } from './account.service.js';

export function accountRoutes(accounts: AccountService): ApiRoute[] {
  const controller = createAccountController(accounts);
  return [
    {
      method: 'get',
      path: '/customers/:id/accounts',
      access: { kind: 'permissions', permissions: ['customers.view', 'accounts.view'] },
      handlers: [controller.listForCustomer],
    },
    {
      method: 'get',
      path: '/accounts',
      access: { kind: 'permissions', permissions: ['accounts.view'] },
      handlers: [controller.list],
    },
    {
      method: 'post',
      path: '/accounts',
      access: { kind: 'permissions', permissions: ['accounts.create'] },
      handlers: [controller.open],
    },
    {
      method: 'get',
      path: '/accounts/:id',
      access: { kind: 'permissions', permissions: ['accounts.view'] },
      handlers: [controller.get],
    },
    {
      method: 'post',
      path: '/accounts/:id/freeze',
      access: { kind: 'permissions', permissions: ['accounts.freeze'] },
      handlers: [controller.freeze],
    },
    {
      method: 'post',
      path: '/accounts/:id/unfreeze',
      access: { kind: 'permissions', permissions: ['accounts.unfreeze'] },
      handlers: [controller.unfreeze],
    },
    {
      method: 'post',
      path: '/accounts/:id/close',
      access: { kind: 'permissions', permissions: ['accounts.close'] },
      handlers: [controller.close],
    },
    {
      method: 'get',
      path: '/accounts/:id/transactions',
      access: { kind: 'permissions', permissions: ['accounts.view', 'transactions.view'] },
      handlers: [controller.history],
    },
  ];
}
