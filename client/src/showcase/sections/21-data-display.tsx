import { Users, Wallet } from 'lucide-react';
import { Demo } from '@/showcase/Demo';
import { CopyableValue } from '@/components/data-display/CopyableValue';
import { DescriptionList } from '@/components/data-display/DescriptionList';
import { Money } from '@/components/data-display/Money';
import { ReviewSummary } from '@/components/data-display/ReviewSummary';
import { SubjectSummary } from '@/components/data-display/SubjectSummary';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { StatCard, StatGrid } from '@/components/ui/stat-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { formatCount, formatMoney } from '@/lib/money';

const TONES = ['neutral', 'primary', 'success', 'warning', 'danger', 'info'] as const;

export default function DataDisplaySection() {
  return (
    <>
      <Demo title="Badges">
        <div className="flex flex-wrap gap-2">
          {TONES.map((tone) => (
            <Badge key={tone} tone={tone}>
              {tone}
            </Badge>
          ))}
        </div>
      </Demo>
      <Demo title="Status badges">
        <div className="flex flex-wrap gap-2">
          <StatusBadge kind="customer" status="active" />
          <StatusBadge kind="customer" status="suspended" />
          <StatusBadge kind="customer" status="inactive" />
          <StatusBadge kind="account" status="active" />
          <StatusBadge kind="account" status="frozen" />
          <StatusBadge kind="account" status="closed" />
          <StatusBadge kind="employee" status="active" />
          <StatusBadge kind="employee" status="pending" />
          <StatusBadge kind="employee" status="inactive" />
          <StatusBadge kind="transaction" status="deposit" />
          <StatusBadge kind="transaction" status="withdrawal" />
          <StatusBadge kind="transaction" status="transfer" />
          <StatusBadge kind="outcome" status="unknown" />
        </div>
      </Demo>
      <Demo title="Stat cards">
        <StatGrid>
          <StatCard label="Customers" icon={Users} value={formatCount(12480)} caption="As of now" />
          <StatCard
            label="Deposits"
            icon={Wallet}
            value={formatMoney(123456789012)}
            caption="Today, Asia/Jerusalem"
          />
        </StatGrid>
      </Demo>
      <Demo title="Cards">
        <Card title="Account" caption="Synthetic record" actions={<Button size="sm">Edit</Button>}>
          <DescriptionList
            items={[
              {
                label: 'Account number',
                value: <CopyableValue value="IL-000-000123456" label="account number" />,
              },
              { label: 'Balance', value: <Money minor={1234550} strong /> },
              { label: 'Status', value: <StatusBadge kind="account" status="active" /> },
              { label: 'Closed on', value: null },
            ]}
          />
        </Card>
        <Card title="Flush body" flush>
          <p className="border-t border-border px-5 py-4">Content without side padding.</p>
        </Card>
      </Demo>
      <Demo title="Money">
        <div className="flex flex-wrap gap-4">
          <Money minor={250000} signed tone="positive" />
          <Money minor={-4500} signed />
          <Money minor={100} />
        </div>
      </Demo>
      <Demo title="Subject summary">
        <SubjectSummary
          title="Dana Example"
          meta="Customer C-000123"
          status={<StatusBadge kind="customer" status="active" />}
        />
      </Demo>
      <Demo title="Review summary (presentation only)">
        <div className="max-w-(--layout-dialog-md)">
          <ReviewSummary
            amountLabel="Sample amount"
            amountMinor={25000}
            currencyLabel="Israeli new shekel (ILS)"
            items={[
              { label: 'Operation', value: 'Sample operation' },
              { label: 'Account', value: 'IL-000-000123456' },
              { label: 'Description', value: '' },
            ]}
          />
        </div>
      </Demo>
    </>
  );
}
