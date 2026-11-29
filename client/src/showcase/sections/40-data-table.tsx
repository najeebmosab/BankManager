import { ArrowDownToLine, Plus, Snowflake } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { DateCell, MoneyCell, StackedCell, TextCell } from '@/components/data-table/cells';
import { DataTable } from '@/components/data-table/DataTable';
import {
  createDataTableColumns,
  NUMERIC_COLUMN,
} from '@/components/data-table/data-table-features';
import { defineSelectFilter } from '@/components/data-table/filter-bar';
import { FilterBar } from '@/components/data-table/FilterBar';
import { parseListParams, writeListParams } from '@/components/data-table/list-params';
import { useListSearchParams } from '@/components/data-table/use-list-search-params';
import { Button } from '@/components/ui/button';
import type { MenuItem } from '@/components/ui/dropdown-menu-items';
import { LiveRegion } from '@/components/ui/live-region';
import { StatusBadge } from '@/components/ui/status-badge';
import { PermissionContext, type PermissionKey } from '@/lib/permissions';
import { Demo } from '@/showcase/Demo';
import {
  ACCOUNT_LIST,
  type AccountPage,
  listAccounts,
  type SampleAccount,
} from './40-data-table-fixtures';

const DELAY_MS = 600;

const TYPE_LABELS = { current: 'Current', savings: 'Savings' } as const;

const column = createDataTableColumns<SampleAccount>();
const columns = column.columns([
  column.accessor('accountNumber', {
    header: 'Account',
    cell: (info) => <span className="whitespace-nowrap">{info.getValue()}</span>,
  }),
  column.accessor('customerName', {
    header: 'Customer',
    meta: { recordOrder: 2, permissions: ['customers.view'] },
    cell: ({ row }) => (
      <StackedCell primary={row.original.customerName} secondary={row.original.customerNumber} />
    ),
  }),
  column.accessor('accountType', {
    header: 'Type',
    meta: { priority: 2, recordOrder: 3 },
    cell: (info) => <TextCell value={TYPE_LABELS[info.getValue()]} />,
  }),
  column.accessor('status', {
    header: 'Status',
    meta: { record: 'badge' },
    cell: (info) => <StatusBadge kind="account" status={info.getValue()} />,
  }),
  column.accessor('createdAt', {
    header: 'Opened',
    meta: { priority: 2, recordOrder: 4 },
    sortDescFirst: true,
    cell: (info) => <DateCell iso={info.getValue()} />,
  }),
  column.accessor('balanceMinor', {
    header: 'Balance',
    meta: { ...NUMERIC_COLUMN, recordOrder: 1 },
    cell: (info) => <MoneyCell minor={info.getValue()} />,
  }),
]);

const ALL_PERMISSIONS: ReadonlySet<PermissionKey> = new Set([
  'accounts.view',
  'accounts.create',
  'accounts.freeze',
  'customers.view',
  'transactions.deposit',
]);
const VIEW_ONLY: ReadonlySet<PermissionKey> = new Set(['accounts.view']);

type Scenario = 'data' | 'empty' | 'error';

interface Result {
  key: string;
  page: AccountPage | undefined;
  failed: boolean;
}

