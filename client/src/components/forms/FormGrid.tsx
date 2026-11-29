import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** One column in narrow containers; more once fields can be at least 224px wide. */
export function FormGrid({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] items-start gap-4',
        className,
      )}
      {...props}
    />
  );
}
