import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { controlClasses, inputHeightClasses } from './input-variants';

export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return (
    <input
      data-control=""
      type={type}
      className={cn(
        controlClasses,
        inputHeightClasses,
        // Date fields focus an inner segment, so the field itself shows the ring.
        type === 'date' &&
          'focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus-ring',
        className,
      )}
      {...props}
    />
  );
}
