/**
 * Strict query schemas of API-41 and API-42 (10 §9, OI-15). Unknown or repeated
 * parameters fail; API-40 takes no parameter.
 */
import { z } from 'zod';

export const ACTIVITY_DAYS = ['7', '30', '90'] as const;
export const DEFAULT_ACTIVITY_DAYS = 30;
export const MAX_RECENT_TRANSACTIONS = 20;
export const DEFAULT_RECENT_TRANSACTIONS = 10;

/** API-41: 7, 30, or 90 business dates ending today; 30 by default. */
export const activityQuerySchema = z.strictObject({
  days: z.enum(ACTIVITY_DAYS).transform(Number).default(DEFAULT_ACTIVITY_DAYS),
});

/** API-42: 1 to 20 movements; 10 by default. */
export const recentTransactionsQuerySchema = z.strictObject({
  limit: z
    .string()
    .regex(/^[1-9][0-9]?$/)
    .transform(Number)
    .pipe(z.int().min(1).max(MAX_RECENT_TRANSACTIONS))
    .default(DEFAULT_RECENT_TRANSACTIONS),
});

export type ActivityQuery = z.output<typeof activityQuerySchema>;
export type RecentTransactionsQuery = z.output<typeof recentTransactionsQuerySchema>;
