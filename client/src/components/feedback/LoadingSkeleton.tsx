import { Skeleton } from '@/components/ui/skeleton';
import { StatGrid } from '@/components/ui/stat-card';
import { cn } from '@/lib/utils';

export interface LoadingSkeletonProps {
  /** The shape of the result being loaded. */
  shape?: 'table' | 'stats' | 'details';
  /** Rows, or cards for `stats`. */
  count?: number;
  className?: string;
}

const card = 'rounded-card border border-border bg-surface elevation-sm';
const row = 'flex justify-between gap-4 border-b border-border-subtle px-5 py-4 last:border-b-0';

export function LoadingSkeleton({ shape = 'table', count, className }: LoadingSkeletonProps) {
  const items = Array.from({ length: count ?? (shape === 'stats' ? 4 : 6) }, (_, index) => index);

  return (
    <div role="status" className={cn('min-w-0', className)}>
      <span className="sr-only">Loading</span>
      <div aria-hidden="true">
        {shape === 'stats' ? (
          <StatGrid>
            {items.map((index) => (
              <div key={index} data-skeleton-item className={cn(card, 'space-y-2 px-5 py-4')}>
                <Skeleton className="w-[55%]" />
                <Skeleton className="w-3/4" />
                <Skeleton className="w-2/5" />
              </div>
            ))}
          </StatGrid>
        ) : (
          <div className={card}>
            {items.map((index) => (
              <div key={index} data-skeleton-item className={row}>
                {shape === 'details' ? (
                  <>
                    <Skeleton className="w-[22%]" />
                    <Skeleton className="w-[48%]" />
                  </>
                ) : (
                  <>
                    <Skeleton className="w-[18%]" />
                    <Skeleton className={index % 2 ? 'w-[28%]' : 'w-[34%]'} />
                    <Skeleton className="w-[14%]" />
                    <Skeleton className="w-[12%]" />
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
