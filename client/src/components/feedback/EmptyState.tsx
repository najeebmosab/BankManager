import { Inbox, type LucideIcon } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  title: string;
  description: ReactNode;
  icon?: LucideIcon;
  tone?: 'default' | 'danger';
  /** Level 1 is for a state that replaces a whole page; it can receive focus. */
  headingLevel?: 1 | 2 | 3;
  headingRef?: Ref<HTMLHeadingElement> | undefined;
  /** A line below the description, for example a request ID. */
  reference?: ReactNode;
  /** Only actions the person is permitted to use. */
  actions?: ReactNode;
  /** Announce the title and description when the state appears after an action or load. */
  announce?: boolean;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  tone = 'default',
  headingLevel = 2,
  headingRef,
  reference,
  actions,
  announce = false,
  className,
}: EmptyStateProps) {
  const Heading = `h${headingLevel}` as const;

  return (
    <div className={cn('flex flex-col items-center gap-3 px-4 py-10 text-center', className)}>
      <div
        className={cn(
          'grid size-16 place-items-center rounded-full',
          tone === 'danger'
            ? 'bg-danger-soft text-danger-text'
            : 'bg-primary-soft text-primary-soft-text',
        )}
      >
        <Icon aria-hidden="true" className="size-10" />
      </div>
      <div
        role={announce ? (tone === 'danger' ? 'alert' : 'status') : undefined}
        className="flex flex-col items-center gap-3"
      >
        {/* A state title keeps the section size at every level and width. */}
        <Heading
          ref={headingRef}
          tabIndex={headingLevel === 1 ? -1 : undefined}
          className="text-lg"
        >
          {title}
        </Heading>
        <p className="max-w-md text-fg-secondary">{description}</p>
      </div>
      {reference ? <div className="text-xs text-fg-muted">{reference}</div> : null}
      {actions ? <div className="flex flex-wrap justify-center gap-2">{actions}</div> : null}
    </div>
  );
}
