/**
 * API-43 to 46 in the API document (Stage 09). Query parameters come from the
 * validation schemas that the routes apply; responses from strict schemas.
 */
import { z } from 'zod';
import {
  accountReportSchema,
  customerReportSchema,
  employeeActivitySchema,
  financialReportSchema,
} from '../modules/reports/report.dto.js';
import {
  employeeReportQuerySchema,
  reportPeriodQuerySchema,
} from '../modules/reports/report.schemas.js';
import type { AdministrationOperation, ErrorsByStatus } from './openapi-administration.js';
import { AGGREGATE } from './openapi-dashboard.js';

const FORBIDDEN: ErrorsByStatus = { 403: ['FORBIDDEN'] };
const PERIOD =
  ' from and to are Asia/Jerusalem business dates, both included, from ≤ to, at most 366 dates (BR-RPT-03)';

const report = (
  operationId: string,
  summary: string,
  data: z.ZodType,
): AdministrationOperation => ({
  operationId,
  summary: `${summary}.${PERIOD}`,
  tag: 'Reports',
  permission: 'reports.view',
  query: reportPeriodQuerySchema,
  data,
  errors: [FORBIDDEN, AGGREGATE],
});

export const REPORT_OPERATIONS: Readonly<
  Record<string, Readonly<Record<string, AdministrationOperation>>>
> = {
  '/api/v1/reports/financial': {
    get: report(
      'getFinancialReport',
      'Deposits, withdrawals, net external flow, and transfers in the period, per business date; and the current total balance as of asOf. Transfers are never counted as deposits or withdrawals',
      financialReportSchema,
    ),
  },
  '/api/v1/reports/customers': {
    get: report(
      'getCustomerReport',
      'Customers by status as of asOf, and the customers created in the period per business date',
      customerReportSchema,
    ),
  },
  '/api/v1/reports/accounts': {
    get: report(
      'getAccountReport',
      'Accounts by type and status and balances by type as of asOf, and the counts opened and closed in the period',
      accountReportSchema,
    ),
  },
  '/api/v1/reports/employees': {
    get: {
      operationId: 'getEmployeeReport',
      summary: `Movements per performing employee in the period, for employees with at least one; sorted by lastName (default) or employeeNumber, then by ID.${PERIOD}`,
      tag: 'Reports',
      permission: 'reports.view',
      query: employeeReportQuerySchema,
      data: z.array(employeeActivitySchema),
      paginated: true,
      errors: [FORBIDDEN, AGGREGATE],
    },
  },
};
