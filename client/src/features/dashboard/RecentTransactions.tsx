import { ReceiptText } from 'lucide-react';
import { useId } from 'react';
import { useLocation } from 'react-router';
import { DataTable } from '@/components/data-table/DataTable';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { Card } from '@/components/ui/card';
import { TextLink } from '@/components/ui/link';
import { TRANSACTIONS_PATH, transactionPath } from '@/features/transactions/transaction-api';
import { RECENT_LIMIT, useRecentTransactions } from './dashboard-api';
import { requestIdOf } from './dashboard-text';
import { RECENT_COLUMNS } from './recent-columns';

const TITLE = 'Recent transactions';

/**
 * DSH-01 recent transactions (API-42), newest first. Mounted only with
 * `transactions.view`. A row opens TXN-02 over the list, which returns here, as the
 * account and customer pages do.
 */
export function RecentTransactions() {
  const location = useLocation();
  const headingId = useId();
  const query = useRecentTransactions({ enabled: true });
  const rows = query.data;

  if (query.isError) {
    return (
      <Card title={TITLE}>
        <ErrorState
          headingLevel={3}
          title="Recent transactions could not be loaded"
          requestId={requestIdOf(query.error)}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      </Card>
    );
  }
  if (!rows) return <LoadingSkeleton count={RECENT_LIMIT} />;
  if (rows.length === 0) {
    return (
      <Card title={TITLE}>
        <EmptyState
          icon={ReceiptText}
          headingLevel={3}
          title="No transactions yet"
          description="The latest transactions appear here."
        />
      </Card>
    );
  }

  return (
    // Not a landmark: the table's own region already carries the name (axe landmark-unique).
    <div>
      <DataTable
        caption={TITLE}
        columns={RECENT_COLUMNS}
        rows={rows}
        getRowId={(transaction) => transaction.id}
        getRowLink={(transaction) => ({
          to: transactionPath(transaction.id),
          state: { returnTo: `${location.pathname}${location.search}` },
        })}
        skeletonRows={RECENT_LIMIT}
        empty={{
          title: 'No transactions yet',
          description: 'The latest transactions appear here.',
        }}
        header={
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-4 pb-2 sm:px-5 sm:pt-5">
            <h2 id={headingId}>{TITLE}</h2>
            <TextLink to={TRANSACTIONS_PATH}>View all transactions</TextLink>
          </div>
        }
      />
    </div>
  );
}
