import { CircleMinus, Plus, Wallet } from 'lucide-react';
import { CountCell, TextCell } from '@/components/data-table/cells';
import {
  createDataTableColumns,
  NUMERIC_COLUMN,
} from '@/components/data-table/data-table-features';
import { DataTable } from '@/components/data-table/DataTable';
import { Distribution } from '@/components/data-display/Distribution';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { StatCard, StatGrid } from '@/components/ui/stat-card';
import { ACCOUNT_TYPE_LABEL, type AccountType } from '@/features/accounts/account-model';
import { formatCount, formatMoney } from '@/lib/money';
import { useAccountReport } from './report-api';
import type { ReportRange } from './report-keys';
import type { AccountReport } from './report-model';
import { asOfText, periodText } from './report-text';
import { ReportBody, ReportError, ReportLoading, ReportSection } from './ReportParts';

interface TypeRow {
  type: AccountType;
  active: number;
  frozen: number;
  closed: number;
}

const column = createDataTableColumns<TypeRow>();

const COUNT_COLUMNS = column.columns([
  column.accessor((row) => ACCOUNT_TYPE_LABEL[row.type], {
    id: 'type',
    header: 'Type',
    cell: (info) => <TextCell value={info.getValue()} />,
  }),
  column.accessor('active', {
    header: 'Active',
    meta: NUMERIC_COLUMN,
    cell: (info) => <CountCell value={info.getValue()} />,
  }),
  column.accessor('frozen', {
    header: 'Frozen',
    meta: NUMERIC_COLUMN,
    cell: (info) => <CountCell value={info.getValue()} />,
  }),
  column.accessor('closed', {
    header: 'Closed',
    meta: NUMERIC_COLUMN,
    cell: (info) => <CountCell value={info.getValue()} />,
  }),
  column.accessor((row) => row.active + row.frozen + row.closed, {
    id: 'total',
    header: 'Total',
    meta: NUMERIC_COLUMN,
    cell: (info) => <CountCell value={info.getValue()} />,
  }),
]);

function AccountFigures({ report }: { report: AccountReport }) {
  const counts = report.currentByTypeAndStatus;
  const balances = report.currentBalanceByTypeMinor;
  const rows: TypeRow[] = [
    { type: 'current', ...counts.current },
    { type: 'savings', ...counts.savings },
  ];

  return (
    <>
      <ReportSection title="Opened and closed in the period" caption={periodText(report.period)}>
        <StatGrid>
          <StatCard
            label="Accounts opened"
            icon={Plus}
            value={formatCount(report.opened)}
            caption="By creation date"
          />
          <StatCard
            label="Accounts closed"
            icon={CircleMinus}
            value={formatCount(report.closed)}
            caption="By closing date"
          />
        </StatGrid>
        {report.opened === 0 && report.closed === 0 ? (
          <Alert>No account was opened or closed in this period.</Alert>
        ) : null}
      </ReportSection>
      <ReportSection title="Current accounts and balances" caption={asOfText(report.asOf)}>
        <DataTable
          caption="Accounts by type and status"
          columns={COUNT_COLUMNS}
          rows={rows}
          getRowId={(row) => row.type}
          empty={{ title: 'No accounts', description: 'No account exists yet.', icon: Wallet }}
        />
        <Card title="Current balance by account type" headingLevel={3}>
          <Distribution
            label="Current balance by account type"
            items={[
              {
                label: ACCOUNT_TYPE_LABEL.current,
                value: balances.current,
                display: formatMoney(balances.current),
                tone: 'primary',
              },
              {
                label: ACCOUNT_TYPE_LABEL.savings,
                value: balances.savings,
                display: formatMoney(balances.savings),
                tone: 'info',
              },
            ]}
          />
        </Card>
      </ReportSection>
    </>
  );
}

/** RPT-03 (API-45): openings and closures in the period, and the current mix and balances. */
export function AccountReportView({ range }: { range: ReportRange }) {
  const query = useAccountReport(range);
  if (query.isError) {
    return (
      <ReportError
        error={query.error}
        retrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!query.data) return <ReportLoading shape="table" />;
  return (
    <ReportBody updating={query.isPlaceholderData}>
      <AccountFigures report={query.data} />
    </ReportBody>
  );
}
