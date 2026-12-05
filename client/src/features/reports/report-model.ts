/**
 * The shapes of API-43 to 46 (10 §10; field-level detail in the Stage 09 plan §2).
 * Period figures (flows) and current figures (`asOf`, a point-in-time stock) are kept
 * apart (BR-RPT-04). Money is integer agorot, formatted only through `lib/money`.
 */
import { z } from 'zod';
import {
  activitySchema,
  businessDate,
  customersByStatusSchema,
  dailyActivitySchema,
  instant,
  quantity,
} from '@/features/dashboard/dashboard-model';
import { pageSchema } from '@/lib/api-client';

const periodSchema = z.object({ from: businessDate, to: businessDate });

/** API-43. Net external flow is deposits minus withdrawals, and may be negative. */
export const financialReportSchema = z.object({
  period: periodSchema,
  deposits: activitySchema,
  withdrawals: activitySchema,
  netExternalFlowMinor: z.number().int(),
  transfers: activitySchema,
  daily: z.array(dailyActivitySchema),
  currentTotalBalanceMinor: quantity,
  asOf: instant,
});
export type FinancialReport = z.output<typeof financialReportSchema>;

/** API-44. */
export const customerReportSchema = z.object({
  period: periodSchema,
  currentByStatus: customersByStatusSchema,
  newCustomers: z.object({
    total: quantity,
    daily: z.array(z.object({ date: businessDate, count: quantity })),
  }),
  asOf: instant,
});
export type CustomerReport = z.output<typeof customerReportSchema>;

const accountsByStatusSchema = z.object({ active: quantity, frozen: quantity, closed: quantity });

/** API-45. `opened` and `closed` are counts in the period. */
export const accountReportSchema = z.object({
  period: periodSchema,
  currentByTypeAndStatus: z.object({
    current: accountsByStatusSchema,
    savings: accountsByStatusSchema,
  }),
  currentBalanceByTypeMinor: z.object({ current: quantity, savings: quantity }),
  opened: quantity,
  closed: quantity,
  asOf: instant,
});
export type AccountReport = z.output<typeof accountReportSchema>;

/** API-46: the minimal employee reference only (OI-06). */
export const employeeActivitySchema = z.object({
  employee: z.object({
    id: z.string().min(1),
    employeeNumber: z.string(),
    firstName: z.string(),
    lastName: z.string(),
  }),
  deposits: activitySchema,
  withdrawals: activitySchema,
  transfers: activitySchema,
});
export type EmployeeActivity = z.output<typeof employeeActivitySchema>;

export const employeeReportPageSchema = pageSchema(employeeActivitySchema);
