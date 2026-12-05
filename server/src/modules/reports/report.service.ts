/**
 * API-43 to 46 (10 §10; BR-RPT-01 to 04, 06). Flows of the period and the current stock
 * are separate figures (BR-RPT-04); `asOf` is the instant before the current figures
 * were read. The route requires `reports.view`, which alone grants every report (OI-06).
 */
import type { AuthDependencies } from '../auth/dependencies.js';
import { fromStoredMinor } from '../../shared/money.js';
import { type Pagination, paginationOf } from '../../shared/list-query.js';
import type {
  AccountReport,
  CustomerReport,
  EmployeeActivity,
  FinancialReport,
} from './report.dto.js';
import {
  accountsOpenedAndClosed,
  accountStock,
  activityByDate,
  customerStatusCounts,
  employeeActivity,
  netExternalFlowMinor,
  newCustomersByDate,
} from './report.queries.js';
import type { EmployeeReportQuery, ReportPeriodQuery } from './report.schemas.js';

const periodOf = ({ from, to }: ReportPeriodQuery) => ({ from, to });

export function createReportService({ now }: Pick<AuthDependencies, 'now'>) {
  return {
    /** API-43: deposits, withdrawals, net external flow, transfers, and the total balance. */
    async financial(query: ReportPeriodQuery): Promise<FinancialReport> {
      const period = periodOf(query);
      const asOf = now().toISOString();
      const [activity, stock] = await Promise.all([activityByDate(period), accountStock()]);
      return {
        period,
        deposits: activity.totals.deposits,
        withdrawals: activity.totals.withdrawals,
        netExternalFlowMinor: netExternalFlowMinor(activity.rawTotals),
        transfers: activity.totals.transfers,
        daily: activity.daily,
        currentTotalBalanceMinor: fromStoredMinor(stock.totalBalanceMinor),
        asOf,
      };
    },

    /** API-44: the customers by status now, and those created in the period. */
    async customers(query: ReportPeriodQuery): Promise<CustomerReport> {
      const period = periodOf(query);
      const asOf = now().toISOString();
      const [current, created] = await Promise.all([
        customerStatusCounts(),
        newCustomersByDate(period),
      ]);
      return { period, currentByStatus: current.byStatus, newCustomers: created, asOf };
    },

    /** API-45: the accounts by type and status now, and those opened and closed. */
    async accounts(query: ReportPeriodQuery): Promise<AccountReport> {
      const period = periodOf(query);
      const asOf = now().toISOString();
      const [stock, changes] = await Promise.all([accountStock(), accountsOpenedAndClosed(period)]);
      const counts = (type: 'current' | 'savings') => ({
        active: fromStoredMinor(stock.grid[type].active.count),
        frozen: fromStoredMinor(stock.grid[type].frozen.count),
        closed: fromStoredMinor(stock.grid[type].closed.count),
      });
      const balance = (type: 'current' | 'savings') => {
        const { active, frozen, closed } = stock.grid[type];
        return fromStoredMinor(active.amountMinor + frozen.amountMinor + closed.amountMinor);
      };
      return {
        period,
        currentByTypeAndStatus: { current: counts('current'), savings: counts('savings') },
        currentBalanceByTypeMinor: { current: balance('current'), savings: balance('savings') },
        opened: changes.opened,
        closed: changes.closed,
        asOf,
      };
    },

    /** API-46: one page of employees with at least one movement in the period. */
    async employees(
      query: EmployeeReportQuery,
    ): Promise<{ data: EmployeeActivity[]; pagination: Pagination }> {
      const { rows, totalItems } = await employeeActivity(periodOf(query), {
        sort: query.sort ?? 'lastName',
        order: query.order ?? 'asc',
        page: query.page,
        pageSize: query.pageSize,
      });
      return { data: rows, pagination: paginationOf(query, totalItems) };
    },
  };
}

export type ReportService = ReturnType<typeof createReportService>;
