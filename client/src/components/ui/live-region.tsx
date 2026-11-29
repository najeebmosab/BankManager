import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export type LiveRegionProps = Omit<ComponentProps<'div'>, 'role' | 'aria-live'> & {
  /** `assertive` is for errors only. */
  politeness?: 'polite' | 'assertive';
  visuallyHidden?: boolean;
};

/**
 * Announces changes of its content. Keep it mounted, empty while there is nothing to
 * say: content that arrives together with the region is usually not announced.
 */
export function LiveRegion({
  politeness = 'polite',
  visuallyHidden = true,
  className,
  ...props
}: LiveRegionProps) {
  return (
    <div
      role={politeness === 'assertive' ? 'alert' : 'status'}
      aria-live={politeness}
      aria-atomic="true"
      className={cn(visuallyHidden && 'sr-only', className)}
      {...props}
    />
  );
}
