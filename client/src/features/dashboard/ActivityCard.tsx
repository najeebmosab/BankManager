import { ChartColumn, CircleAlert } from 'lucide-react';
import { useLocation } from 'react-router';
import { BarChart, type BarSeries } from '@/components/data-display/BarChart';
import { CopyableValue } from '@/components/data-display/CopyableValue';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';
import { LinkTabs } from '@/components/ui/tabs';
import { formatMoney } from '@/lib/money';
import { useDashboardActivity } from './dashboard-api';
import { ACTIVITY_DAYS, type ActivityDays } from './dashboard-keys';
import { isOutOfRange, requestIdOf } from './dashboard-text';

type SeriesKey = 'deposits' | 'withdrawals' | 'transfers';

const SERIES: readonly BarSeries<SeriesKey>[] = [
  { key: 'deposits', label: 'Deposits', tone: 'deposit' },
  { key: 'withdrawals', label: 'Withdrawals', tone: 'withdrawal' },
  { key: 'transfers', label: 'Transfers', tone: 'transfer' },
];

function ChartSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <div aria-hidden="true" className="flex h-60 items-end gap-2">
        {Array.from({ length: 14 }, (_, index) => (
          <Skeleton
            key={index}
            className="flex-1"
            style={{ height: `${String(30 + ((index * 37) % 60))}%` }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * DSH-01 "Transaction activity" (API-41): daily amounts for 7, 30, or 90 business dates.
 * Mounted only with `transactions.view`. It fails on its own (partial error).
 */
export function ActivityCard({ days }: { days: ActivityDays }) {
  const location = useLocation();
  const query = useDashboardActivity(days, { enabled: true });

  const rangeLink = (value: ActivityDays) => {
    const search = new URLSearchParams(location.search);
    search.set('days', String(value));
    return `${location.pathname}?${search.toString()}`;
  };

  const renderBody = () => {
    if (query.isError) {
      if (isOutOfRange(query.error)) {
        const requestId = requestIdOf(query.error);
        return (
          <EmptyState
            announce
            tone="danger"
            icon={CircleAlert}
            headingLevel={3}
            title="Daily totals cannot be shown exactly"
            description="A daily total is outside the range that can be calculated exactly, so no figure is shown or approximated. (AGGREGATE_OUT_OF_RANGE)"
            reference={
              requestId ? (
                <div>
                  Request ID <CopyableValue value={requestId} label="request ID" flow />
                </div>
              ) : null
            }
          />
        );
      }
      return (
        <ErrorState
          headingLevel={3}
          title="Activity could not be loaded"
          description="The other figures on this page are still current. Try again; if it keeps happening, give the request ID to support."
          requestId={requestIdOf(query.error)}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      );
    }
    const series = query.data;
    if (!series) return <ChartSkeleton />;
    const empty = series.every(
      (day) => day.deposits.count === 0 && day.withdrawals.count === 0 && day.transfers.count === 0,
    );
    if (empty) {
      return (
        <EmptyState
          icon={ChartColumn}
          headingLevel={3}
          title="No activity in this period"
          description="Deposits, withdrawals, and transfers appear here once they are recorded."
        />
      );
    }
    return (
      <BarChart
        title={`Daily transaction amounts, last ${String(days)} days`}
        series={SERIES}
        points={series.map((day) => ({
          date: day.date,
          values: {
            deposits: day.deposits.amountMinor,
            withdrawals: day.withdrawals.amountMinor,
            transfers: day.transfers.amountMinor,
          },
        }))}
        format={formatMoney}
      />
    );
  };

  return (
    <Card title="Transaction activity" caption="Daily amounts by business date (Asia/Jerusalem)">
      <LinkTabs
        label="Activity range"
        items={ACTIVITY_DAYS.map((value) => ({
          to: rangeLink(value),
          label: `${String(value)} days`,
          current: value === days,
        }))}
      />
      {renderBody()}
    </Card>
  );
}
