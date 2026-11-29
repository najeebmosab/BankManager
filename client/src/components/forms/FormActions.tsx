import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** Actions at the end of a page form: Cancel, then the primary action. */
export function FormActions({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-wrap justify-end gap-2', className)} {...props} />;
}
