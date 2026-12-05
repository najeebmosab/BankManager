/**
 * The answers of API-40, 41, 43 to 46 (10 §9, §10; Stage 09 plan §2). Every amount is
 * integer agorot within the safe range; every count a non-negative integer. `date`,
 * `from`, and `to` are Asia/Jerusalem business dates; `asOf` is the UTC instant at
 * which the current figures were read (BR-RPT-04: a stock "as of now", apart from the
 * flows of the period).
 */
import { z } from 'zod';
import { employeeRefSchema } from '../transactions/transaction.dto.js';

const count = z.int().nonnegative();
const amountMinor = z.int().nonnegative();
const businessDate = z.iso.date();

/** One kind of movement: how many, and their sum. */
export const activitySchema = z.strictObject({ count, amountMinor });

/** BR-RPT-02: transfers are their own figure, never deposits or withdrawals. */
export const activityDaySchema = z.strictObject({
  date: businessDate,
  deposits: activitySchema,
  withdrawals: activitySchema,
  transfers: activitySchema,
});

const periodSchema = z.strictObject({ from: businessDate, to: businessDate });

export const customerStatusCountsSchema = z.strictObject({
  active: count,
  suspended: count,
  inactive: count,
});

const accountStatusCountsSchema = z.strictObject({ active: count, frozen: count, closed: count });

/** API-43. `netExternalFlowMinor` is deposits minus withdrawals and may be negative. */
export const financialReportSchema = z.strictObject({
  period: periodSchema,
  deposits: activitySchema,
  withdrawals: activitySchema,
  netExternalFlowMinor: z.int(),
  transfers: activitySchema,
  daily: z.array(activityDaySchema),
  currentTotalBalanceMinor: amountMinor,
  asOf: z.iso.datetime(),
});

/** API-44. */
export const customerReportSchema = z.strictObject({
  period: periodSchema,
  currentByStatus: customerStatusCountsSchema,
  newCustomers: z.strictObject({
    total: count,
    daily: z.array(z.strictObject({ date: businessDate, count })),
  }),
  asOf: z.iso.datetime(),
});

/** API-45. `opened` and `closed` count accounts by `createdAt` and `closedAt`. */
export const accountReportSchema = z.strictObject({
  period: periodSchema,
  currentByTypeAndStatus: z.strictObject({
    current: accountStatusCountsSchema,
    savings: accountStatusCountsSchema,
  }),
  currentBalanceByTypeMinor: z.strictObject({ current: amountMinor, savings: amountMinor }),
  opened: count,
  closed: count,
  asOf: z.iso.datetime(),
});

/** API-46: one row per employee with a movement in the period; a minimal identity. */
export const employeeActivitySchema = z.strictObject({
  employee: employeeRefSchema,
  deposits: activitySchema,
  withdrawals: activitySchema,
  transfers: activitySchema,
});

export type Activity = z.infer<typeof activitySchema>;
export type ActivityDay = z.infer<typeof activityDaySchema>;
export type CustomerStatusCounts = z.infer<typeof customerStatusCountsSchema>;
export type FinancialReport = z.infer<typeof financialReportSchema>;
export type CustomerReport = z.infer<typeof customerReportSchema>;
export type AccountReport = z.infer<typeof accountReportSchema>;
export type EmployeeActivity = z.infer<typeof employeeActivitySchema>;
