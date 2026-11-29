import { Field } from '@/components/forms/Field';
import { SelectInput } from '@/components/forms/SelectInput';
import type { SortOrder } from './data-table-features';
import type { SortOptionView } from './data-table-view';

const ORDERS: readonly { value: SortOrder; label: string }[] = [
  { value: 'asc', label: 'Ascending' },
  { value: 'desc', label: 'Descending' },
];

export interface DataTableSortControlProps {
  caption: string;
  /** The sortable, permitted columns in column order. Must not be empty. */
  options: readonly SortOptionView[];
  /** The order of the sort in effect. */
  order: SortOrder;
}

/**
 * Sorting for the record list, which has no column headers. It shows only under 40rem of
 * width, like the list, and holds no state: the values are the caller's sort.
 */
export function DataTableSortControl({ caption, options, order }: DataTableSortControlProps) {
  // Undefined when the sort in effect belongs to a column that is not offered.
  const selected = options.find((option) => option.selected);

  return (
    // The transparent side borders give this container the same width as the one around
    // the table and the record list, so both switch at the same point.
    <div className="@container/sort min-w-0 border-x border-transparent">
      <div
        role="group"
        aria-label={`${caption} sorting`}
        className="mb-4 hidden grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3 @max-[40rem]/sort:grid"
      >
        <Field label="Sort by">
          {(control) => (
            <SelectInput
              {...control}
              options={options.map(({ id, label }) => ({ value: id, label }))}
              value={selected?.id ?? ''}
              placeholder={selected ? undefined : 'Choose a column'}
              onValueChange={(id) => {
                options.find((option) => option.id === id)?.select();
              }}
            />
          )}
        </Field>
        <Field label="Direction">
          {(control) => (
            <SelectInput
              {...control}
              options={ORDERS}
              value={order}
              // A direction means nothing until one of the offered columns is sorted.
              disabled={selected === undefined}
              onValueChange={(value) => {
                const next = ORDERS.find((candidate) => candidate.value === value);
                if (next) selected?.setOrder(next.value);
              }}
            />
          )}
        </Field>
      </div>
    </div>
  );
}
