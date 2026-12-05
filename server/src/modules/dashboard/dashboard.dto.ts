/**
 * The answer of API-40 (10 §9, BR-RPT-05; Stage 09 plan §2, D9-02). Each optional field
 * is absent, not null, unless the actor holds its permission. API-41 answers a list of
 * `activityDaySchema`, API-42 a list of Transaction.
 */
import { z } from 'zod';
import { activitySchema, customerStatusCountsSchema } from '../reports/report.dto.js';

const count = z.int().nonnegative();

export const dashboardSummarySchema = z.strictObject({
  asOf: z.iso.datetime(),
  /** With `accounts.view`. */
  totalBalanceMinor: z.int().nonnegative().optional(),
  /** With `customers.view`. */
  customers: z.strictObject({ total: count, byStatus: customerStatusCountsSchema }).optional(),
  /** With `accounts.view`. */
  activeAccounts: count.optional(),
  /** With `transactions.view`: today's business date and its movements. */
  today: z
    .strictObject({
      date: z.iso.date(),
      deposits: activitySchema,
      withdrawals: activitySchema,
      transfers: activitySchema,
    })
    .optional(),
});

export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;
