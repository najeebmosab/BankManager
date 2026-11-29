import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** One placeholder bar. Use inside `LoadingSkeleton`, which announces the loading. */
export function Skeleton({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      aria-hidden="true"
      className={cn('block h-3.5 w-full animate-pulse rounded-xs bg-neutral-soft', className)}
      {...props}
    />
  );
}
