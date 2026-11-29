import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type StatCardProps = ComponentProps<'div'> & {
  label: string;
  /** Already formatted, for example with `formatMoney` or `formatCount`. */
  value: string;
  icon?: LucideIcon;
  /** States the period, or "as of now". */
  caption?: ReactNode;
  footer?: ReactNode;
};

/** The caller omits the whole card when the person lacks the permission. */
export function StatCard({
  label,
  value,
  icon: Icon,
  caption,
  footer,
  className,
  ...props
}: StatCardProps) {
  return (
    <div
      className={cn(
        '@container flex min-w-0 flex-col gap-2 rounded-card border border-border',
        'bg-surface px-5 py-4 elevation-sm',
        className,
      )}
      {...props}
    >
      <div className="flex items-center gap-2 text-sm font-medium text-fg-secondary">
        {Icon ? <Icon aria-hidden="true" className="size-4" /> : null}
        <span>{label}</span>
      </div>
      <div className="text-[length:clamp(var(--font-size-xl),10cqi,var(--font-size-3xl))] leading-tight font-semibold tracking-tight wrap-anywhere tabular-nums">
        {value}
      </div>
      {caption ? <div className="text-xs text-fg-muted">{caption}</div> : null}
      {footer}
    </div>
  );
}

/** Responsive grid of stat cards. */
export function StatGrid({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'grid grid-cols-[repeat(auto-fit,minmax(min(100%,13.5rem),1fr))] gap-4',
        className,
      )}
      {...props}
    />
  );
}
