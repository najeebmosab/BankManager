import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Landmark,
  LayoutDashboard,
  Users,
  Wallet,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ErrorState } from '@/components/feedback/ErrorState';
import { EmptyState } from '@/components/feedback/EmptyState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { StatCard, StatGrid } from '@/components/ui/stat-card';
import { accountPath } from '@/features/accounts/account-api';
import { OpenAccountDialog } from '@/features/accounts/OpenAccountDialog';
import { AddCustomerDialog } from '@/features/customers/AddCustomerDialog';
import { customerPath } from '@/features/customers/customer-api';
import { FinancialDialog } from '@/features/transactions/FinancialDialog';
import { PageHeader } from '@/layouts/PageHeader';
import { formatDateTime } from '@/lib/dates';
import { formatCount, formatMoney } from '@/lib/money';
import { useCan } from '@/lib/permissions';
import { ActivityCard } from './ActivityCard';
import { CustomersCard } from './CustomersCard';
import { useDashboardActivity, useDashboardSummary, useRecentTransactions } from './dashboard-api';
import { activityDaysOf } from './dashboard-keys';
import type { DashboardSummary } from './dashboard-model';
import { countOf, isOutOfRange, requestIdOf } from './dashboard-text';
import { type QuickAction, QuickActions } from './QuickActions';
import { RecentTransactions } from './RecentTransactions';

/** The figures of API-40 that are present; an absent field has no card (BR-RPT-05). */
function SummaryFigures({ summary }: { summary: DashboardSummary }) {
  const current = [
    summary.totalBalanceMinor === undefined ? null : (
      <StatCard
        key="balance"
        label="Total customer balances"
        icon={Landmark}
        value={formatMoney(summary.totalBalanceMinor)}
        caption="All accounts, as of now"
      />
    ),
    summary.customers === undefined ? null : (
      <StatCard
        key="customers"
        label="Customers"
        icon={Users}
        value={formatCount(summary.customers.total)}
        caption="All statuses, as of now"
      />
    ),
    summary.activeAccounts === undefined ? null : (
      <StatCard
        key="accounts"
        label="Active accounts"
        icon={Wallet}
        value={formatCount(summary.activeAccounts)}
        caption="Frozen and closed accounts are not counted"
      />
    ),
  ].filter((card) => card !== null);
  const { today } = summary;

  return (
    <>
      {current.length > 0 ? (
        <section aria-label="Current figures">
          <StatGrid>{current}</StatGrid>
        </section>
      ) : null}
      {today ? (
        <section aria-label="Today's activity">
          <StatGrid>
            <StatCard
              label="Deposits today"
              icon={ArrowDownToLine}
              value={formatMoney(today.deposits.amountMinor)}
              caption={countOf(today.deposits.count, 'deposit')}
            />
            <StatCard
              label="Withdrawals today"
              icon={ArrowUpFromLine}
              value={formatMoney(today.withdrawals.amountMinor)}
              caption={countOf(today.withdrawals.count, 'withdrawal')}
            />
            {/* Internal: never part of deposits or withdrawals (BR-RPT-02). */}
            <StatCard
              label="Transfers today"
              icon={ArrowLeftRight}
              value={formatMoney(today.transfers.amountMinor)}
              caption={`${countOf(today.transfers.count, 'transfer')} · between internal accounts`}
            />
          </StatGrid>
        </section>
      ) : null}
    </>
  );
}

/** Chart and status side by side when the page is wide enough (prototype `.split`). */
function Split({ main, side }: { main: ReactNode; side: ReactNode }) {
  if (main && side) {
    return (
      <div className="grid grid-cols-1 items-start gap-4 @min-[68rem]/page:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {main}
        <div className="flex min-w-0 flex-col gap-4">{side}</div>
      </div>
    );
  }
  return main ?? side;
}

/**
 * DSH-01 Overview at `/` (API-40 to 42). Each block loads and fails on its own; every
 * element appears only with its BR-RPT-05 permission, and without `transactions.view`
 * the activity and recent requests are not sent. Presentation only: the server decides
 * which figures it returns.
 */
