import type { SelectOption } from '@/components/forms/SelectInput';

export interface SelectFilter {
  id: string;
  label: string;
  /** The "no filter" choice, for example "All statuses". */
  allLabel: string;
  options: readonly SelectOption[];
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}

export interface FilterChip {
  id: string;
  /** What is applied, for example "Customer: CUS-1". */
  label: string;
  onRemove: () => void;
}

/** A select filter whose value keeps its union type, for example an account status. */
export function defineSelectFilter<TValue extends string>(filter: {
  id: string;
  label: string;
  allLabel: string;
  options: readonly { value: TValue; label: string }[];
  value: TValue | undefined;
  onChange: (value: TValue | undefined) => void;
}): SelectFilter {
  return {
    ...filter,
    onChange: (next) => {
      filter.onChange(filter.options.find((option) => option.value === next)?.value);
    },
  };
}
