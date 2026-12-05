/**
 * Query keys of the overview (DSH-01), and the refresh of every figure after a change
 * that moves money or changes a customer or an account (D9-12). Kept apart from the
 * page so that the financial, customer, and account modules can import it cheaply.
 */
import type { QueryClient } from '@tanstack/react-query';
import { reportKeys } from '@/features/reports/report-keys';

export const ACTIVITY_DAYS = [7, 30, 90] as const;
export type ActivityDays = (typeof ACTIVITY_DAYS)[number];

/** DSH-01 validation: 7, 30, or 90; anything else is 30 (D9-11). */
export function activityDaysOf(text: string | null): ActivityDays {
  return ACTIVITY_DAYS.find((days) => String(days) === text) ?? 30;
}

export const dashboardKeys = {
  all: ['dashboard'] as const,
  summary: ['dashboard', 'summary'] as const,
  activity: (days: ActivityDays) => ['dashboard', 'activity', days] as const,
  recent: ['dashboard', 'recent'] as const,
};

/**
 * Marks the overview and the reports stale; what is on screen is read again at once,
 * the rest when it is next shown. Not awaited by the caller's result.
 */
export function refreshFigures(queryClient: QueryClient): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    queryClient.invalidateQueries({ queryKey: reportKeys.all }),
  ]).then(() => undefined);
}
