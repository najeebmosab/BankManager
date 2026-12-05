/**
 * API-40 to 42 (10 §9; BR-RPT-01 to 03, 05, 06). The routes require `dashboard.view`,
 * and API-41 and 42 also `transactions.view`. API-40 adds each field only with its
 * permission and does not run the query of a field it leaves out (D9-06). Dates are
 * Asia/Jerusalem business dates; "today" comes from the injected clock.
 */
import { addCalendarDays, businessDate } from '../../shared/business-date.js';
import { fromStoredMinor } from '../../shared/money.js';
import type { AuthDependencies } from '../auth/dependencies.js';
import { accountStock, activityByDate, customerStatusCounts } from '../reports/report.queries.js';
import type { ActivityDay } from '../reports/report.dto.js';
import { TRANSACTION_PROJECTION, type TransactionDto } from '../transactions/transaction.dto.js';
import { TransactionModel } from '../transactions/transaction.model.js';
import { presentTransactions } from '../transactions/transaction.references.js';
import { transactionSort } from '../transactions/transaction.service.js';
import type { DashboardSummary } from './dashboard.dto.js';
import type { ActivityQuery, RecentTransactionsQuery } from './dashboard.schemas.js';

/** Runs `read` only when the actor holds the permission of its figure. */
const when = <Value>(allowed: boolean, read: () => Promise<Value>) =>
  allowed ? read() : Promise.resolve(undefined);

export function createDashboardService({ now }: Pick<AuthDependencies, 'now'>) {
  return {
    /** API-40: unauthorized figures are absent from the answer (BR-RPT-05). */
    async summary(permissions: ReadonlySet<string>): Promise<DashboardSummary> {
      const instant = now();
      const today = businessDate(instant);
      const [stock, customers, activity] = await Promise.all([
        when(permissions.has('accounts.view'), accountStock),
        when(permissions.has('customers.view'), customerStatusCounts),
        when(permissions.has('transactions.view'), () =>
          activityByDate({ from: today, to: today }),
        ),
      ]);
      return {
        asOf: instant.toISOString(),
        ...(stock === undefined
          ? {}
          : { totalBalanceMinor: fromStoredMinor(stock.totalBalanceMinor) }),
        ...(customers === undefined ? {} : { customers }),
        ...(stock === undefined ? {} : { activeAccounts: fromStoredMinor(stock.activeAccounts) }),
        ...(activity === undefined ? {} : { today: { date: today, ...activity.totals } }),
      };
    },

    /** API-41: exactly `days` business dates, oldest first, ending today, zero-filled. */
    async activity({ days }: ActivityQuery): Promise<ActivityDay[]> {
      const today = businessDate(now());
      const { daily } = await activityByDate({ from: addCalendarDays(today, 1 - days), to: today });
      return daily;
    },

    /** API-42: the newest movements; snapshots only with `accounts.view` (OI-07). */
    async recentTransactions(
      { limit }: RecentTransactionsQuery,
      permissions: ReadonlySet<string>,
    ): Promise<TransactionDto[]> {
      const transactions = await TransactionModel.find({}, TRANSACTION_PROJECTION)
        .sort(transactionSort({}))
        .limit(limit)
        .lean();
      return presentTransactions(transactions, permissions);
    },
  };
}

export type DashboardService = ReturnType<typeof createDashboardService>;
