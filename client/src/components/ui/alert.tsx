import { CircleAlert, CircleCheck, Info, type LucideIcon, TriangleAlert } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { alertVariants, type AlertTone } from './alert-variants';

const ICONS: Record<AlertTone, LucideIcon> = {
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  danger: CircleAlert,
};

export type AlertProps = Omit<ComponentProps<'div'>, 'title'> & {
  tone?: AlertTone;
  title?: ReactNode;
  actions?: ReactNode;
  /**
   * Announce an alert that appears after the page is shown: `danger` becomes
   * `role="alert"`, every other tone `role="status"`. An explicit `role` wins.
   * Static page content stays silent.
   */
  live?: boolean;
};

export function Alert({
  tone = 'info',
  title,
  actions,
  live = false,
  role,
  className,
  children,
  ...props
}: AlertProps) {
  const Icon = ICONS[tone];
  const liveRole = tone === 'danger' ? 'alert' : 'status';

  return (
    <div
      role={role ?? (live ? liveRole : undefined)}
      className={cn(alertVariants({ tone }), className)}
      {...props}
    >
      <Icon aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? (
          <div className={cn('space-y-2', Boolean(title) && 'mt-1')}>{children}</div>
        ) : null}
        {actions ? <div className="mt-2 flex flex-wrap gap-2 pt-1">{actions}</div> : null}
      </div>
    </div>
  );
}
