import { useState } from 'react';
import type { DateRangeValue } from '@/components/forms/date-range';
import { DateRange } from '@/components/forms/DateRange';
import { SearchInput } from '@/components/forms/SearchInput';
import { Button } from '@/components/ui/button';
import { Demo } from '../Demo';

const EMPTY: DateRangeValue = { from: '', to: '' };

export default function FilterControlsSection() {
  const [query, setQuery] = useState('');
  const [range, setRange] = useState(EMPTY);
  const [report, setReport] = useState<DateRangeValue>({ from: '2026-11-01', to: '2026-11-28' });

  return (
    <>
      <Demo title="Search (debounced, never written to the address)">
        <div className="flex flex-wrap items-end gap-3">
          <SearchInput
            label="Search records"
            value={query}
            onSearch={setQuery}
            className="flex-[1_1_14rem]"
          />
          <Button
            variant="ghost"
            onClick={() => {
              setQuery('');
            }}
          >
            Clear
          </Button>
        </div>
        <SearchInput label="Disabled search" value="" onSearch={setQuery} disabled />
        <p role="status" className="text-sm text-fg-muted">
          Applied search: {query || 'none'}
        </p>
      </Demo>
      <Demo title="Date range (applies as soon as it is valid)">
        <DateRange value={range} onApply={setRange} />
        <p className="text-sm text-fg-muted">
          Applied: {range.from || 'open'} to {range.to || 'open'}
        </p>
        <DateRange value={report} onApply={setReport} maxDays={366} legend="Report date range" />
        <p className="text-sm text-fg-muted">
          Report range, at most 366 days: {report.from} to {report.to}
        </p>
      </Demo>
    </>
  );
}
