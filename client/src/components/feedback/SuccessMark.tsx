import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Decorative: the heading beside it states what succeeded. */
export function SuccessMark({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'mx-auto grid size-16 animate-pop place-items-center rounded-full',
        'bg-success-soft text-success-text',
        className,
      )}
    >
      <Check className="size-10" />
    </div>
  );
}
