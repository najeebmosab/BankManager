import { Filter, X } from 'lucide-react';
import { type MouseEvent, useId, useRef, useState } from 'react';
import { DateRange, type DateRangeProps } from '@/components/forms/DateRange';
import { Field } from '@/components/forms/Field';
import { SearchInput, type SearchInputProps } from '@/components/forms/SearchInput';
import { SelectInput } from '@/components/forms/SelectInput';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { FilterChip, SelectFilter } from './filter-bar';
import { UpdatingStatus } from './UpdatingStatus';

export interface FilterBarProps {
  search?: Omit<SearchInputProps, 'className'> | undefined;
  filters?: readonly SelectFilter[] | undefined;
  dateRange?: Omit<DateRangeProps, 'className'> | undefined;
  /** Applied filters without a control here, for example one that arrived by a link. */
  chips?: readonly FilterChip[] | undefined;
  /** Removes every filter in one change. */
  onClearAll: () => void;
  updating?: boolean | undefined;
  /** Keeps the narrow-screen panel open, for example while a field in it has an error. */
  forceOpen?: boolean | undefined;
  /** The group's accessible name. */
  label?: string | undefined;
  className?: string | undefined;
}

// An empty value means "nothing selected" in SelectInput.
const ALL = '__all__';

function selectChips(filters: readonly SelectFilter[]): FilterChip[] {
  return filters.flatMap((filter) => {
    const { value } = filter;
    if (value === undefined) return [];
    const option = filter.options.find((candidate) => candidate.value === value);
    return [
      {
        id: filter.id,
        label: `${filter.label}: ${option?.label ?? value}`,
        onRemove: () => {
          filter.onChange(undefined);
        },
      },
    ];
  });
}

function dateChips(range: FilterBarProps['dateRange']): FilterChip[] {
  // Where a complete range is required (`maxDays`), one end cannot be removed alone.
  if (!range || range.maxDays !== undefined) return [];
  const { value, onApply } = range;
  const ends = [
    { key: 'from', label: 'From', date: value.from, cleared: { ...value, from: '' } },
    { key: 'to', label: 'To', date: value.to, cleared: { ...value, to: '' } },
  ];
  return ends
    .filter((end) => end.date !== '')
    .map((end) => ({
      id: `date-${end.key}`,
      label: `${end.label}: ${formatDate(end.date)}`,
      onRemove: () => {
        onApply(end.cleared);
      },
    }));
}

/**
 * Search, filters, active filter chips, and the updating line. Controlled: it keeps
 * only whether the narrow-screen filter panel is open. Every change should return the
 * list to page 1 (`useListSearchParams` does).
 */
export function FilterBar({
  search,
  filters = [],
  dateRange,
  chips = [],
  onClearAll,
  updating = false,
  forceOpen = false,
  label = 'Search and filters',
  className,
}: FilterBarProps) {
  const [open, setOpen] = useState(false);
  // Remounting the typed controls cancels a pending search and an unapplied date.
  const [clearCount, setClearCount] = useState(0);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const hasPanel = filters.length > 0 || dateRange !== undefined;
  const active = [...selectChips(filters), ...dateChips(dateRange), ...chips];

  // The activated chip is about to disappear, so focus moves to something that stays.
  const removeChip = (chip: FilterChip, event: MouseEvent<HTMLButtonElement>) => {
    const button = event.currentTarget;
    const neighbour = button.nextElementSibling ?? button.previousElementSibling;
    const next = active.length > 1 && neighbour instanceof HTMLElement ? neighbour : root.current;
    next?.focus();
    chip.onRemove();
  };

  return (
    <div
      ref={root}
      role="group"
      aria-label={label}
      tabIndex={-1}
      className={cn('flex min-w-0 flex-col gap-4', className)}
    >
      {search || hasPanel ? (
        <div className="flex flex-wrap items-end gap-3">
          {search ? (
            <SearchInput key={clearCount} {...search} className="flex-[1_1_14rem]" />
          ) : null}
          {hasPanel ? (
            <>
              <Button
                className="md:hidden"
                aria-expanded={open || forceOpen}
                aria-controls={panelId}
                onClick={() => {
                  setOpen((value) => !value);
                }}
              >
                <Filter aria-hidden="true" />
                {active.length > 0 ? `Filters (${String(active.length)})` : 'Filters'}
              </Button>
              <div
                id={panelId}
                className={cn(
                  'flex flex-wrap items-end gap-3 max-md:basis-full max-md:rounded-control',
                  'max-md:border max-md:border-border max-md:bg-surface max-md:p-3',
                  open || forceOpen ? 'max-md:animate-menu' : 'max-md:hidden',
                )}
              >
                {filters.map((filter) => (
                  <Field
                    key={filter.id}
                    label={filter.label}
                    className="max-md:flex-[1_1_8rem] md:min-w-40"
                  >
                    {(attributes) => (
                      <SelectInput
                        {...attributes}
                        options={[{ value: ALL, label: filter.allLabel }, ...filter.options]}
                        value={filter.value ?? ALL}
                        onValueChange={(value) => {
                          filter.onChange(value === ALL ? undefined : value);
                        }}
                      />
                    )}
                  </Field>
                ))}
                {dateRange ? (
                  <DateRange key={clearCount} {...dateRange} className="max-md:flex-[1_1_8rem]" />
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      ) : null}
      {active.length > 0 ? (
        <div role="group" aria-label="Active filters" className="flex flex-wrap items-center gap-2">
          <span aria-hidden="true" className="text-xs text-fg-muted">
            Active filters
          </span>
          {active.map((chip) => (
            <button
              key={chip.id}
              type="button"
              aria-label={`Remove filter ${chip.label}`}
              className={cn(
                'inline-flex min-h-8 max-w-full items-center gap-2 rounded-full border pr-2 pl-3',
                'border-primary-soft-border bg-primary-soft text-sm text-primary-soft-text',
                'touch:min-h-11',
              )}
              onClick={(event) => {
                removeChip(chip, event);
              }}
            >
              <span className="min-w-0 wrap-anywhere">{chip.label}</span>
              <X aria-hidden="true" className="size-4" />
            </button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              root.current?.focus();
              setClearCount((count) => count + 1);
              onClearAll();
            }}
          >
            Clear all
          </Button>
        </div>
      ) : null}
      <UpdatingStatus active={updating} />
    </div>
  );
}
