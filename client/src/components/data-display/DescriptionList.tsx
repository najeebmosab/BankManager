import type { ComponentProps, ReactNode } from 'react';
import { EMPTY_VALUE } from '@/lib/dates';
import { cn } from '@/lib/utils';

export interface DescriptionItem {
  /** Unique within one list. */
  label: string;
  /** `null`, `undefined`, and the empty string show an em dash. */
  value?: ReactNode;
}

export type DescriptionListProps = Omit<ComponentProps<'dl'>, 'children'> & {
  items: readonly DescriptionItem[];
  /** `single`: one column with right-aligned values, as used in reviews. */
  columns?: 'auto' | 'single';
};

export function DescriptionList({
  items,
  columns = 'auto',
  className,
  ...props
}: DescriptionListProps) {
  const single = columns === 'single';

  return (
    <dl
      className={cn(
        'grid',
        single
          ? 'grid-cols-1 gap-3'
          : 'grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-x-6 gap-y-4',
        className,
      )}
      {...props}
    >
      {items.map(({ label, value }) => (
        <div
          key={label}
          className={cn(
            'min-w-0',
            single &&
              'flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-border-subtle pb-3',
          )}
        >
          <dt className="text-xs text-fg-muted">{label}</dt>
          <dd className={cn('min-w-0 wrap-anywhere', single && 'ml-auto text-right')}>
            {value === null || value === undefined || value === '' ? EMPTY_VALUE : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
