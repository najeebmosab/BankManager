import { DescriptionList, type DescriptionItem } from '@/components/data-display/DescriptionList';
import { CopyableValue } from '@/components/data-display/CopyableValue';
import { Money } from '@/components/data-display/Money';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader } from '@/components/ui/dialog';
import { DialogBody, DialogFooter } from '@/components/ui/dialog-layout';
import { fullName, OBJECT_ID_PATTERN } from '@/features/customers/customer-model';
import { ApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { useCan } from '@/lib/permissions';
import { SearchX } from 'lucide-react';
import { useTransaction } from './transaction-api';
import { AccountSideCell } from './AccountSideCell';
import { OPERATION_LABEL, type Transaction } from './transaction-model';

/**
 * TXN-02 (API-24): one immutable record. Balance snapshots only when the server returned
 * them (`accounts.view`, OI-07). No edit, delete, or reverse action.
 */
export function TransactionDetailsDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const valid = OBJECT_ID_PATTERN.test(id);
  const query = useTransaction(id, { enabled: valid });
  const transaction = query.data;
  const notFound =
    !valid ||
    (query.error instanceof ApiError &&
      (query.error.code === 'TRANSACTION_NOT_FOUND' || query.error.status === 404));

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent size="md">
        <DialogHeader
          title={
            transaction
              ? `${OPERATION_LABEL[transaction.type]} ${transaction.transactionNumber}`
              : 'Transaction'
          }
          description="Transactions are permanent records. They cannot be edited, deleted, or reversed."
        />
        <DialogBody>
          {notFound ? (
            <EmptyState
              icon={SearchX}
              title="Transaction not found"
              description="It does not exist, or the link is not complete. (TRANSACTION_NOT_FOUND)"
              headingLevel={3}
            />
          ) : query.isError ? (
            <ErrorState
              title="The transaction could not be loaded"
              requestId={query.error instanceof ApiError ? query.error.requestId : undefined}
              retrying={query.isFetching}
              onRetry={() => void query.refetch()}
              headingLevel={3}
            />
          ) : transaction ? (
            <TransactionRecord transaction={transaction} />
          ) : (
            <LoadingSkeleton shape="details" count={5} />
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TransactionRecord({ transaction }: { transaction: Transaction }) {
  const can = useCan();
  const linked = can('accounts.view');
  const snapshot = (accountId: string | undefined) =>
    accountId === undefined
      ? undefined
      : transaction.balanceSnapshots?.find((entry) => entry.accountId === accountId);
  const balances: DescriptionItem[] = [];
  const source = snapshot(transaction.source?.id);
  const destination = snapshot(transaction.destination?.id);
  // Text, never arrows alone (TXN-02 accessibility).
  if (source) {
    balances.push({
      label: 'Source before and after',
      value: `${formatMoney(source.beforeMinor)} before, ${formatMoney(source.afterMinor)} after`,
    });
  }
  if (destination) {
    balances.push({
      label: 'Destination before and after',
      value: `${formatMoney(destination.beforeMinor)} before, ${formatMoney(destination.afterMinor)} after`,
    });
  }

  return (
    <>
      <div className="rounded-card border border-border p-4 text-center">
        <span className="text-sm text-fg-muted">Amount</span>
        <Money minor={transaction.amountMinor} size="xl" />
      </div>
      <Card title="Details" headingLevel={3}>
        <DescriptionList
          columns="single"
          items={[
            {
              label: 'Number',
              value: (
                <CopyableValue value={transaction.transactionNumber} label="transaction number" />
              ),
            },
            {
              label: 'Source',
              value: <AccountSideCell reference={transaction.source} linked={linked} />,
            },
            {
              label: 'Destination',
              value: <AccountSideCell reference={transaction.destination} linked={linked} />,
            },
            {
              label: 'Description',
              value: <span className="wrap-anywhere">{transaction.description}</span>,
            },
            {
              label: 'Employee',
              value: `${fullName(transaction.performedBy)} (${transaction.performedBy.employeeNumber})`,
            },
            { label: 'Date and time', value: formatDateTime(transaction.createdAt) },
          ]}
        />
      </Card>
      {balances.length > 0 ? (
        <Card title="Balances" headingLevel={3}>
          <DescriptionList columns="single" items={balances} />
        </Card>
      ) : null}
    </>
  );
}
