/** API-47. Filters and paging live in the address; nothing is stored in the browser. */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { SortOrder } from '@/components/data-table/data-table-features';
import { useApiClient } from '@/features/auth/session-context';
import { pageSchema } from '@/lib/api-client';
import { auditLogSchema } from './audit-model';

export const AUDIT_SORT_FIELDS = ['createdAt'] as const;
export type AuditSortField = (typeof AUDIT_SORT_FIELDS)[number];

export interface AuditListParams {
  page: number;
  pageSize: number;
  order: SortOrder;
  entityType?: string | undefined;
  entityId?: string | undefined;
  action?: string | undefined;
  employeeId?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

export const auditKeys = {
  all: ['audit-logs'] as const,
  list: (params: AuditListParams) => ['audit-logs', 'list', params] as const,
};

const auditPageSchema = pageSchema(auditLogSchema);

export function auditListPath(params: AuditListParams): `/${string}` {
  const search = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    sort: 'createdAt',
    order: params.order,
  });
  // `entityId` is sent only together with `entityType` (AUD-01).
  const optional: [string, string | undefined][] = [
    ['entityType', params.entityType],
    ['entityId', params.entityType === undefined ? undefined : params.entityId],
    ['action', params.action],
    ['employeeId', params.employeeId],
    ['from', params.from],
    ['to', params.to],
  ];
  for (const [key, value] of optional) {
    if (value !== undefined && value !== '') search.set(key, value);
  }
  return `/audit-logs?${search.toString()}`;
}

export function useAuditList(params: AuditListParams) {
  const api = useApiClient();
  return useQuery({
    queryKey: auditKeys.list(params),
    queryFn: ({ signal }) =>
      api.request(auditListPath(params), { schema: auditPageSchema, envelope: true, signal }),
    placeholderData: keepPreviousData,
  });
}
