import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  checkDateRange,
  type DateRangeCheck,
  type DateRangeRules,
  type DateRangeValue,
} from './date-range';
import { Field } from './Field';

export type DateRangeProps = DateRangeRules & {
  /** The applied range. */
  value: DateRangeValue;
  /** Called as soon as a changed range is valid (decision D-05). */
  onApply: (value: DateRangeValue) => void;
  /** Every edit's check, also an invalid one that is not applied (reports, D9-10). */
  onCheck?: ((check: DateRangeCheck) => void) | undefined;
  legend?: string | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
};

export function DateRange({
  value,
  onApply,
  maxDays,
  required,
  onCheck,
  legend = 'Date range (Asia/Jerusalem)',
  disabled = false,
  className,
}: DateRangeProps) {
  const [state, setState] = useState({ draft: value, seen: value });

  // Adjusted during render when the applied range changes from outside.
  if (value.from !== state.seen.from || value.to !== state.seen.to) {
    setState({ draft: value, seen: value });
  }

  const { draft } = state;
  const check = checkDateRange(draft, { maxDays, required });

  const change = (next: DateRangeValue) => {
    setState((current) => ({ ...current, draft: next }));
    const result = checkDateRange(next, { maxDays, required });
    onCheck?.(result);
    if (result.status === 'valid') onApply(next);
  };

  return (
    <fieldset
      disabled={disabled}
      className={cn('flex min-w-0 flex-wrap items-start gap-3 border-0 p-0', className)}
    >
      <legend className="sr-only">{legend}</legend>
      <Field label="From" className="max-md:flex-[1_1_8rem] md:min-w-40">
        {(attributes) => (
          <Input
            {...attributes}
            type="date"
            value={draft.from}
            onChange={(event) => {
              change({ from: event.target.value, to: draft.to });
            }}
          />
        )}
      </Field>
      <Field
        label="To"
        className="max-md:flex-[1_1_8rem] md:min-w-40"
        error={check.status === 'invalid' ? check.error : undefined}
      >
        {(attributes) => (
          <Input
            {...attributes}
            type="date"
            value={draft.to}
            onChange={(event) => {
              change({ from: draft.from, to: event.target.value });
            }}
          />
        )}
      </Field>
    </fieldset>
  );
}
