/**
 * API-40 to 42 (10 §9, BR-RPT-05). Every dashboard route needs `dashboard.view`; the
 * activity series and the recent movements also need `transactions.view` (else 403).
 * The summary filters its fields in the service.
 */
import type { ApiRoute } from '../../middlewares/route-registry.js';
import { createDashboardController } from './dashboard.controller.js';
import type { DashboardService } from './dashboard.service.js';

export function dashboardRoutes(dashboard: DashboardService): ApiRoute[] {
  const controller = createDashboardController(dashboard);
  const movements = {
    kind: 'permissions',
    permissions: ['dashboard.view', 'transactions.view'],
  } as const;
  return [
    {
      method: 'get',
      path: '/dashboard/summary',
      access: { kind: 'permissions', permissions: ['dashboard.view'] },
      handlers: [controller.summary],
    },
    {
      method: 'get',
      path: '/dashboard/activity',
      access: movements,
      handlers: [controller.activity],
    },
    {
      method: 'get',
      path: '/dashboard/recent-transactions',
      access: movements,
      handlers: [controller.recentTransactions],
    },
  ];
}
