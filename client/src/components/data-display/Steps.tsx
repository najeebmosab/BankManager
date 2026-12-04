import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StepsProps {
  /** In order, for example Details, Review, Result. */
  labels: readonly string[];
  /** Index of the current step. */
  current: number;
  className?: string;
}

/**
 * Catalog "Steps" (financial and audit): an ordered list, the current step marked with
 * `aria-current="step"`, completed steps with a check. Not navigation.
 */
export function Steps({ labels, current, className }: StepsProps) {
  return (
    <ol className={cn('flex flex-wrap gap-x-5 gap-y-2', className)}>
      {labels.map((label, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li
            key={label}
            aria-current={active ? 'step' : undefined}
            className={cn(
              'flex items-center gap-2 text-sm text-fg-muted',
              active && 'font-semibold text-fg',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid size-6 place-items-center rounded-full border border-control-border text-xs',
                active && 'border-primary-hover bg-primary-hover text-fg-inverse',
                done && 'border-primary-soft bg-primary-soft text-primary-soft-text',
              )}
            >
              {done ? <Check className="size-4" /> : index + 1}
            </span>
            <span>
              {label}
              {done ? <span className="sr-only"> (completed)</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