export function DashboardPage() {
  const can = useCan();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const days = activityDaysOf(params.get('days'));
  const showMoney = can('transactions.view');
  const summary = useDashboardSummary();
  // Shared with the blocks below; never sent without `transactions.view` (BR-RPT-05).
  const activity = useDashboardActivity(days, { enabled: showMoney });
  const recent = useRecentTransactions({ enabled: showMoney });
  const [action, setAction] = useState<QuickAction | null>(null);

  const close = (open: boolean) => {
    if (!open) setAction(null);
  };
  const data = summary.data;
  const outOfRange = summary.isError && isOutOfRange(summary.error);

  const renderSummary = () => {
    if (summary.isError) {
      if (outOfRange) {
        const requestId = requestIdOf(summary.error);
        return (
          <Alert live tone="danger" title="Summary figures cannot be calculated">
            <p>
              A total is outside the supported range, so no figure is shown. Report this to an
              administrator.{requestId ? ` Request ID ${requestId}.` : ''}
            </p>
          </Alert>
        );
      }
      return (
        <Card>
          <ErrorState
            title="Current figures could not be loaded"
            requestId={requestIdOf(summary.error)}
            retrying={summary.isFetching}
            onRetry={() => void summary.refetch()}
          />
        </Card>
      );
    }
    if (!data) {
      // Shaped like the figures the permissions lead the server to return.
      const current = [can('accounts.view'), can('customers.view'), can('accounts.view')].filter(
        Boolean,
      ).length;
      return (
        <>
          {current > 0 ? <LoadingSkeleton shape="stats" count={current} /> : null}
          {showMoney ? <LoadingSkeleton shape="stats" count={3} /> : null}
        </>
      );
    }
    return <SummaryFigures summary={data} />;
  };

  const side = data?.customers ? (
    <CustomersCard customers={data.customers} />
  ) : !data && !summary.isError && can('customers.view') ? (
    <LoadingSkeleton shape="details" count={3} />
  ) : null;

  const hasFigures =
    data !== undefined &&
    (data.totalBalanceMinor !== undefined ||
      data.customers !== undefined ||
      data.activeAccounts !== undefined ||
      data.today !== undefined);
  const nothingForRole = data !== undefined && !hasFigures && !showMoney;
  // Nothing at all could be loaded: one error with one retry (DSH-01 `error`).
  const allFailed =
    summary.isError && !outOfRange && (!showMoney || (activity.isError && recent.isError));
  const retryAll = () => {
    void summary.refetch();
    if (showMoney) {
      void activity.refetch();
      void recent.refetch();
    }
  };

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle={data ? `Figures as of ${formatDateTime(data.asOf)} (Asia/Jerusalem)` : undefined}
      />
      <QuickActions onStart={setAction} />
      {allFailed ? (
        <Card>
          <ErrorState
            title="The overview could not be loaded"
            requestId={requestIdOf(summary.error)}
            retrying={summary.isFetching}
            onRetry={retryAll}
          />
        </Card>
      ) : nothingForRole ? (
        <Card>
          <EmptyState
            icon={LayoutDashboard}
            title="Nothing to summarize for your role"
            description="Your role can open this page but includes no figures. Use the navigation to continue."
          />
        </Card>
      ) : (
        <div className="stagger flex min-w-0 flex-col gap-4 md:gap-6">
          {renderSummary()}
          <Split main={showMoney ? <ActivityCard days={days} /> : null} side={side} />
          {showMoney ? <RecentTransactions /> : null}
        </div>
      )}

      {action?.kind === 'money' ? (
        <FinancialDialog key={action.operation} kind={action.operation} onOpenChange={close} />
      ) : null}
      {action?.kind === 'customer' ? (
        <AddCustomerDialog
          onOpenChange={close}
          onCreated={(customer) => {
            void navigate(customerPath(customer.id));
          }}
        />
      ) : null}
      {action?.kind === 'account' ? (
        <OpenAccountDialog
          onOpenChange={close}
          onOpened={(account) => {
            void navigate(accountPath(account.id));
          }}
        />
      ) : null}
    </>
  );
}
