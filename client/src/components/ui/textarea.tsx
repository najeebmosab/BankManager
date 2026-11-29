import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { controlClasses } from './input-variants';

export function Textarea({ className, rows = 3, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      data-control=""
      rows={rows}
      className={cn(controlClasses, 'min-h-20 resize-y py-2', className)}
      {...props}
    />
  );
}
