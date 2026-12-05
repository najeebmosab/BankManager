import { CircleAlert } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { UpdatingStatus } from '@/components/data-table/UpdatingStatus';
import { CopyableValue } from '@/components/data-display/CopyableValue';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { Card } from '@/components/ui/card';
import { isOutOfRange, requestIdOf } from '@/features/dashboard/dashboard-text';

/** A titled part of a report: what it shows, then for which period or moment. */
export function ReportSection({
  title,
  caption,
  children,
}: {
  title: string;
  caption: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <div>
        <h2 id={id}>{title}</h2>
        <p className="text-fg-muted">{caption}</p>
      </div>
      {children}
    </section>
  );
}

/** Skeletons matching the final layout: figures, then a chart or a table. */
export function ReportLoading({ shape }: { shape: 'chart' | 'table' }) {
  return (
    <div className="flex min-w-0 flex-col gap-4 md:gap-6">
      {shape === 'chart' ? <LoadingSkeleton shape="stats" count={4} /> : null}
      <LoadingSkeleton shape={shape} count={8} />
    </div>
  );
}

export interface ReportErrorProps {
  error: unknown;
  retrying: boolean;
  onRetry: () => void;
}

/**
 * A failed report. AGGREGATE_OUT_OF_RANGE shows no figure at all and no approximation
 * (BR-LIM-03, BR-RPT-06); any other failure offers a retry.
 */
export function ReportError({ error, retrying, onRetry }: ReportErrorProps) {
  const requestId = requestIdOf(error);
  if (isOutOfRange(error)) {
    return (
      <Card>
        <EmptyState
          announce
          tone="danger"
          icon={CircleAlert}
          title="Totals are too large to report exactly"
          description="A total for this report is outside the range that can be calculated exactly, so no approximate figure is shown. Try a shorter date range. (AGGREGATE_OUT_OF_RANGE)"
          reference={
            requestId ? (
              <div>
                Request ID <CopyableValue value={requestId} label="request ID" flow />
              </div>
            ) : null
          }
        />
      </Card>
    );
  }
  return (
    <Card>
      <ErrorState
        title="The report could not be loaded"
        requestId={requestId}
        retrying={retrying}
        onRetry={onRetry}
      />
    </Card>
  );
}

/** The figures of a loaded report; previous figures stay visible while updating. */
export function ReportBody({ updating, children }: { updating: boolean; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-4 md:gap-6">
      <UpdatingStatus active={updating} />
      <div
        aria-busy={updating || undefined}
        data-updating={updating || undefined}
        className="flex min-w-0 flex-col gap-4 md:gap-6"
      >
        {children}
      </div>
    </div>
  );
}
