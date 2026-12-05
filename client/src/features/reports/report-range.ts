/**
 * The report address (D9-10): `/reports?report=…&from=…&to=…`. The range is shared by
 * the tabs; without one it is the last 30 business dates ending today (Asia/Jerusalem).
 */
import { checkDateRange, type DateRangeRules } from '@/components/forms/date-range';
import { addBusinessDays, businessDateOf, isBusinessDate } from '@/lib/dates';
import type { ReportRange } from './report-keys';

export const REPORTS_PATH = '/reports';

export const REPORT_TYPES = ['financial', 'customers', 'accounts', 'employees'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_LABEL: Readonly<Record<ReportType, string>> = {
  financial: 'Financial',
  customers: 'Customers',
  accounts: 'Accounts',
  employees: 'Employee activity',
};

/** BR-RPT-03, OI-15: both dates, `from` on or before `to`, at most 366 days. */
export const REPORT_RANGE_RULES: DateRangeRules = { maxDays: 366, required: true };

export const DEFAULT_REPORT_DAYS = 30;

export function defaultReportRange(now: Date = new Date()): ReportRange {
  const to = businessDateOf(now);
  return { from: addBusinessDays(to, 1 - DEFAULT_REPORT_DAYS), to };
}

export interface ReportAddress {
  report: ReportType;
  range: ReportRange;
  /** The range is valid, so a report may be requested. */
  valid: boolean;
}

/** An unknown report is the financial one; a missing or malformed date is the default. */
export function readReportAddress(params: URLSearchParams, now: Date = new Date()): ReportAddress {
  const report = REPORT_TYPES.find((type) => type === params.get('report')) ?? 'financial';
  const fallback = defaultReportRange(now);
  const given = (key: 'from' | 'to') => {
    const text = params.get(key) ?? '';
    return isBusinessDate(text) ? text : fallback[key];
  };
  const range = { from: given('from'), to: given('to') };
  return {
    report,
    range,
    valid: checkDateRange(range, REPORT_RANGE_RULES).status === 'valid',
  };
}

/** A tab keeps the range in the address, and starts on its first page and default sort. */
export function reportTabPath(report: ReportType, params: URLSearchParams): string {
  const next = new URLSearchParams({ report });
  for (const key of ['from', 'to'] as const) {
    const value = params.get(key);
    if (value !== null) next.set(key, value);
  }
  return `${REPORTS_PATH}?${next.toString()}`;
}
