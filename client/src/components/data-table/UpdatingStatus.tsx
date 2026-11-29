import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

export interface UpdatingStatusProps {
  active: boolean;
  className?: string | undefined;
}

/** Always mounted, so that screen readers announce the line when it appears. */
export function UpdatingStatus({ active, className }: UpdatingStatusProps) {
  return (
    <div
      role="status"
      className={cn(
        active ? 'flex items-center gap-2 text-sm text-fg-secondary' : 'sr-only',
        className,
      )}
    >
      {active ? (
        <>
          <Spinner />
          <span>Updating results — showing previous rows</span>
        </>
      ) : null}
    </div>
  );
}
