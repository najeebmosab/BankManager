import type { ReactNode } from 'react';
import { BackLink } from '@/components/ui/link';

export interface PageHeaderProps {
  /** The page `h1`. It receives focus after navigation and is never truncated. */
  title: ReactNode;
  subtitle?: ReactNode;
  /** Status badges beside the title. */
  badges?: ReactNode;
  /** Buttons for this page, with at most one primary. They fill rows below 480px. */
  actions?: ReactNode;
  /** Detail pages: the parent list. The label names the destination. */
  back?: { to: string; label: string } | undefined;
}

export function PageHeader({ title, subtitle, badges, actions, back }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      {back ? (
        <div className="-mb-2 basis-full">
          <BackLink to={back.to}>{back.label}</BackLink>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-[1_1_18rem] flex-wrap items-center gap-x-3 gap-y-1">
        <h1 tabIndex={-1} className="min-w-0">
          {title}
        </h1>
        {badges ? <div className="flex flex-wrap items-center gap-2">{badges}</div> : null}
        {/* Full width, so a short title never has the subtitle beside it. */}
        {subtitle ? <p className="max-w-none basis-full text-fg-muted">{subtitle}</p> : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap gap-2 max-xs:w-full max-xs:*:flex-[1_1_8rem]">{actions}</div>
      ) : null}
    </header>
  );
}
