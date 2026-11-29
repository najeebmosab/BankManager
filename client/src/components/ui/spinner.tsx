import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Decorative: the surrounding control or live region must say what is in progress. */
export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle aria-hidden="true" className={cn('size-4 animate-spin', className)} />;
}
