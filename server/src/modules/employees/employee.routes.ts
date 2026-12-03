/** API-28 to 33 (10 §7). Static paths come before parameterized ones (10 §1). */
import type { ApiRoute } from '../../middlewares/route-registry.js';
import { createEmployeeController } from './employee.controller.js';
import type { EmployeeService } from './employee.service.js';

export function employeeRoutes(employees: EmployeeService): ApiRoute[] {
  const controller = createEmployeeController(employees);
  return [
    {
      method: 'get',
      path: '/employees',
      access: { kind: 'permissions', permissions: ['employees.view'] },
      handlers: [controller.list],
    },
    {
      method: 'get',
      path: '/employees/:id',
      access: { kind: 'permissions', permissions: ['employees.view'] },
      handlers: [controller.get],
    },
    {
      method: 'post',
      path: '/employees',
      access: { kind: 'permissions', permissions: ['employees.create', 'employees.assignRole'] },
      handlers: [controller.create],
    },
    {
      method: 'patch',
      path: '/employees/:id/status',
      access: { kind: 'permissions', permissions: ['employees.manageStatus'] },
      handlers: [controller.changeStatus],
    },
    {
      method: 'patch',
      path: '/employees/:id/role',
      access: { kind: 'permissions', permissions: ['employees.assignRole'] },
      handlers: [controller.assignRole],
    },
    {
      method: 'patch',
      path: '/employees/:id',
      access: { kind: 'permissions', permissions: ['employees.update'] },
      handlers: [controller.update],
    },
  ];
}
