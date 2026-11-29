import type { ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type MoneyInputProps = Omit<ComponentProps<'input'>, 'type' | 'inputMode'>;

/**
 * An ILS amount typed as text, so nothing is reformatted or rounded while typing.
 * Parse the string with `parseAmount` (or `amountSchema`) on submit.
 */
export function MoneyInput({ className, autoComplete = 'off', ...props }: MoneyInputProps) {
  return (
    <div className="relative flex items-center">
      <span aria-hidden="true" className="pointer-events-none absolute left-3 text-fg-secondary">
        ₪
      </span>
      <Input
        placeholder="0.00"
        {...props}
        type="text"
        inputMode="decimal"
        autoComplete={autoComplete}
        className={cn(
          'h-11 pr-12 pl-8 text-right text-xl font-semibold tabular-nums touch:text-xl',
          className,
        )}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-3 text-xs text-fg-secondary"
      >
        ILS
      </span>
    </div>
  );
}
