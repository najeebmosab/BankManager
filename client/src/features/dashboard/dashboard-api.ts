/**
 * Reads of the overview (API-40 to 42). Each block has its own query, so that it loads
 * and fails on its own. The activity and the recent transactions are requested only
 * when the caller enables them, that is with `transactions.view` (BR-RPT-05).
 */
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { useApiClient } from '@/features/auth/session-context';
import { transactionSchema } from '@/features/transactions/transaction-model';
import { type ActivityDays, dashboardKeys } from './dashboard-keys';
import { dashboardActivitySchema, dashboardSummarySchema } from './dashboard-model';

/** DSH-01 shows the ten most recent transactions. */
export const RECENT_LIMIT = 10;

const recentSchema = z.array(transactionSchema);

export function useDashboardSummary() {
  const api = useApiClient();
  return useQuery({
    queryKey: dashboardKeys.summary,
    queryFn: ({ signal }) =>
      api.request('/dashboard/summary', { schema: dashboardSummarySchema, signal }),
  });
}

export function useDashboardActivity(days: ActivityDays, options: { enabled: boolean }) {
  const api = useApiClient();
  return useQuery({
    queryKey: dashboardKeys.activity(days),
    queryFn: ({ signal }) =>
      api.request(`/dashboard/activity?days=${String(days)}`, {
        schema: dashboardActivitySchema,
        signal,
      }),
    enabled: options.enabled,
  });
}

export function useRecentTransactions(options: { enabled: boolean }) {
  const api = useApiClient();
  return useQuery({
    queryKey: dashboardKeys.recent,
    queryFn: ({ signal }) =>
      api.request(`/dashboard/recent-transactions?limit=${String(RECENT_LIMIT)}`, {
        schema: recentSchema,
        signal,
      }),
    enabled: options.enabled,
  });
}
