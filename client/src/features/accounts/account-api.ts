/**
 * API-14 and API-16 to API-22 through the session's client. An account-number search is
 * not personal data, so it may appear in the address and in query keys (ACC-01).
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
import {
  type Account,
  type AccountAnswer,
  accountAnswerSchema,
  accountSchema,
  type AccountSortField,
  type AccountStatus,
  type AccountType,
  type CustomerAccountSortField,
  type HistorySortField,
  isAccount,
  type LifecycleAction,
  transactionSchema,
  type TransactionType,
} from './account-model';

export interface AccountListParams {
  page: number;
  pageSize: number;
  sort: AccountSortField;
  order: SortOrder;
  search: string;
  status?: AccountStatus | undefined;
  accountType?: AccountType | undefined;
  customerId?: string | undefined;
}

export interface CustomerAccountParams {
  page: number;
  pageSize: number;
  sort: CustomerAccountSortField;
  order: SortOrder;
  status?: AccountStatus | undefined;
}

export interface HistoryParams {
  page: number;
  pageSize: number;
  sort: HistorySortField;
  order: SortOrder;
  type?: TransactionType | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

export const accountKeys = {
  all: ['accounts'] as const,
  list: (params: AccountListParams) => ['accounts', 'list', params] as const,
  detail: (id: string) => ['accounts', 'detail', id] as const,
  history: (id: string, params: HistoryParams) => ['accounts', 'history', id, params] as const,
  ofCustomer: (customerId: string, params: CustomerAccountParams) =>
    ['accounts', 'customer', customerId, params] as const,
};

const accountPageSchema = pageSchema(accountSchema);
const transactionPageSchema = pageSchema(transactionSchema);

export const accountPath = (id: string): `/${string}` => `/accounts/${encodeURIComponent(id)}`;

/** The history section of an account (ACC-03). */
export const accountHistoryPath = (id: string): `/${string}` =>
  `${accountPath(id)}?section=transactions`;

/** The account list filtered by one customer (ACC-01 `customer-filtered`). */
export const customerAccountsListPath = (customerId: string): string =>
  `/accounts?${new URLSearchParams({ customerId }).toString()}`;

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  return search.toString();
}

export function accountListPath(params: AccountListParams): `/${string}` {
  return `/accounts?${query({
    page: params.page,
    pageSize: params.pageSize,
    sort: params.sort,
    order: params.order,
    search: params.search.trim(),
    status: params.status,
    accountType: params.accountType,
    customerId: params.customerId,
  })}`;
}

/** API-14. It accepts no search (D7-12). */
export function customerAccountsPath(
  customerId: string,
  params: CustomerAccountParams,
): `/${string}` {
  return `/customers/${encodeURIComponent(customerId)}/accounts?${query({
    page: params.page,
    pageSize: params.pageSize,
    sort: params.sort,
    order: params.order,
    status: params.status,
  })}`;
}

/** API-22. It accepts no search (D7-12). */
export function historyPath(id: string, params: HistoryParams): `/${string}` {
  return `${accountPath(id)}/transactions?${query({
    page: params.page,
    pageSize: params.pageSize,
    sort: params.sort,
    order: params.order,
    type: params.type,
    from: params.from,
    to: params.to,
  })}`;
}

/** API-16. Filter changes keep the previous rows, marked as updating (ACC-01). */
export function useAccountList(params: AccountListParams) {
  const api = useApiClient();
  return useQuery({
    queryKey: accountKeys.list(params),
    queryFn: ({ signal }) =>
      api.request(accountListPath(params), { schema: accountPageSchema, envelope: true, signal }),
    placeholderData: keepPreviousData,
  });
}

function fetchAccount(api: ApiClient, id: string, signal?: AbortSignal) {
  return api.request(accountPath(id), { schema: accountSchema, ...(signal ? { signal } : {}) });
}

/** API-17. `enabled: false` sends nothing, for example for a malformed identifier. */
export function useAccount(id: string, options: { enabled?: boolean } = {}) {
  const api = useApiClient();
  return useQuery({
    queryKey: accountKeys.detail(id),
    queryFn: ({ signal }) => fetchAccount(api, id, signal),
    enabled: options.enabled ?? true,
  });
}

/** A fresh read of one account, after an answer that did not settle the outcome. */
export function useRecheckAccount(): (id: string) => Promise<Account> {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return (id) =>
    queryClient.query({
      queryKey: accountKeys.detail(id),
      queryFn: ({ signal }) => fetchAccount(api, id, signal),
      staleTime: 0,
    });
}

/**
 * API-14 (`customers.view` and `accounts.view`). `enabled: false` sends nothing, so a
 * section the person may not open requests nothing.
 */
export function useCustomerAccounts(
  customerId: string,
  params: CustomerAccountParams,
  options: { enabled?: boolean } = {},
) {
  const api = useApiClient();
  return useQuery({
    queryKey: accountKeys.ofCustomer(customerId, params),
    queryFn: ({ signal }) =>
      api.request(customerAccountsPath(customerId, params), {
        schema: accountPageSchema,
        envelope: true,
        signal,
      }),
    enabled: options.enabled ?? true,
    placeholderData: keepPreviousData,
  });
}

/** The largest page of one customer's accounts, newest first, read fresh (API-14). */
export function useReadCustomerAccounts(): (customerId: string) => Promise<Account[]> {
  const api = useApiClient();
  return async (customerId) => {
    const page = await api.request(
      customerAccountsPath(customerId, {
        page: 1,
        pageSize: 100,
        sort: 'createdAt',
        order: 'desc',
      }),
      { schema: accountPageSchema, envelope: true },
    );
    return page.data;
  };
}

/** API-22 (`accounts.view` and `transactions.view`). */
export function useAccountHistory(
  id: string,
  params: HistoryParams,
  options: { enabled?: boolean } = {},
) {
  const api = useApiClient();
  return useQuery({
    queryKey: accountKeys.history(id, params),
    queryFn: ({ signal }) =>
      api.request(historyPath(id, params), {
        schema: transactionPageSchema,
        envelope: true,
        signal,
      }),
    enabled: options.enabled ?? true,
    placeholderData: keepPreviousData,
  });
}

/**
 * Lists and records are refreshed after every attempt, whatever its outcome; so are the
 * account figures of the overview and the reports.
 */
export function refreshAccounts(queryClient: QueryClient): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: accountKeys.all }),
    refreshFigures(queryClient),
  ]).then(() => undefined);
}

export type AccountChange =
  /** Only the customer and the type: no balance, currency, number, or status (BR-ACC-02). */
  | { kind: 'open'; customerId: string; accountType: AccountType }
  /** No request body (API-19 to API-21). */
  | { kind: LifecycleAction; id: string };

/** API-18 to API-21. Never retried (query client default). */
export function useAccountChange() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: AccountChange): Promise<AccountAnswer> =>
      change.kind === 'open'
        ? api.request('/accounts', {
            schema: accountAnswerSchema,
            method: 'POST',
            body: { customerId: change.customerId, accountType: change.accountType },
          })
        : api.request(`${accountPath(change.id)}/${change.kind}`, {
            schema: accountAnswerSchema,
            method: 'POST',
          }),
    onSuccess: (answer) => {
      // Only the full form may stand in for a record (D7-04).
      if (isAccount(answer)) queryClient.setQueryData(accountKeys.detail(answer.id), answer);
    },
    // Not awaited: the dialog answers as soon as the server did.
    onSettled: () => {
      void refreshAccounts(queryClient);
    },
  });
}
