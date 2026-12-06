import type { RateLimiters } from './middlewares/rate-limit.js';
import type { ApiRoute } from './middlewares/route-registry.js';
import { accountRoutes } from './modules/accounts/account.routes.js';
import { createAccountService } from './modules/accounts/account.service.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes.js';
import { createDashboardService } from './modules/dashboard/dashboard.service.js';
import { customerRoutes } from './modules/customers/customer.routes.js';
import { createCustomerService } from './modules/customers/customer.service.js';
import { createEmployeeService } from './modules/employees/employee.service.js';
import { employeeRoutes } from './modules/employees/employee.routes.js';
import { createFinancialService } from './modules/transactions/financial.service.js';
import { transactionRoutes } from './modules/transactions/transaction.routes.js';
import { createTransactionService } from './modules/transactions/transaction.service.js';
import { auditLogRoutes } from './modules/audit-logs/audit-log.routes.js';
import { createAuditLogService } from './modules/audit-logs/audit-log.service.js';
import { settingsRoutes } from './modules/settings/settings.routes.js';
import { createSettingsService } from './modules/settings/settings.service.js';
import { reportRoutes } from './modules/reports/report.routes.js';
import { createReportService } from './modules/reports/report.service.js';
import { roleRoutes } from './modules/roles/role.routes.js';
import { createRoleService } from './modules/roles/role.service.js';
import { demoRoutes } from './demo/demo.routes.js';
import type { AuthDependencies } from './modules/auth/dependencies.js';
import type { Logger } from './shared/logger.js';

export const API_V1_PATH = '/api/v1';

/** The versioned routes. Each stage adds those it delivers. */
export function apiV1Routes(
  auth: AuthDependencies,
  limiters: RateLimiters,
  logger: Logger,
): ApiRoute[] {
  return [
    ...authRoutes(auth, limiters, logger),
    ...customerRoutes(createCustomerService(auth)),
    ...accountRoutes(createAccountService(auth)),
    ...transactionRoutes(createTransactionService(), createFinancialService(auth)),
    ...employeeRoutes(createEmployeeService(auth, logger)),
    ...roleRoutes(createRoleService(auth)),
    ...dashboardRoutes(createDashboardService(auth)),
    ...reportRoutes(createReportService(auth)),
    ...auditLogRoutes(createAuditLogService()),
    ...settingsRoutes(createSettingsService(auth)),
    ...(auth.config.deploymentProfile === 'demo' ? demoRoutes(auth, logger) : []),
  ];
}
