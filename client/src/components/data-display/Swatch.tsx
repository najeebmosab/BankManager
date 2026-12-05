import { cn } from '@/lib/utils';
import { SWATCH_FILL, type SwatchTone } from './chart-series';

/** The legend mark of a series or a distribution part. Decorative: the label is text. */
export function Swatch({ tone, className }: { tone: SwatchTone; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block size-3 flex-none rounded-[2px]', SWATCH_FILL[tone], className)}
    />
  );
}
