/**
 * API-43 to 46 (10 §10). `reports.view` alone grants every report (OI-06); the employee
 * report names employees by their minimal identity only.
 */
import type { ApiRoute } from '../../middlewares/route-registry.js';
import { createReportController } from './report.controller.js';
import type { ReportService } from './report.service.js';

export function reportRoutes(reports: ReportService): ApiRoute[] {
  const controller = createReportController(reports);
  const access = { kind: 'permissions', permissions: ['reports.view'] } as const;
  return [
    { method: 'get', path: '/reports/financial', access, handlers: [controller.financial] },
    { method: 'get', path: '/reports/customers', access, handlers: [controller.customers] },
    { method: 'get', path: '/reports/accounts', access, handlers: [controller.accounts] },
    { method: 'get', path: '/reports/employees', access, handlers: [controller.employees] },
  ];
}
