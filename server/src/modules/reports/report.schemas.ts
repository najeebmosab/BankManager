/**
 * Strict query schemas of API-43 to 46 (10 §10, OI-15, OI-24). Unknown or repeated
 * parameters fail. A period is two existing calendar dates, `from ≤ to`, at most
 * 366 dates long, both included (BR-RPT-03).
 */
import { z } from 'zod';
import { calendarDaysInclusive, isCalendarDate } from '../../shared/business-date.js';
import { pagedQueryShape } from '../../shared/list-query.js';

/** OI-15: a report covers at most 366 business dates. */
export const MAX_REPORT_DAYS = 366;

export const EMPLOYEE_REPORT_SORT_FIELDS = ['lastName', 'employeeNumber'] as const;

const businessDateInput = z.string().refine(isCalendarDate);

const periodShape = { from: businessDateInput, to: businessDateInput };

interface Period {
  readonly from: string;
  readonly to: string;
}

/** Checked only for two valid dates: an invalid one is reported on its own field. */
const bothValid = ({ from, to }: Period) => isCalendarDate(from) && isCalendarDate(to);
const ordered = (period: Period) => !bothValid(period) || period.from <= period.to;
const bounded = (period: Period) =>
  !bothValid(period) ||
  period.from > period.to ||
  calendarDaysInclusive(period.from, period.to) <= MAX_REPORT_DAYS;

/** API-43 to 45. */
export const reportPeriodQuerySchema = z
  .strictObject(periodShape)
  .refine(ordered, { path: ['from'] })
  .refine(bounded, { path: ['to'] });

/** API-46: the period and a page; `lastName` ascending by default, `_id` breaks ties. */
export const employeeReportQuerySchema = z
  .strictObject({ ...periodShape, ...pagedQueryShape(EMPLOYEE_REPORT_SORT_FIELDS) })
  .refine(ordered, { path: ['from'] })
  .refine(bounded, { path: ['to'] });

export type ReportPeriodQuery = z.output<typeof reportPeriodQuerySchema>;
export type EmployeeReportQuery = z.output<typeof employeeReportQuerySchema>;
