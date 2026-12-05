import { UserPlus, Users } from 'lucide-react';
import { BarChart } from '@/components/data-display/BarChart';
import { Distribution } from '@/components/data-display/Distribution';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Card } from '@/components/ui/card';
import { StatCard, StatGrid } from '@/components/ui/stat-card';
import { countOf } from '@/features/dashboard/dashboard-text';
import { formatCount } from '@/lib/money';
import { useCustomerReport } from './report-api';
import type { ReportRange } from './report-keys';
import type { CustomerReport } from './report-model';
import { asOfText, periodText } from './report-text';
import { ReportBody, ReportError, ReportLoading, ReportSection } from './ReportParts';

function CustomerFigures({ report }: { report: CustomerReport }) {
  const { newCustomers, currentByStatus: status } = report;
  const total = status.active + status.suspended + status.inactive;

  return (
    <>
      <ReportSection title="New customers in the period" caption={periodText(report.period)}>
        <StatGrid>
          <StatCard
            label="New customers"
            icon={UserPlus}
            value={formatCount(newCustomers.total)}
            caption="By creation date"
          />
        </StatGrid>
        {newCustomers.total > 0 ? (
          <Card title="New customers per day" headingLevel={3}>
            <BarChart
              title="New customers per day"
              series={[{ key: 'count', label: 'New customers', tone: 'deposit' }]}
              points={newCustomers.daily.map((day) => ({
                date: day.date,
                values: { count: day.count },
              }))}
              format={formatCount}
              summary={`Total: ${countOf(newCustomers.total, 'new customer')}.`}
            />
          </Card>
        ) : (
          <Card>
            <EmptyState
              icon={Users}
              headingLevel={3}
              title="No new customers in this period"
              description="Choose another date range."
            />
          </Card>
        )}
      </ReportSection>
      <ReportSection title="Customers by current status" caption={asOfText(report.asOf)}>
        <Card title={`${countOf(total, 'customer')} in total`} headingLevel={3}>
          <Distribution
            label="Customers by status"
            items={[
              {
                label: 'Active',
                value: status.active,
                display: formatCount(status.active),
                tone: 'success',
              },
              {
                label: 'Suspended',
                value: status.suspended,
                display: formatCount(status.suspended),
                tone: 'warning',
              },
              {
                label: 'Inactive',
                value: status.inactive,
                display: formatCount(status.inactive),
                tone: 'neutral',
              },
            ]}
          />
        </Card>
      </ReportSection>
    </>
  );
}

/** RPT-02 (API-44): new customers in the period, and the current status breakdown. */
export function CustomerReportView({ range }: { range: ReportRange }) {
  const query = useCustomerReport(range);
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
      <CustomerFigures report={query.data} />
    </ReportBody>
  );
}
