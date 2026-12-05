/**
 * API-09 to API-13 through the session's client. Query keys hold record identifiers and
 * non-personal list parameters only: a search term is replaced by an opaque reference,
 * so no name, national ID, email, or phone ever appears in a query key.
 */
import {
  keepPreviousData,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { SortOrder } from '@/components/data-table/data-table-features';
import { useApiClient } from '@/features/auth/session-context';
import { refreshFigures } from '@/features/dashboard/dashboard-keys';
import type { ApiClient } from '@/lib/api-client';
import { pageSchema } from '@/lib/api-client';
import type { CustomerFormValues } from './customer-form-schemas';
import {
  type CustomerAnswer,
  customerAnswerSchema,
  type CustomerDetail,
  customerDetailSchema,
  customerListItemSchema,
  type CustomerSortField,
  type CustomerStatus,
  isDetail,
} from './customer-model';
import { searchReference } from './search-reference';

export { forgetSearchReference, searchReference } from './search-reference';

export interface CustomerListParams {
  page: number;
  pageSize: number;
  sort: CustomerSortField;
  order: SortOrder;
  search: string;
  status?: CustomerStatus | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

export const customerKeys = {
  all: ['customers'] as const,
  lists: ['customers', 'list'] as const,
  list: ({ search, ...rest }: CustomerListParams) =>
    ['customers', 'list', { ...rest, searchRef: searchReference(search) }] as const,
  details: ['customers', 'detail'] as const,
  detail: (id: string) => ['customers', 'detail', id] as const,
};

const customerPageSchema = pageSchema(customerListItemSchema);

export function customerListPath(params: CustomerListParams): `/${string}` {
  const query = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    sort: params.sort,
    order: params.order,
  });
  const search = params.search.trim();
  if (search !== '') query.set('search', search);
  if (params.status) query.set('status', params.status);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  return `/customers?${query.toString()}`;
}

export const customerPath = (id: string): `/${string}` => `/customers/${encodeURIComponent(id)}`;

/** The Accounts section of the profile (CUS-03). */
export const customerAccountsPath = (id: string): string => `${customerPath(id)}?section=accounts`;

export function useCustomerList(params: CustomerListParams) {
  const api = useApiClient();
  return useQuery({
    queryKey: customerKeys.list(params),
    queryFn: ({ signal }) =>
      // The whole envelope, so the table shows the server's totals.
      api.request(customerListPath(params), {
        schema: customerPageSchema,
        envelope: true,
        signal,
      }),
    // Filter changes keep the previous rows, marked as updating (CUS-01).
    placeholderData: keepPreviousData,
  });
}

function fetchDetail(api: ApiClient, id: string, signal?: AbortSignal) {
  return api.request(customerPath(id), {
    schema: customerDetailSchema,
    ...(signal ? { signal } : {}),
  });
}

/**
 * API-10. `enabled: false` sends nothing, for example for a malformed identifier;
 * `fresh` reads the record again even when a copy is cached (CUS-D2).
 */
export function useCustomer(id: string, options: { enabled?: boolean; fresh?: boolean } = {}) {
  const api = useApiClient();
  return useQuery({
    queryKey: customerKeys.detail(id),
    queryFn: ({ signal }) => fetchDetail(api, id, signal),
    enabled: options.enabled ?? true,
    ...(options.fresh ? { refetchOnMount: 'always' as const } : {}),
  });
}

/** A fresh read of one record, after an answer that did not settle the outcome. */
export function useRecheckCustomer(): (id: string) => Promise<CustomerDetail> {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return (id) =>
    queryClient.query({
      queryKey: customerKeys.detail(id),
      queryFn: ({ signal }) => fetchDetail(api, id, signal),
      staleTime: 0,
    });
}

/**
 * After an unknown outcome of API-11: the customer that holds exactly this national ID,
 * or `null`. Not a query: the national ID must not become a query key. A nine-digit term
 * matches national IDs exactly, but may also be the start of a phone number or another
 * field, so each candidate is confirmed against its full record (API-10). The largest
 * page is read (G3-QA-11); a miss beyond it is still safe, because a resend of the same
 * national ID is refused by the unique index, never duplicated.
 */
export function useFindByNationalId(): (nationalId: string) => Promise<CustomerDetail | null> {
  const api = useApiClient();
  return async (nationalId) => {
    const query = new URLSearchParams({
      page: '1',
      pageSize: '100',
      sort: 'createdAt',
      order: 'desc',
      search: nationalId,
    });
    const page = await api.request(`/customers?${query.toString()}`, {
      schema: customerPageSchema,
      envelope: true,
    });
    const suffix = nationalId.slice(-4);
    const candidates = page.data.filter((customer) => customer.nationalId.endsWith(suffix));
    for (const candidate of candidates) {
      const record = await fetchDetail(api, candidate.id);
      if (record.nationalId === nationalId) return record;
    }
    return null;
  };
}

/**
 * Lists and records are refreshed after every attempt, whatever its outcome; so are the
 * customer figures of the overview and the reports.
 */
export function refreshCustomers(queryClient: QueryClient): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: customerKeys.all }),
    refreshFigures(queryClient),
  ]).then(() => undefined);
}

/** The changed fields of an edit. */
export type UpdateCustomerBody = Partial<CustomerFormValues>;

export type CustomerChange =
  | { kind: 'create'; body: CustomerFormValues }
  /**
   * `expectedUpdatedAt`: the `updatedAt` of the record the form was prepared from. The
   * server refuses the edit with CONCURRENT_MODIFICATION when the record has changed
   * since (P6-03).
   */
  | { kind: 'update'; id: string; expectedUpdatedAt: string; body: UpdateCustomerBody }
  | { kind: 'status'; id: string; status: CustomerStatus };

/** API-11 to API-13. Never retried (query client default). */
export function useCustomerChange() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: CustomerChange): Promise<CustomerAnswer> => {
      switch (change.kind) {
        case 'create':
          return api.request('/customers', {
            schema: customerAnswerSchema,
            method: 'POST',
            body: change.body,
          });
        case 'update':
          return api.request(customerPath(change.id), {
            schema: customerAnswerSchema,
            method: 'PATCH',
            body: { ...change.body, expectedUpdatedAt: change.expectedUpdatedAt },
          });
        case 'status':
          return api.request(`${customerPath(change.id)}/status`, {
            schema: customerAnswerSchema,
            method: 'PATCH',
            body: { status: change.status },
          });
      }
    },
    onSuccess: (customer) => {
      // Only the detail form may stand in for a record (I-01, P6-04).
      if (isDetail(customer)) queryClient.setQueryData(customerKeys.detail(customer.id), customer);
    },
    // Not awaited: the dialog answers as soon as the server did.
    onSettled: () => {
      void refreshCustomers(queryClient);
    },
  });
}
