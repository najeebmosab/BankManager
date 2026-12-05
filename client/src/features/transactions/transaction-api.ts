/**
 * Reads of the financial screens: API-23 (list), API-24 (details), API-15 (a customer's
 * movements), and API-52 (the employee's own pending operation). A transaction-number
 * search is not personal data, so it may appear in the address and in query keys.
 * Nothing is persisted: the query cache lives in memory and is cleared at sign-out.
 */
import { keepPreviousData, type QueryClient, useQuery } from '@tanstack/react-query';
import type { SortOrder } from '@/components/data-table/data-table-features';
import { accountKeys } from '@/features/accounts/account-api';
import { refreshFigures } from '@/features/dashboard/dashboard-keys';
import { useApiClient } from '@/features/auth/session-context';
import { type ApiClient, pageSchema } from '@/lib/api-client';
import {
  pendingOperationSchema,
  transactionSchema,
  type TransactionType,
} from './transaction-model';

export const TRANSACTION_SORT_FIELDS = ['createdAt', 'amountMinor'] as const;
export type TransactionSortField = (typeof TRANSACTION_SORT_FIELDS)[number];

export interface TransactionListParams {
  page: number;
  pageSize: number;
  sort: TransactionSortField;
  order: SortOrder;
  search: string;
  type?: TransactionType | undefined;
  accountId?: string | undefined;
  performedBy?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

export interface CustomerTransactionParams {
  page: number;
  pageSize: number;
  sort: TransactionSortField;
  order: SortOrder;
  type?: TransactionType | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

export const transactionKeys = {
  all: ['transactions'] as const,
  list: (params: TransactionListParams) => ['transactions', 'list', params] as const,
  detail: (id: string) => ['transactions', 'detail', id] as const,
  ofCustomer: (customerId: string, params: CustomerTransactionParams) =>
    ['transactions', 'customer', customerId, params] as const,
  /** Not under `all`: its refresh is decided separately (see `refreshAfterFinancial`). */
  pending: ['financial-operations', 'pending'] as const,
};

const transactionPageSchema = pageSchema(transactionSchema);

export const TRANSACTIONS_PATH = '/transactions';
export const RECOVERY_PATH = '/transactions/unresolved';

export const transactionPath = (id: string): `/${string}` =>
  `${TRANSACTIONS_PATH}/${encodeURIComponent(id)}`;

/** CUS-04: the Transactions section of a customer profile. */
export const customerTransactionsPath = (customerId: string): string =>
  `/customers/${encodeURIComponent(customerId)}?section=transactions`;

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  return search.toString();
}

export function transactionListPath(params: TransactionListParams): `/${string}` {
  return `${TRANSACTIONS_PATH}?${query({
    page: params.page,
    pageSize: params.pageSize,
    sort: params.sort,
    order: params.order,
    search: params.search.trim(),
    type: params.type,
    accountId: params.accountId,
    performedBy: params.performedBy,
    from: params.from,
    to: params.to,
  })}`;
}

/** API-15. It accepts no search. */
export function customerTransactionListPath(
  customerId: string,
  params: CustomerTransactionParams,
): `/${string}` {
  return `/customers/${encodeURIComponent(customerId)}/transactions?${query({
    page: params.page,
    pageSize: params.pageSize,
    sort: params.sort,
    order: params.order,
    type: params.type,
    from: params.from,
    to: params.to,
  })}`;
}

/** API-23. Filter changes keep the previous rows, marked as updating (TXN-01). */
export function useTransactionList(params: TransactionListParams) {
  const api = useApiClient();
  return useQuery({
    queryKey: transactionKeys.list(params),
    queryFn: ({ signal }) =>
      api.request(transactionListPath(params), {
        schema: transactionPageSchema,
        envelope: true,
        signal,
      }),
    placeholderData: keepPreviousData,
  });
}

/** API-24. `enabled: false` sends nothing, for example for a malformed identifier. */
export function useTransaction(id: string, options: { enabled?: boolean } = {}) {
  const api = useApiClient();
  return useQuery({
    queryKey: transactionKeys.detail(id),
    queryFn: ({ signal }) =>
      api.request(transactionPath(id), { schema: transactionSchema, signal }),
    enabled: options.enabled ?? true,
  });
}

/** API-15 (`customers.view` and `transactions.view`). */
export function useCustomerTransactions(
  customerId: string,
  params: CustomerTransactionParams,
  options: { enabled?: boolean } = {},
) {
  const api = useApiClient();
  return useQuery({
    queryKey: transactionKeys.ofCustomer(customerId, params),
    queryFn: ({ signal }) =>
      api.request(customerTransactionListPath(customerId, params), {
        schema: transactionPageSchema,
        envelope: true,
        signal,
      }),
    enabled: options.enabled ?? true,
    placeholderData: keepPreviousData,
  });
}

/**
 * API-52: the employee's own pending operation (FD-02). Read on mount, on window focus,
 * and after every financial request. Always fresh. On a failed read the last answer is
 * kept by the query, so a warning never disappears because the server could not be
 * asked (delta §4).
 */
export async function fetchPendingOperation(api: ApiClient, signal?: AbortSignal) {
  const answer = await api.request('/transactions/operations/pending', {
    schema: pendingOperationSchema,
    ...(signal ? { signal } : {}),
  });
  return answer.operation;
}

export function usePendingOperation(options: { enabled?: boolean } = {}) {
  const api = useApiClient();
  return useQuery({
    queryKey: transactionKeys.pending,
    queryFn: ({ signal }) => fetchPendingOperation(api, signal),
    staleTime: 0,
    refetchOnWindowFocus: 'always',
    enabled: options.enabled ?? true,
  });
}

/**
 * After any financial request, whatever its outcome: balances, histories, lists, the
 * pending operation, and the overview and report figures (D9-12) are read again. Not
 * awaited by the caller's result.
 */
export function refreshAfterFinancial(queryClient: QueryClient): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: transactionKeys.all }),
    queryClient.invalidateQueries({ queryKey: transactionKeys.pending }),
    queryClient.invalidateQueries({ queryKey: accountKeys.all }),
    refreshFigures(queryClient),
  ]).then(() => undefined);
}
