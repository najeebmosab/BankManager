/** API-34 to 39 (10 §8). Static paths come before parameterized ones (10 §1). */
import type { ApiRoute } from '../../middlewares/route-registry.js';
import { createRoleController } from './role.controller.js';
import type { RoleService } from './role.service.js';

export function roleRoutes(roles: RoleService): ApiRoute[] {
  const controller = createRoleController(roles);
  return [
    {
      method: 'get',
      path: '/roles',
      // Two modes, two permissions: the handler requires the mode's key (API-34).
      access: { kind: 'authenticated' },
      handlers: [controller.list],
    },
    {
      method: 'get',
      path: '/roles/permissions',
      access: { kind: 'permissions', permissions: ['roles.view'] },
      handlers: [controller.permissions],
    },
    {
      method: 'get',
      path: '/roles/:id',
      access: { kind: 'permissions', permissions: ['roles.view'] },
      handlers: [controller.get],
    },
    {
      method: 'post',
      path: '/roles',
      access: { kind: 'permissions', permissions: ['roles.create'] },
      handlers: [controller.create],
    },
    {
      method: 'patch',
      path: '/roles/:id',
      access: { kind: 'permissions', permissions: ['roles.update'] },
      handlers: [controller.update],
    },
    {
      method: 'delete',
      path: '/roles/:id',
      access: { kind: 'permissions', permissions: ['roles.delete'] },
      handlers: [controller.remove],
    },
  ];
}
