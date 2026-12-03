import { RefreshCw } from 'lucide-react';
import { Money } from '@/components/data-display/Money';
import { Button } from '@/components/ui/button';
import { TextLink } from '@/components/ui/link';
import { StatusBadge } from '@/components/ui/status-badge';
import { ApiError } from '@/lib/api-error';
import { accountPath, type CustomerAccountParams, useCustomerAccounts } from './account-api';

const OPEN: Omit<CustomerAccountParams, 'status'> = {
  page: 1,
  pageSize: 100,
  sort: 'createdAt',
  order: 'desc',
};

/**
 * CUS-D5 `blocked-open-accounts`: the customer's active and frozen accounts (API-14).
 * Mount it only for an actor holding `accounts.view`; without it nothing is requested.
 */
export function OpenAccountsList({ customerId }: { customerId: string }) {
  const active = useCustomerAccounts(customerId, { ...OPEN, status: 'active' });
  const frozen = useCustomerAccounts(customerId, { ...OPEN, status: 'frozen' });
  const failed = [active, frozen].find((query) => query.isError);

  if (failed) {
    const { error } = failed;
    return (
      <div className="space-y-2">
        <p role="status">The open accounts could not be listed.</p>
        {error instanceof ApiError ? <p>Request ID {error.requestId}</p> : null}
        <Button
          size="sm"
          loading={active.isFetching || frozen.isFetching}
          loadingText="Trying again…"
          onClick={() => {
            if (active.isError) void active.refetch();
            if (frozen.isError) void frozen.refetch();
          }}
        >
          <RefreshCw aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  if (active.data === undefined || frozen.data === undefined) {
    return <p role="status">Loading the open accounts…</p>;
  }

  const accounts = [...active.data.data, ...frozen.data.data];
  const total = active.data.pagination.totalItems + frozen.data.pagination.totalItems;
  if (accounts.length === 0) {
    // Closed meanwhile: the request may now succeed.
    return <p>No open account is listed now. Close this dialog and try again.</p>;
  }

  return (
    <>
      <ul aria-label="Open accounts" className="divide-y divide-border-subtle">
        {accounts.map((account) => (
          <li key={account.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <TextLink to={accountPath(account.id)}>
              <span className="tabular-nums">{account.accountNumber}</span>
            </TextLink>
            <StatusBadge kind="account" status={account.status} />
            <Money minor={account.balanceMinor} className="ml-auto" />
          </li>
        ))}
      </ul>
      {total > accounts.length ? (
        <p className="text-fg-muted">
          {String(total - accounts.length)} more are listed in the customer’s Accounts section.
        </p>
      ) : null}
    </>
  );
}
