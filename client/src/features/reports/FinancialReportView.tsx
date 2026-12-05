import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  ChartColumn,
  Landmark,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { BarChart } from '@/components/data-display/BarChart';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Card } from '@/components/ui/card';
import { StatCard, StatGrid } from '@/components/ui/stat-card';
import { countOf } from '@/features/dashboard/dashboard-text';
import { formatMoney } from '@/lib/money';
import { useFinancialReport } from './report-api';
import type { ReportRange } from './report-keys';
import type { FinancialReport } from './report-model';
import { asOfText, periodText } from './report-text';
import { ReportBody, ReportError, ReportLoading, ReportSection } from './ReportParts';

function FinancialFigures({ report }: { report: FinancialReport }) {
  const { deposits, withdrawals, transfers } = report;
  const empty = deposits.count === 0 && withdrawals.count === 0 && transfers.count === 0;

  return (
    <>
      <ReportSection title="Activity in the period" caption={periodText(report.period)}>
        <StatGrid>
          <StatCard
            label="Deposits"
            icon={ArrowDownToLine}
            value={formatMoney(deposits.amountMinor)}
            caption={countOf(deposits.count, 'deposit')}
          />
          <StatCard
            label="Withdrawals"
            icon={ArrowUpFromLine}
            value={formatMoney(withdrawals.amountMinor)}
            caption={countOf(withdrawals.count, 'withdrawal')}
          />
          {/* Calculated by the server; negative when more left than came in. */}
          <StatCard
            label="Net external flow"
            icon={report.netExternalFlowMinor < 0 ? TrendingDown : TrendingUp}
            value={formatMoney(report.netExternalFlowMinor)}
            caption="Deposits minus withdrawals"
          />
          {/* Internal: never part of deposits or withdrawals (BR-RPT-02). */}
          <StatCard
            label="Transfer volume"
            icon={ArrowLeftRight}
            value={formatMoney(transfers.amountMinor)}
            caption={`${countOf(transfers.count, 'transfer')}. Internal: not a deposit or withdrawal`}
          />
        </StatGrid>
      </ReportSection>
      {empty ? (
        <Card>
          <EmptyState
            icon={ChartColumn}
            title="No transactions in this period"
            description="Choose another date range to see daily activity."
          />
        </Card>
      ) : (
        <>
          <Card title="Daily deposits and withdrawals" caption="Amount per business date">
            <BarChart
              title="Daily deposits and withdrawals"
              series={[
                { key: 'deposits', label: 'Deposits', tone: 'deposit' },
                { key: 'withdrawals', label: 'Withdrawals', tone: 'withdrawal' },
              ]}
              points={report.daily.map((day) => ({
                date: day.date,
                values: {
                  deposits: day.deposits.amountMinor,
                  withdrawals: day.withdrawals.amountMinor,
                },
              }))}
              format={formatMoney}
              summary={`Period totals: deposits ${formatMoney(deposits.amountMinor)}, withdrawals ${formatMoney(withdrawals.amountMinor)}.`}
            />
          </Card>
          <Card title="Daily transfer volume" caption="Internal movements between accounts">
            <BarChart
              title="Daily transfer volume"
              series={[{ key: 'transfers', label: 'Transfers', tone: 'transfer' }]}
              points={report.daily.map((day) => ({
                date: day.date,
                values: { transfers: day.transfers.amountMinor },
              }))}
              format={formatMoney}
              summary={`Period total: ${formatMoney(transfers.amountMinor)}.`}
            />
          </Card>
        </>
      )}
      <ReportSection title="Current balances" caption={asOfText(report.asOf)}>
        <StatGrid>
          <StatCard
            label="Total customer balances"
            icon={Landmark}
            value={formatMoney(report.currentTotalBalanceMinor)}
            caption="A point-in-time total, not activity in the period"
          />
        </StatGrid>
      </ReportSection>
    </>
  );
}

/** RPT-01 (API-43): flows in the period and, apart from them, the current total balance. */
export function FinancialReportView({ range }: { range: ReportRange }) {
  const query = useFinancialReport(range);
  if (query.isError) {
    return (
      <ReportError
        error={query.error}
        retrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!query.data) return <ReportLoading shape="chart" />;
  return (
    <ReportBody updating={query.isPlaceholderData}>
      <FinancialFigures report={query.data} />
    </ReportBody>
  );
}
