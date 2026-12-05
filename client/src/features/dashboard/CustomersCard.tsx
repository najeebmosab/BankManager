import { Distribution } from '@/components/data-display/Distribution';
import { Card } from '@/components/ui/card';
import { formatCount } from '@/lib/money';
import type { DashboardSummary } from './dashboard-model';

type Customers = NonNullable<DashboardSummary['customers']>;

/** DSH-01 "Customers by status": present only when API-40 returned `customers`. */
export function CustomersCard({ customers }: { customers: Customers }) {
  const { byStatus } = customers;
  return (
    <Card title="Customers by status" caption="As of now">
      {customers.total > 0 ? (
        <Distribution
          label="Customers by status"
          items={[
            {
              label: 'Active',
              value: byStatus.active,
              display: formatCount(byStatus.active),
              tone: 'success',
            },
            {
              label: 'Suspended',
              value: byStatus.suspended,
              display: formatCount(byStatus.suspended),
              tone: 'warning',
            },
            {
              label: 'Inactive',
              value: byStatus.inactive,
              display: formatCount(byStatus.inactive),
              tone: 'neutral',
            },
          ]}
        />
      ) : (
        <p className="text-fg-muted">No customers yet.</p>
      )}
    </Card>
  );
}
