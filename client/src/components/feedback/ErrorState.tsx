import { CircleAlert, type LucideIcon, RefreshCw } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { CopyableValue } from '@/components/data-display/CopyableValue';
import { Button } from '@/components/ui/button';
import { EmptyState } from './EmptyState';

/** Retryable errors offer "Try again"; the others must offer navigation. */
type Recovery =
  | { onRetry: () => void; retrying?: boolean; actions?: ReactNode }
  | { onRetry?: never; retrying?: never; actions: ReactNode };

export type ErrorStateProps = Recovery & {
  title?: string;
  description?: ReactNode;
  requestId?: string | undefined;
  icon?: LucideIcon;
  headingLevel?: 1 | 2 | 3;
  headingRef?: Ref<HTMLHeadingElement>;
};

export function ErrorState({
  title = 'This information could not be loaded',
  description = 'The server returned an error. Try again. If it keeps happening, give the request ID to support.',
  requestId,
  icon = CircleAlert,
  headingLevel = 2,
  headingRef,
  onRetry,
  retrying = false,
  actions,
}: ErrorStateProps) {
  return (
    <EmptyState
      announce
      tone="danger"
      icon={icon}
      title={title}
      description={description}
      headingLevel={headingLevel}
      headingRef={headingRef}
      reference={
        requestId ? (
          <div>
            Request ID <CopyableValue value={requestId} label="request ID" flow />
          </div>
        ) : null
      }
      actions={
        <>
          {onRetry ? (
            <Button
              variant="primary"
              loading={retrying}
              loadingText="Trying again…"
              onClick={onRetry}
            >
              <RefreshCw aria-hidden="true" />
              Try again
            </Button>
          ) : null}
          {actions}
        </>
      }
    />
  );
}
