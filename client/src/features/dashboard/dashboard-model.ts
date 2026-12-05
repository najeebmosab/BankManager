/**
 * The shapes of API-40 to 42 (10 §9; field-level detail in the Stage 09 plan §2). Money
 * is integer agorot and stays an integer: it is only formatted, never computed with
 * here (BR-FIN-01). A field the actor may not see is absent (BR-RPT-05).
 */
import { z } from 'zod';
import { isBusinessDate } from '@/lib/dates';

/** A count or an amount in agorot: a safe, non-negative integer. */
export const quantity = z.number().int().nonnegative();

/** A business date `YYYY-MM-DD` (Asia/Jerusalem). */
export const businessDate = z.string().refine(isBusinessDate, 'Not a business date.');

/** An ISO instant, for example the `asOf` of current figures. */
export const instant = z.iso.datetime({ offset: true });

/** Transactions of one type in a period: how many, and their total amount. */
export const activitySchema = z.object({ count: quantity, amountMinor: quantity });
export type Activity = z.output<typeof activitySchema>;

/** One business date of activity; transfers are never part of deposits or withdrawals. */
export const dailyActivitySchema = z.object({
  date: businessDate,
  deposits: activitySchema,
  withdrawals: activitySchema,
  transfers: activitySchema,
});
export type DailyActivity = z.output<typeof dailyActivitySchema>;

export const customersByStatusSchema = z.object({
  active: quantity,
  suspended: quantity,
  inactive: quantity,
});

/** API-40. Every figure is optional: absent without its permission. */
export const dashboardSummarySchema = z.object({
  asOf: instant,
  totalBalanceMinor: quantity.optional(),
  customers: z.object({ total: quantity, byStatus: customersByStatusSchema }).optional(),
  activeAccounts: quantity.optional(),
  today: dailyActivitySchema.optional(),
});
export type DashboardSummary = z.output<typeof dashboardSummarySchema>;

/** API-41: one entry per business date, oldest first, ending today. */
export const dashboardActivitySchema = z.array(dailyActivitySchema);

/** The server's refusal of a total outside the exact range (BR-LIM-03, BR-RPT-06). */
export const AGGREGATE_OUT_OF_RANGE = 'AGGREGATE_OUT_OF_RANGE';
