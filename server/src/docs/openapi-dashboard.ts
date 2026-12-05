/**
 * API-40 to 42 in the API document (Stage 09). Query parameters come from the
 * validation schemas that the routes apply; responses from strict schemas.
 */
import { z } from 'zod';
import { dashboardSummarySchema } from '../modules/dashboard/dashboard.dto.js';
import {
  activityQuerySchema,
  recentTransactionsQuerySchema,
} from '../modules/dashboard/dashboard.schemas.js';
import { activityDaySchema } from '../modules/reports/report.dto.js';
import { transactionSchema } from '../modules/transactions/transaction.dto.js';
import type { AdministrationOperation, ErrorsByStatus } from './openapi-administration.js';

const FORBIDDEN: ErrorsByStatus = { 403: ['FORBIDDEN'] };
export const AGGREGATE: ErrorsByStatus = { 422: ['AGGREGATE_OUT_OF_RANGE'] };

export const DASHBOARD_OPERATIONS: Readonly<
  Record<string, Readonly<Record<string, AdministrationOperation>>>
> = {
  '/api/v1/dashboard/summary': {
    get: {
      operationId: 'getDashboardSummary',
      summary:
        'Current figures and today’s movements as of asOf. totalBalanceMinor and activeAccounts are present only with accounts.view, customers only with customers.view, today only with transactions.view; an absent figure is not computed (BR-RPT-05)',
      tag: 'Dashboard',
      permission: 'dashboard.view',
      data: dashboardSummarySchema,
      errors: [FORBIDDEN, AGGREGATE],
    },
  },
  '/api/v1/dashboard/activity': {
    get: {
      operationId: 'getDashboardActivity',
      summary:
        'Deposits, withdrawals, and transfers per Asia/Jerusalem business date: exactly `days` entries, oldest first, ending today, zero-filled. Transfers are never counted as deposits or withdrawals (BR-RPT-02)',
      tag: 'Dashboard',
      permission: 'dashboard.view and transactions.view',
      query: activityQuerySchema,
      data: z.array(activityDaySchema),
      errors: [FORBIDDEN, AGGREGATE],
    },
  },
  '/api/v1/dashboard/recent-transactions': {
    get: {
      operationId: 'listRecentTransactions',
      summary:
        'The newest movements, newest first. balanceSnapshots are included only with accounts.view',
      tag: 'Dashboard',
      permission: 'dashboard.view and transactions.view',
      query: recentTransactionsQuerySchema,
      data: z.array(transactionSchema),
      errors: [FORBIDDEN],
    },
  },
};
