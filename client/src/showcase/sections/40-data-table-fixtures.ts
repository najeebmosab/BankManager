/**
 * Synthetic accounts and a fake in-memory "server" for the data table showcase. It
 * stands in for the real API: it is the only place that sorts, filters, or pages.
 */
import { type ListState, matching, oneOf } from '@/components/data-table/list-params';
import type { ListParamsConfig } from '@/components/data-table/list-params';

export const ACCOUNT_STATUSES = ['active', 'frozen', 'closed'] as const;
export const ACCOUNT_TYPES = ['current', 'savings'] as const;
export const SORT_FIELDS = ['accountNumber', 'createdAt', 'balanceMinor'] as const;

export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];
export type AccountType = (typeof ACCOUNT_TYPES)[number];
export type AccountSortField = (typeof SORT_FIELDS)[number];

export interface SampleAccount {
  id: string;
  accountNumber: string;
  customerName: string;
  customerNumber: string;
  accountType: AccountType;
  status: AccountStatus;
  balanceMinor: number;
  createdAt: string | null;
}

export interface AccountFilters {
  status: AccountStatus;
  type: AccountType;
  customerId: string;
}

export const ACCOUNT_LIST: ListParamsConfig<AccountSortField, AccountFilters> = {
  sortFields: SORT_FIELDS,
  defaultSort: { field: 'createdAt', order: 'desc' },
  // An account number is not personal data, so this search may live in the address.
  search: 'url',
  filters: {
    status: oneOf(ACCOUNT_STATUSES),
    type: oneOf(ACCOUNT_TYPES),
    customerId: matching(/^CUS-SAMPLE\d{2}$/),
  },
};

const NAMES = [
  'Sample Person One',
  'Sample Person Two',
  'Sample Customer With A Deliberately Very Long Family Name-Of-Several-Parts',
  'Sample Person Four',
  'Sample Person Five',
] as const;

export const SAMPLE_ACCOUNTS: readonly SampleAccount[] = Array.from({ length: 63 }, (_, index) => {
  const person = index % NAMES.length;
  const status: AccountStatus = index % 9 === 4 ? 'frozen' : index % 11 === 6 ? 'closed' : 'active';
  return {
    id: `sample-account-${String(index)}`,
    accountNumber: `ACC-SAMPLE${String((index * 37) % 100).padStart(2, '0')}`,
    customerName: NAMES[person] ?? NAMES[0],
    customerNumber: `CUS-SAMPLE${String(person + 1).padStart(2, '0')}`,
    accountType: index % 3 === 0 ? 'savings' : 'current',
    status,
    // The first row shows the largest balance the design must hold: ₪10,000,000.00.
    balanceMinor:
      status === 'closed' ? 0 : index === 0 ? 1_000_000_000 : (index * 7_919_113) % 9_000_000,
    createdAt: index === 3 ? null : new Date(Date.UTC(2026, 9, 28 - index * 3, 9)).toISOString(),
  };
});

export interface AccountPage {
  items: readonly SampleAccount[];
  total: number;
}

export function listAccounts(
  { page, pageSize, sort, search, filters }: ListState<AccountSortField, AccountFilters>,
  source: readonly SampleAccount[] = SAMPLE_ACCOUNTS,
): AccountPage {
  const query = search.trim().toUpperCase();
  const matches = source.filter(
    (account) =>
      account.accountNumber.includes(query) &&
      (filters.status === undefined || account.status === filters.status) &&
      (filters.type === undefined || account.accountType === filters.type) &&
      (filters.customerId === undefined || account.customerNumber === filters.customerId),
  );
  const direction = sort.order === 'asc' ? 1 : -1;
  const sorted = [...matches].sort((a, b) => {
    const compared =
      sort.field === 'balanceMinor'
        ? a.balanceMinor - b.balanceMinor
        : (a[sort.field] ?? '').localeCompare(b[sort.field] ?? '');
    return compared * direction;
  });
  const start = (page - 1) * pageSize;
  return { items: sorted.slice(start, start + pageSize), total: sorted.length };
}
