/** Query keys of the reports (RPT-01 to 04), all under one prefix. */
import type { SortOrder } from '@/components/data-table/data-table-features';

export interface ReportRange {
  /** `YYYY-MM-DD` business dates, both included. */
  from: string;
  to: string;
}

export const EMPLOYEE_REPORT_SORT_FIELDS = ['lastName', 'employeeNumber'] as const;
export type EmployeeReportSortField = (typeof EMPLOYEE_REPORT_SORT_FIELDS)[number];

export interface EmployeeReportParams extends ReportRange {
  page: number;
  pageSize: number;
  sort: EmployeeReportSortField;
  order: SortOrder;
}

export const reportKeys = {
  all: ['reports'] as const,
  financial: (range: ReportRange) => ['reports', 'financial', range.from, range.to] as const,
  customers: (range: ReportRange) => ['reports', 'customers', range.from, range.to] as const,
  accounts: (range: ReportRange) => ['reports', 'accounts', range.from, range.to] as const,
  employees: (params: EmployeeReportParams) => ['reports', 'employees', params] as const,
};
