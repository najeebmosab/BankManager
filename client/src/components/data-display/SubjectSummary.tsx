import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface SubjectSummaryProps {
  /** The record's name. */
  title: ReactNode;
  /** Identifiers. */
  meta?: ReactNode;
  /** Usually a `StatusBadge`. */
  status?: ReactNode;
  className?: string;
}

/** The record a confirmation is about, shown at the top of the dialog. */
export function SubjectSummary({ title, meta, status, className }: SubjectSummaryProps) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-control',
        'border border-border bg-surface-sunken px-4 py-3',
        className,
      )}
    >
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {meta ? <div className="text-sm wrap-anywhere text-fg-secondary">{meta}</div> : null}
      </div>
      {status}
    </div>
  );
}
