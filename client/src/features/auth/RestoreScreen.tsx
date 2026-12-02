/**
 * SYS-LOAD while the session is restored, and its failure (SYS-503 for an unavailable
 * service). Nothing protected and no sign-in form is shown before the identity is known.
 */
import { ServerOff, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { Spinner } from '@/components/ui/spinner';
import { BareLayout } from '@/layouts/BareLayout';
import { useDocumentTitle } from '@/layouts/use-document-title';
import type { ApiError } from '@/lib/api-error';

export const SLOW_AFTER_MS = 5000;

function Restoring() {
  const [slow, setSlow] = useState(false);
  useDocumentTitle('Restoring your session');

  useEffect(() => {
    const timer = setTimeout(() => {
      setSlow(true);
    }, SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);

  return (
    <BareLayout>
      <div role="status" aria-busy="true" className="flex flex-col items-center gap-4">
        <Spinner className="size-10" />
        <h1 className="sr-only">Restoring your session</h1>
        <p>Restoring your session…</p>
        {slow ? <p className="text-fg-muted">This is taking longer than usual.</p> : null}
      </div>
      {/* The placeholder is decoration: the status above says what is happening. */}
      <div
        aria-hidden="true"
        className="w-full max-w-(--layout-dialog-sm) rounded-card border border-border bg-surface px-5 py-6 elevation-sm xs:p-8"
      >
        <LoadingSkeleton shape="details" count={3} />
      </div>
    </BareLayout>
  );
}

function failureText(error: ApiError) {
  if (error.code === 'SERVICE_UNAVAILABLE') {
    return {
      icon: ServerOff,
      title: 'The service is temporarily unavailable',
      description: 'Wait a moment, then try again.',
    };
  }
  let description = 'The server returned an error. Try again.';
  if (error.status === 0) description = 'The server cannot be reached. Try again.';
  if (error.code === 'RATE_LIMITED') {
    description = 'Too many requests. Wait a moment, then try again.';
  }
  return { icon: WifiOff, title: 'Your session could not be restored', description };
}

export interface RestoreFailureProps {
  error: ApiError;
  retrying: boolean;
  onRetry: () => void;
}

function RestoreFailure({ error, retrying, onRetry }: RestoreFailureProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { icon, title, description } = failureText(error);
  useDocumentTitle(title);
  // A failed retry changes nothing on screen, so it is also said.
  const [retried, setRetried] = useState(false);
  if (retrying && !retried) setRetried(true);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <BareLayout>
      <ErrorState
        headingLevel={1}
        headingRef={headingRef}
        icon={icon}
        title={title}
        description={description}
        requestId={error.requestId}
        onRetry={onRetry}
        retrying={retrying}
      />
      {/* Present from the start and emptied during a retry, so each failure is news. */}
      <p role="status" className="sr-only">
        {retried && !retrying ? `The retry did not succeed. ${description}` : ''}
      </p>
    </BareLayout>
  );
}

export type RestoreScreenProps = { failure?: undefined } | { failure: RestoreFailureProps };

export function RestoreScreen({ failure }: RestoreScreenProps) {
  return failure ? <RestoreFailure {...failure} /> : <Restoring />;
}