function AccountList({ onMessage }: { onMessage: (message: string) => void }) {
  const list = useListSearchParams(ACCOUNT_LIST);
  const [params] = useSearchParams();
  const [scenario, setScenario] = useState<Scenario>('data');
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result>();
  const { state } = list;
  const query = writeListParams(ACCOUNT_LIST, state).toString();
  const key = `${scenario} ${String(attempt)} ${query}`;

  // The fake request. A real list uses the query cache and keeps previous data.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const request = parseListParams(ACCOUNT_LIST, new URLSearchParams(query));
      setResult({
        key,
        failed: scenario === 'error',
        page:
          scenario === 'error'
            ? undefined
            : listAccounts(request, scenario === 'empty' ? [] : undefined),
      });
    }, DELAY_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [key, query, scenario]);

  const waiting = result?.key !== key;
  const page = result?.page;
  const updating = waiting && page !== undefined;
  const { filters } = state;
  const clearAll = () => {
    list.clear();
  };

  const rowActions = (account: SampleAccount): MenuItem[] =>
    account.status !== 'active'
      ? []
      : [
          {
            id: 'deposit',
            label: 'Deposit',
            icon: ArrowDownToLine,
            permissions: ['transactions.deposit'],
            onSelect: () => {
              onMessage(`Deposit to ${account.accountNumber} (simulated)`);
            },
          },
          {
            id: 'freeze',
            label: 'Freeze account',
            icon: Snowflake,
            destructive: true,
            permissions: ['accounts.freeze'],
            onSelect: () => {
              onMessage(`Freeze ${account.accountNumber} (simulated)`);
            },
          },
        ];

  return (
    <>
      <div role="group" aria-label="Simulated server" className="flex flex-wrap gap-2">
        {(
          [
            ['data', 'Server has data'],
            ['empty', 'Server has no records'],
            ['error', 'Server fails'],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            size="sm"
            variant={scenario === value ? 'primary' : 'secondary'}
            aria-pressed={scenario === value}
            onClick={() => {
              setResult(undefined);
              setScenario(value);
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      <FilterBar
        updating={updating}
        search={{
          label: 'Search accounts by number',
          placeholder: 'Account number',
          value: state.search,
          onSearch: (search) => {
            list.update({ search });
          },
        }}
        filters={[
          defineSelectFilter({
            id: 'status',
            label: 'Status',
            allLabel: 'All statuses',
            options: [
              { value: 'active', label: 'Active' },
              { value: 'frozen', label: 'Frozen' },
              { value: 'closed', label: 'Closed' },
            ],
            value: filters.status,
            onChange: (status) => {
              list.update({ filters: { status } });
            },
          }),
          defineSelectFilter({
            id: 'type',
            label: 'Type',
            allLabel: 'All types',
            options: [
              { value: 'current', label: TYPE_LABELS.current },
              { value: 'savings', label: TYPE_LABELS.savings },
            ],
            value: filters.type,
            onChange: (type) => {
              list.update({ filters: { type } });
            },
          }),
        ]}
        chips={
          filters.customerId === undefined
            ? []
            : [
                {
                  id: 'customer',
                  label: `Customer: ${filters.customerId}`,
                  onRemove: () => {
                    list.update({ filters: { customerId: undefined } });
                  },
                },
              ]
        }
        onClearAll={clearAll}
      />
      <Button
        size="sm"
        className="self-start"
        onClick={() => {
          list.update({ filters: { customerId: 'CUS-SAMPLE02' } });
        }}
      >
        Arrive with a customer filter
      </Button>
      <DataTable
        caption="Accounts"
        columns={columns}
        rows={page?.items}
        getRowId={(account) => account.id}
        getRowLink={(account) => {
          const search = new URLSearchParams(params);
          search.set('open', account.id);
          return { to: { search: search.toString() } };
        }}
        rowActions={{
          label: (account) => `Actions for ${account.accountNumber}`,
          items: rowActions,
        }}
        sorting={{
          fields: ACCOUNT_LIST.sortFields,
          value: state.sort,
          onChange: (sort) => {
            list.update({ sort });
          },
        }}
        pagination={{
          page: state.page,
          pageSize: state.pageSize,
          total: page?.total ?? 0,
          onPageChange: (next) => {
            list.update({ page: next });
          },
          onPageSizeChange: (pageSize) => {
            list.update({ pageSize });
          },
        }}
        updating={updating}
        error={
          result?.failed
            ? {
                requestId: 'req_sample_accounts',
                retrying: waiting,
                onRetry: () => {
                  setAttempt((value) => value + 1);
                },
              }
            : undefined
        }
        empty={{
          title: 'No accounts yet',
          description: 'Accounts appear here after they are opened.',
          actions: (
            <Button variant="primary">
              <Plus aria-hidden="true" />
              Open account
            </Button>
          ),
        }}
        noResults={list.filtered ? { onClear: clearAll } : undefined}
      />
    </>
  );
}

export default function DataTableSection() {
  const [message, setMessage] = useState('');
  const [permitted, setPermitted] = useState(true);

  return (
    <Demo title="Accounts list with a simulated server">
      <Button
        size="sm"
        className="self-start"
        aria-pressed={!permitted}
        onClick={() => {
          setPermitted((value) => !value);
        }}
      >
        {permitted ? 'Show as view-only' : 'Show with all permissions'}
      </Button>
      <LiveRegion visuallyHidden={false} className="text-sm text-fg-secondary">
        {message}
      </LiveRegion>
      <PermissionContext value={permitted ? ALL_PERMISSIONS : VIEW_ONLY}>
        <AccountList onMessage={setMessage} />
      </PermissionContext>
    </Demo>
  );
}
