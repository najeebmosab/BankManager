import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';

export interface MoneyProps {
  /** Integer agorot. */
  minor: number;
  /** Prefix a positive amount with "+". */
  signed?: boolean;
  tone?: 'default' | 'positive';
  strong?: boolean;
  /** `xl` is the large review amount, which may wrap. */
  size?: 'inherit' | 'xl';
  className?: string;
}

export function Money({
  minor,
  signed = false,
  tone = 'default',
  strong = false,
  size = 'inherit',
  className,
}: MoneyProps) {
  return (
    <span
      className={cn(
        'whitespace-nowrap tabular-nums',
        tone === 'positive' && 'text-success-text',
        strong && 'font-semibold',
        size === 'xl' &&
          'block text-4xl font-semibold tracking-tight wrap-anywhere whitespace-normal',
        className,
      )}
    >
      {formatMoney(minor, { signed })}
    </span>
  );
}
