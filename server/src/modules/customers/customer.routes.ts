/** API-09 to 13 (10 §4). Static paths come before parameterized ones (10 §1). */
import type { ApiRoute } from '../../middlewares/route-registry.js';
import { createCustomerController } from './customer.controller.js';
import type { CustomerService } from './customer.service.js';

export function customerRoutes(customers: CustomerService): ApiRoute[] {
  const controller = createCustomerController(customers);
  return [
    {
      method: 'get',
      path: '/customers',
      access: { kind: 'permissions', permissions: ['customers.view'] },
      handlers: [controller.list],
    },
    {
      method: 'post',
      path: '/customers',
      access: { kind: 'permissions', permissions: ['customers.create'] },
      handlers: [controller.create],
    },
    {
      method: 'get',
      path: '/customers/:id',
      access: { kind: 'permissions', permissions: ['customers.view'] },
      handlers: [controller.get],
    },
    {
      method: 'patch',
      path: '/customers/:id/status',
      access: { kind: 'permissions', permissions: ['customers.manageStatus'] },
      handlers: [controller.changeStatus],
    },
    {
      method: 'patch',
      path: '/customers/:id',
      access: { kind: 'permissions', permissions: ['customers.update'] },
      handlers: [controller.update],
    },
  ];
}
