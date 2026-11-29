import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { controlClasses, inputHeightClasses } from './input-variants';

/**
 * The browser's own select, as in the approved prototype. The platform provides the
 * option list, its keyboard model, and its accessibility tree, so nothing on the page
 * is hidden or trapped while it is open.
 */
export function NativeSelect({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <span className={cn('relative block w-full min-w-0', className)}>
      <select
        data-control=""
        className={cn(
          controlClasses,
          inputHeightClasses,
          'appearance-none truncate pr-8',
          // Muted while a placeholder option is selected. The options set their own
          // color, so an open list never looks disabled.
          '[&:has(option[data-placeholder]:checked)]:text-fg-muted',
          '[&>option]:text-fg [&>option:disabled]:text-fg-muted',
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2"
      />
    </span>
  );
}
