import { FileQuestion } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { CopyableValue } from '@/components/data-display/CopyableValue';
import { DescriptionList } from '@/components/data-display/DescriptionList';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { LinkTabs } from '@/components/ui/tabs';
import { CustomerActivitySection } from '@/features/audit-logs/CustomerActivitySection';
import { CustomerAccountsSection } from '@/features/accounts/CustomerAccountsSection';
import { CustomerTransactionsSection } from '@/features/transactions/CustomerTransactionsSection';
import { customerTransactionsPath } from '@/features/transactions/transaction-api';
import { PageHeader } from '@/layouts/PageHeader';
import { ApiError } from '@/lib/api-error';
import { formatDate, formatDateTime } from '@/lib/dates';
import { useCan } from '@/lib/permissions';
import { customerActions, type CustomerDialog, dialogFor } from './customer-actions';
import { CustomerDialogs } from './CustomerDialogs';
import { customerAccountsPath, customerPath, useCustomer } from './customer-api';
import { type CustomerDetail, fullName, OBJECT_ID_PATTERN } from './customer-model';

const BACK = { to: '/customers', label: 'Customers' };

/**
 * CUS-02 at /customers/:id, CUS-03 at `?section=accounts`, and CUS-04 at
 * `?section=transactions` (Stage 08). CUS-05 (Stage 10) is `?section=activity`.
 */
export function CustomerProfilePage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  // A malformed identifier cannot name a customer: nothing is requested.
  const wellFormed = OBJECT_ID_PATTERN.test(id);
  const query = useCustomer(id, { enabled: wellFormed });
  const can = useCan();
  const [dialog, setDialog] = useState<CustomerDialog | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const customer = query.data;
  const { error } = query;
  // The server answers 400 for an identifier it cannot read, and 404 for an unknown one.
  const notFound =
    !wellFormed ||
    (error instanceof ApiError &&
      (error.code === 'CUSTOMER_NOT_FOUND' || error.code === 'VALIDATION_ERROR'));

  // The shell focuses the heading on arrival. Should that have found no heading, the
  // heading takes focus once it exists, unless the person has moved on.
  const ready = customer !== undefined;
  useEffect(() => {
    if (!ready) return;
    const active = document.activeElement;
    if (active === document.body || active?.tagName === 'MAIN') {
      rootRef.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    }
  }, [ready]);

  if (notFound) return <CustomerNotFound />;

  const actions = customer
    ? customerActions(customer).filter((action) => can(...action.permissions))
    : [];

  // One header in every state, so the heading element and its focus survive the load.
  return (
    <div ref={rootRef} className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title={customer ? <span className="wrap-anywhere">{fullName(customer)}</span> : 'Customer'}
        back={BACK}
        badges={
          customer ? (
            <>
              <span className="text-fg-secondary tabular-nums">{customer.customerNumber}</span>
              <StatusBadge kind="customer" status={customer.status} />
            </>
          ) : null
        }
        actions={
          customer && actions.length > 0
            ? actions.map((action) => {
                const Icon = action.icon;
                return (
                  <Button
                    key={action.id}
                    variant={action.id === 'reactivate' ? 'primary' : 'secondary'}
                    onClick={() => {
                      setDialog(dialogFor(customer, action.id));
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
      {customer ? (
        <CustomerSections
          customer={customer}
          canManage={can('customers.manageStatus')}
          // A section the person may not open is not shown and requests nothing.
          showAccounts={params.get('section') === 'accounts' && can('accounts.view')}
          showTransactions={params.get('section') === 'transactions' && can('transactions.view')}
          showActivity={params.get('section') === 'activity' && can('auditLogs.view')}
        />
      ) : query.isError ? (
        <Card>
          <ErrorState
            title="This customer could not be loaded"
            requestId={error instanceof ApiError ? error.requestId : undefined}
            retrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : (
        <LoadingSkeleton shape="details" count={6} />
      )}
      <CustomerDialogs
        dialog={dialog}
        onClose={() => {
          setDialog(null);
        }}
      />
    </div>
  );
}

function CustomerNotFound() {
  return (
    <Card>
      <EmptyState
        icon={FileQuestion}
        headingLevel={1}
        title="Customer not found"
        description="No customer exists at this address."
        actions={
          <Button variant="primary" asChild>
            <Link to="/customers">Back to customers</Link>
          </Button>
        }
      />
    </Card>
  );
}

function CustomerSections({
  customer,
  canManage,
  showAccounts,
  showTransactions,
  showActivity,
}: {
  customer: CustomerDetail;
  canManage: boolean;
  showAccounts: boolean;
  showTransactions: boolean;
  showActivity: boolean;
}) {
  return (
    <>
      {customer.status === 'suspended' ? (
        <Alert tone="warning" title="This customer is suspended">
          <p>
            No financial operation is possible. Account statuses are unchanged.
            {canManage ? ' To deactivate, reactivate the customer first.' : ''}
          </p>
        </Alert>
      ) : null}
      {customer.status === 'inactive' ? (
        <Alert tone="info" title="This customer is inactive">
          <p>
            No account can be opened and no financial operation is possible. History is retained.
          </p>
        </Alert>
      ) : null}
      {/* Only sections that exist are shown; later stages add their tabs here (S6-01). */}
      <LinkTabs
        label="Customer sections"
        items={[
          {
            to: customerPath(customer.id),
            label: 'Personal information',
            current: !showAccounts && !showTransactions && !showActivity,
          },
          {
            to: customerAccountsPath(customer.id),
            label: 'Accounts',
            current: showAccounts,
            permissions: ['accounts.view'],
          },
          // CUS-04 (Stage 08).
          {
            to: customerTransactionsPath(customer.id),
            label: 'Transactions',
            current: showTransactions,
            permissions: ['transactions.view'],
          },
          // CUS-05 (Stage 10): present only with `auditLogs.view` (FR-PRF-02).
          {
            to: `${customerPath(customer.id)}?section=activity`,
            label: 'Activity',
            current: showActivity,
            permissions: ['auditLogs.view'],
          },
        ]}
      />
      {showAccounts ? (
        <CustomerAccountsSection customer={customer} />
      ) : showTransactions ? (
        <CustomerTransactionsSection customerId={customer.id} />
      ) : showActivity ? (
        <CustomerActivitySection customerId={customer.id} />
      ) : (
        <PersonalInformation customer={customer} />
      )}
    </>
  );
}

function PersonalInformation({ customer }: { customer: CustomerDetail }) {
  return (
    <>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card title="Personal information">
          <DescriptionList
            items={[
              { label: 'First name', value: customer.firstName },
              { label: 'Last name', value: customer.lastName },
              {
                label: 'National ID',
                value: <CopyableValue value={customer.nationalId} label="national ID" />,
              },
              { label: 'Date of birth', value: formatDate(customer.dateOfBirth) },
              { label: 'Email', value: customer.email },
              { label: 'Phone', value: customer.phone },
              { label: 'Address', value: customer.address },
            ]}
          />
        </Card>
        <Card title="Record">
          <DescriptionList
            columns="single"
            items={[
              {
                label: 'Customer number',
                value: <CopyableValue value={customer.customerNumber} label="customer number" />,
              },
              {
                label: 'Status',
                value: <StatusBadge kind="customer" status={customer.status} />,
              },
              { label: 'Created', value: formatDateTime(customer.createdAt) },
              { label: 'Last updated', value: formatDateTime(customer.updatedAt) },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
