import { Calendar } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { FilterBar } from '@/components/data-table/FilterBar';
import { EmptyState } from '@/components/feedback/EmptyState';
import type { DateRangeValue } from '@/components/forms/date-range';
import { Card } from '@/components/ui/card';
import { LinkTabs } from '@/components/ui/tabs';
import { PageHeader } from '@/layouts/PageHeader';
import { AccountReportView } from './AccountReportView';
import { CustomerReportView } from './CustomerReportView';
import { EmployeeReportView } from './EmployeeReportView';
import { FinancialReportView } from './FinancialReportView';
import {
  readReportAddress,
  REPORT_LABEL,
  REPORT_RANGE_RULES,
  REPORT_TYPES,
  reportTabPath,
} from './report-range';

const rangeKey = ({ from, to }: DateRangeValue) => `${from}/${to}`;

/**
 * RPT-01 to 04 at `/reports` (D9-10). The tab and the range are in the address; the
 * range is shared by the tabs. An invalid range, typed or in the address, shows a field
 * error and requests nothing. On phones the range sits behind the Filters disclosure.
 */
export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const { report, range, valid } = readReportAddress(params);
  // An edit that is not applied: the range it was typed over, so that it no longer
  // counts once the address changes (for example after going back).
  const [typedInvalid, setTypedInvalid] = useState<string | null>(null);
  const invalid = !valid || typedInvalid === rangeKey(range);

  const apply = (next: DateRangeValue) => {
    setParams(
      (current) => {
        const written = new URLSearchParams(current);
        written.set('from', next.from);
        written.set('to', next.to);
        // A new range starts the employee list on its first page.
        written.delete('page');
        return written;
      },
      { preventScrollReset: true },
    );
  };

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Calculated from stored records. Dates are Asia/Jerusalem business dates; both ends are included."
      />
      <LinkTabs
        label="Report type"
        items={REPORT_TYPES.map((type) => ({
          to: reportTabPath(type, params),
          label: REPORT_LABEL[type],
          current: type === report,
        }))}
      />
      <FilterBar
        label="Report period"
        // An invalid range keeps its fields and their error visible on a phone (review M1).
        forceOpen={invalid}
        dateRange={{
          ...REPORT_RANGE_RULES,
          legend: 'Report period (Asia/Jerusalem business dates)',
          value: range,
          onApply: apply,
          onCheck: (check) => {
            if (check.status === 'invalid') setTypedInvalid(rangeKey(range));
            if (check.status === 'valid') setTypedInvalid(null);
          },
        }}
        // The range is required: there is nothing to clear.
        onClearAll={() => undefined}
      />
      {invalid ? (
        <Card>
          <EmptyState
            icon={Calendar}
            title="Correct the date range"
            description="No report is requested until the range is valid. The error is shown under the dates above."
          />
        </Card>
      ) : report === 'financial' ? (
        <FinancialReportView range={range} />
      ) : report === 'customers' ? (
        <CustomerReportView range={range} />
      ) : report === 'accounts' ? (
        <AccountReportView range={range} />
      ) : (
        <EmployeeReportView range={range} />
      )}
    </>
  );
}
