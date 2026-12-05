/**
 * Reads of the reports (API-43 to 46). A changed range or page keeps the previous
 * figures on screen, marked as updating, until the new ones arrive (RPT-01 to 04).
 * Nothing is requested for an invalid range: the page does not mount the report.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useApiClient } from '@/features/auth/session-context';
import { type EmployeeReportParams, type ReportRange, reportKeys } from './report-keys';
import {
  accountReportSchema,
  customerReportSchema,
  employeeReportPageSchema,
  financialReportSchema,
} from './report-model';

function rangeQuery(range: ReportRange): string {
  return new URLSearchParams({ from: range.from, to: range.to }).toString();
}

export function useFinancialReport(range: ReportRange) {
  const api = useApiClient();
  return useQuery({
    queryKey: reportKeys.financial(range),
    queryFn: ({ signal }) =>
      api.request(`/reports/financial?${rangeQuery(range)}`, {
        schema: financialReportSchema,
        signal,
      }),
    placeholderData: keepPreviousData,
  });
}

export function useCustomerReport(range: ReportRange) {
  const api = useApiClient();
  return useQuery({
    queryKey: reportKeys.customers(range),
    queryFn: ({ signal }) =>
      api.request(`/reports/customers?${rangeQuery(range)}`, {
        schema: customerReportSchema,
        signal,
      }),
    placeholderData: keepPreviousData,
  });
}

export function useAccountReport(range: ReportRange) {
  const api = useApiClient();
  return useQuery({
    queryKey: reportKeys.accounts(range),
    queryFn: ({ signal }) =>
      api.request(`/reports/accounts?${rangeQuery(range)}`, {
        schema: accountReportSchema,
        signal,
      }),
    placeholderData: keepPreviousData,
  });
}

export function employeeReportPath(params: EmployeeReportParams): `/${string}` {
  const query = new URLSearchParams({
    from: params.from,
    to: params.to,
    page: String(params.page),
    pageSize: String(params.pageSize),
    sort: params.sort,
    order: params.order,
  });
  return `/reports/employees?${query.toString()}`;
}

export function useEmployeeReport(params: EmployeeReportParams) {
  const api = useApiClient();
  return useQuery({
    queryKey: reportKeys.employees(params),
    queryFn: ({ signal }) =>
      api.request(employeeReportPath(params), {
        schema: employeeReportPageSchema,
        envelope: true,
        signal,
      }),
    placeholderData: keepPreviousData,
  });
}
