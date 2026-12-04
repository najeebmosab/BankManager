import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, FileQuestion } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { CopyableValue } from '@/components/data-display/CopyableValue';
import { DescriptionList } from '@/components/data-display/DescriptionList';
import { Money } from '@/components/data-display/Money';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TextLink } from '@/components/ui/link';
import { StatusBadge } from '@/components/ui/status-badge';
import { LinkTabs } from '@/components/ui/tabs';
import { customerPath, useCustomer } from '@/features/customers/customer-api';
import {
  type CustomerStatus,
  fullName,
  OBJECT_ID_PATTERN,
} from '@/features/customers/customer-model';
import { FinancialDialog } from '@/features/transactions/FinancialDialog';
import { startPermissions, type TransactionType } from '@/features/transactions/transaction-model';
import { PageHeader } from '@/layouts/PageHeader';
import { ApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/dates';
import { useCan } from '@/lib/permissions';
import { type AccountDialog, accountActions } from './account-actions';
import { accountHistoryPath, accountPath, useAccount } from './account-api';
import { AccountDialogs } from './AccountDialogs';
import { AccountHistory } from './AccountHistory';
import { type Account, ACCOUNT_TYPE_LABEL } from './account-model';
import { unavailableReason } from './account-reasons';

const BACK = { to: '/accounts', label: 'Accounts' };

/** ACC-02 at /accounts/:id, with ACC-03 at `?section=transactions` and the ACC-04 reasons. */
export function AccountDetailsPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const can = useCan();
  // A malformed identifier cannot name an account: nothing is requested.
  const wellFormed = OBJECT_ID_PATTERN.test(id);
  const query = useAccount(id, { enabled: wellFormed });
  const account = query.data;
  // The holder's status is read only with customers.view (Q-01); otherwise it is unknown.
  const canViewCustomer = can('customers.view');
  const holder = useCustomer(account?.customerId ?? '', {
    enabled: canViewCustomer && account !== undefined,
  });
  const customerStatus = canViewCustomer ? (holder.data?.status ?? null) : null;
  // Said explicitly, so that a failed read is not shown as a blank (R7-F8).
  const customerStatusFailed = canViewCustomer && holder.isError;
  // The history tab exists only with transactions.view; without it API-22 is not sent.
  const showHistory = params.get('section') === 'transactions' && can('transactions.view');
  const [dialog, setDialog] = useState<AccountDialog | null>(null);
  const [operation, setOperation] = useState<TransactionType | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const { error } = query;
  // The server answers 400 for an identifier it cannot read, and 404 for an unknown one.
  const notFound =
    !wellFormed ||
    (error instanceof ApiError &&
      (error.code === 'ACCOUNT_NOT_FOUND' || error.code === 'VALIDATION_ERROR'));

  // The shell focuses the heading on arrival. Should that have found no heading, the
  // heading takes focus once it exists, unless the person has moved on.
  const ready = account !== undefined;
  useEffect(() => {
    if (!ready) return;
    const active = document.activeElement;
    if (active === document.body || active?.tagName === 'MAIN') {
      rootRef.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    }
  }, [ready]);

  if (notFound) return <AccountNotFound />;

  const actions = account
    ? accountActions(account).filter((action) => can(...action.permissions))
    : [];
  const reason = account ? unavailableReason(account, customerStatus) : null;

  // One header in every state, so the heading element and its focus survive the load.
  return (
    <div ref={rootRef} className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title={
          account ? (
            <span className="wrap-anywhere tabular-nums">{account.accountNumber}</span>
          ) : (
            'Account'
          )
        }
        back={BACK}
        badges={
          account ? (
            <>
              <StatusBadge kind="account" status={account.status} />
              <Badge tone="primary">{ACCOUNT_TYPE_LABEL[account.accountType]} account</Badge>
            </>
          ) : null
        }
        actions={
          account && actions.length > 0
            ? actions.map((action) => {
                const Icon = action.icon;
                return (
                  <Button
                    key={action.id}
                    onClick={() => {
                      setDialog({ account, action: action.id });
                    }}
                  >
                    <Icon aria-hidden="true" />
                    {action.label}
                  </Button>
                );
              })
            : null
        }
      />
      {account ? (
        <>
          {reason ? (
            <Alert tone={reason.tone} title={reason.title}>
              <p>{reason.text}</p>
            </Alert>
          ) : null}
          <LinkTabs
            label="Account sections"
            items={[
              { to: accountPath(account.id), label: 'Details', current: !showHistory },
              {
                to: accountHistoryPath(account.id),
                label: 'Transaction history',
                current: showHistory,
                permissions: ['transactions.view'],
              },
            ]}
          />
          {showHistory ? (
            <AccountHistory account={account} />
          ) : (
            <AccountSections
              account={account}
              customerStatus={customerStatus}
              customerStatusFailed={customerStatusFailed}
              showCustomer={canViewCustomer}
              closeNote={account.status === 'frozen' && can('accounts.close')}
              // D7-10 (Stage 08): offered only while money can move; the server decides.
              moneyActions={
                reason === null ? (
                  <MoneyActions
                    onStart={(kind) => {
                      setOperation(kind);
                    }}
                  />
                ) : null
              }
            />
          )}
        </>
      ) : query.isError ? (
        <Card>
          <ErrorState
            title="This account could not be loaded"
            requestId={error instanceof ApiError ? error.requestId : undefined}
            retrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : (
        <LoadingSkeleton shape="details" count={6} />
      )}
      <AccountDialogs dialog={dialog} onChange={setDialog} />
      {operation && account ? (
        <FinancialDialog
          key={operation}
          kind={operation}
          account={account}
          onOpenChange={(open) => {
            if (!open) setOperation(null);
          }}
        />
      ) : null}
    </div>
  );
}

function AccountNotFound() {
  return (
    <Card>
      <EmptyState
        icon={FileQuestion}
        headingLevel={1}
        title="Account not found"
        description="No account exists at this address."
        actions={
          <Button variant="primary" asChild>
            <Link to="/accounts">Back to accounts</Link>
          </Button>
        }
      />
    </Card>
  );
}

/** The balance with its currency, as on ACC-02 and the summary of ACC-03. */
function BalanceCard({
  account,
  closeNote,
  moneyActions,
}: {
  account: Account;
  closeNote: boolean;
  moneyActions: ReactNode;
}) {
  return (
    <Card title="Balance">
      {/* No control edits a balance; money moves only through transactions (Stage 08). */}
      <Money minor={account.balanceMinor} size="xl" />
      <p className="text-fg-muted">Israeli new shekel (ILS)</p>
      {moneyActions}
      {closeNote ? (
        <p className="text-fg-muted">
          Closing is not available while the account is frozen. Unfreeze it first.
        </p>
      ) : null}
    </Card>
  );
}

function AccountSections({
  account,
  customerStatus,
  customerStatusFailed,
  showCustomer,
  closeNote,
  moneyActions,
}: {
  account: Account;
  customerStatus: CustomerStatus | null;
  customerStatusFailed: boolean;
  showCustomer: boolean;
  closeNote: boolean;
  moneyActions: ReactNode;
}) {
  const holder = account.customer;
  return (
    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <BalanceCard account={account} closeNote={closeNote} moneyActions={moneyActions} />
        <Card title="Account information">
          <DescriptionList
            items={[
              {
                label: 'Account number',
                value: <CopyableValue value={account.accountNumber} label="account number" />,
              },
              { label: 'Type', value: ACCOUNT_TYPE_LABEL[account.accountType] },
              { label: 'Currency', value: account.currency },
              { label: 'Status', value: <StatusBadge kind="account" status={account.status} /> },
              { label: 'Opened', value: formatDateTime(account.createdAt) },
              { label: 'Last updated', value: formatDateTime(account.updatedAt) },
              ...(account.closedAt
                ? [{ label: 'Closed', value: formatDateTime(account.closedAt) }]
                : []),
            ]}
          />
        </Card>
      </div>
      {/* Only with customers.view: no customer data is shown or requested otherwise. */}
      {showCustomer && holder ? (
        <Card title="Account holder">
          <DescriptionList
            columns="single"
            items={[
              {
                label: 'Customer',
                value: (
                  <TextLink to={customerPath(account.customerId)}>{fullName(holder)}</TextLink>
                ),
              },
              {
                label: 'Customer number',
                value: <span className="tabular-nums">{holder.customerNumber}</span>,
              },
              {
                label: 'Customer status',
                value: customerStatus ? (
                  <StatusBadge kind="customer" status={customerStatus} />
                ) : customerStatusFailed ? (
                  <span className="text-fg-muted">Unknown: it could not be loaded</span>
                ) : null,
              },
            ]}
          />
        </Card>
      ) : null}
    </div>
  );
}

const MONEY_ACTIONS = [
  { kind: 'deposit', label: 'Deposit', icon: ArrowDownToLine },
  { kind: 'withdrawal', label: 'Withdraw', icon: ArrowUpFromLine },
  { kind: 'transfer', label: 'Transfer', icon: ArrowLeftRight },
] as const;

/** Deposit, Withdraw, Transfer with this account preselected (ACC-02, D7-10). */
function MoneyActions({ onStart }: { onStart: (kind: TransactionType) => void }) {
  const can = useCan();
  const permitted = MONEY_ACTIONS.filter((action) => can(...startPermissions(action.kind)));
  if (permitted.length === 0) return null;
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {permitted.map((action) => (
        <Button
          key={action.kind}
          onClick={() => {
            onStart(action.kind);
          }}
        >
          <action.icon aria-hidden="true" />
          {action.label}
        </Button>
      ))}
    </div>
  );
}
