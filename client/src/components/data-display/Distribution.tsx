import { cn } from '@/lib/utils';
import { shareOf, type SwatchTone, SWATCH_FILL } from './chart-series';
import { Swatch } from './Swatch';

export interface DistributionItem {
  label: string;
  /** A non-negative count or integer agorot; only its proportion is drawn. */
  value: number;
  /** The value as shown, already formatted. */
  display: string;
  tone: SwatchTone;
}

export interface DistributionProps {
  /** Names the bar, for example "Customers by status". */
  label: string;
  items: readonly DistributionItem[];
  className?: string | undefined;
}

/**
 * A proportional bar with a list giving each value and share as text (prototype
 * `ui.distribution`). Parts differ by pattern as well as colour.
 */
export function Distribution({ label, items, className }: DistributionProps) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const shares = items.map((item) => shareOf(item.value, total));

  return (
    <div className={cn('min-w-0', className)}>
      <div
        role="img"
        aria-label={`${label}: ${items
          .map((item, index) => `${item.label} ${item.display}, ${String(shares[index])}%`)
          .join('; ')}`}
        className="flex h-3.5 gap-0.5 overflow-hidden rounded-full"
      >
        {items
          .filter((item) => item.value > 0)
          .map((item) => (
            <span
              key={item.label}
              className={cn('min-w-1 basis-0', SWATCH_FILL[item.tone])}
              style={{ flexGrow: item.value / total }}
            />
          ))}
      </div>
      <ul className="mt-3">
        {items.map((item, index) => (
          <li
            key={item.label}
            className="grid min-h-8 grid-cols-[auto_minmax(0,1fr)_auto_3rem] items-center gap-3"
          >
            <Swatch tone={item.tone} />
            <span className="min-w-0 wrap-anywhere">{item.label}</span>
            <strong className="font-semibold whitespace-nowrap tabular-nums">{item.display}</strong>
            <span className="text-right text-fg-muted tabular-nums">{shares[index]}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
