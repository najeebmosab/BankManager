import { type ComponentProps, type ReactNode, useId } from 'react';
import { cn } from '@/lib/utils';

export type CardProps = Omit<ComponentProps<'section'>, 'title' | 'ref'> & {
  /** A titled card is a region named by its heading. */
  title?: ReactNode;
  headingLevel?: 2 | 3;
  caption?: ReactNode;
  actions?: ReactNode;
  /** No side padding in the body, for tables and lists. */
  flush?: boolean;
  bodyClassName?: string;
};

export function Card({
  title,
  headingLevel = 2,
  caption,
  actions,
  flush = false,
  className,
  bodyClassName,
  children,
  'aria-label': ariaLabel,
  ...props
}: CardProps) {
  const titleId = useId();
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const Root = title || ariaLabel ? 'section' : 'div';

  return (
    <Root
      aria-labelledby={title ? titleId : undefined}
      aria-label={ariaLabel}
      className={cn('min-w-0 rounded-card border border-border bg-surface elevation-sm', className)}
      {...props}
    >
      {title || actions ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-4 sm:px-5 sm:pt-5">
          <div className="min-w-0">
            {title ? <Heading id={titleId}>{title}</Heading> : null}
            {caption ? <p className="text-xs text-fg-muted">{caption}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className={cn('space-y-4', flush ? 'pt-2' : 'p-4 sm:p-5', bodyClassName)}>
        {children}
      </div>
    </Root>
  );
}
