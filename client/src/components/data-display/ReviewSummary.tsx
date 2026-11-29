import { cn } from '@/lib/utils';
import { type DescriptionItem, DescriptionList } from './DescriptionList';
import { Money } from './Money';

export interface ReviewSummaryProps {
  /** Names the operation and amount, shown above the figure. */
  amountLabel: string;
  /** Integer agorot, shown in full and never abbreviated. */
  amountMinor: number;
  /** The currency in words. */
  currencyLabel: string;
  /** Operation, accounts, and description, in reading order. */
  items: readonly DescriptionItem[];
  className?: string;
}

/**
 * Presentation only: no predicted balance, animation, sending, or retry behaviour.
 * All wording comes from the caller; the financial flow belongs to Stage 08.
 */
export function ReviewSummary({
  amountLabel,
  amountMinor,
  currencyLabel,
  items,
  className,
}: ReviewSummaryProps) {
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="rounded-card border-2 border-primary-soft-border bg-primary-soft p-4 text-center">
        <span className="text-sm text-fg-on-soft">{amountLabel}</span>
        <Money minor={amountMinor} size="xl" />
        <span className="text-sm text-fg-on-soft">{currencyLabel}</span>
      </div>
      <DescriptionList columns="single" items={items} />
    </div>
  );
}
