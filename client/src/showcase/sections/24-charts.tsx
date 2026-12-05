import { BarChart } from '@/components/data-display/BarChart';
import { Distribution } from '@/components/data-display/Distribution';
import { Card } from '@/components/ui/card';
import { Demo } from '@/showcase/Demo';
import { addBusinessDays } from '@/lib/dates';
import { formatCount, formatMoney } from '@/lib/money';

/** Synthetic, deterministic daily amounts in agorot (no randomness between renders). */
function synthetic(days: number, seed: number) {
  const end = '2026-11-27';
  return Array.from({ length: days }, (_, index) => ({
    date: addBusinessDays(end, index - days + 1),
    values: {
      deposits: ((index * 7919 + seed) % 23) * 98_050,
      withdrawals: ((index * 104_729 + seed) % 17) * 81_025,
      transfers: index % 3 === 0 ? 0 : ((index * 1299 + seed) % 13) * 93_700,
    },
  }));
}

const SERIES = [
  { key: 'deposits', label: 'Deposits', tone: 'deposit' },
  { key: 'withdrawals', label: 'Withdrawals', tone: 'withdrawal' },
  { key: 'transfers', label: 'Transfers', tone: 'transfer' },
] as const;

export default function ChartsSection() {
  return (
    <>
      <Demo title="Bar chart (7 days)">
        <Card title="Transaction activity" caption="Daily amounts by business date">
          <BarChart
            title="Daily transaction amounts, last 7 days"
            series={SERIES}
            points={synthetic(7, 3)}
            format={formatMoney}
          />
        </Card>
      </Demo>
      <Demo title="Bar chart (30 days; narrow containers draw the last seven)">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Card title="Daily deposits and withdrawals" caption="Amount per business date">
            <BarChart
              title="Daily deposits and withdrawals"
              series={SERIES.slice(0, 2)}
              points={synthetic(30, 5)}
              format={formatMoney}
            />
          </Card>
          <Card title="Narrow" caption="Same series in a narrow container">
            <BarChart
              title="Daily transfer volume"
              series={SERIES.slice(2)}
              points={synthetic(30, 5)}
              format={formatMoney}
            />
          </Card>
        </div>
      </Demo>
      <Demo title="Bar chart (counts, 90 days)">
        <BarChart
          title="New customers per day"
          series={[{ key: 'count', label: 'New customers', tone: 'deposit' }]}
          points={synthetic(90, 2).map((point) => ({
            date: point.date,
            values: { count: point.values.deposits % 4 },
          }))}
          format={formatCount}
        />
      </Demo>
      <Demo title="Distribution">
        <Distribution
          label="Customers by status"
          items={[
            { label: 'Active', value: 23, display: formatCount(23), tone: 'success' },
            { label: 'Suspended', value: 2, display: formatCount(2), tone: 'warning' },
            { label: 'Inactive', value: 1, display: formatCount(1), tone: 'neutral' },
          ]}
        />
        <Distribution
          label="Current balance by account type"
          items={[
            {
              label: 'Current',
              value: 60_968_716,
              display: formatMoney(60_968_716),
              tone: 'primary',
            },
            { label: 'Savings', value: 19_666_842, display: formatMoney(19_666_842), tone: 'info' },
          ]}
        />
      </Demo>
    </>
  );
}
