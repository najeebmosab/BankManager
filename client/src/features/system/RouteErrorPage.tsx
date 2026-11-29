import { useEffect, useRef } from 'react';
import { ErrorState } from '@/components/feedback/ErrorState';
import { Button } from '@/components/ui/button';
import { PRODUCT_NAME } from '@/layouts/shell-session';

/**
 * SYS-500 for a page that failed to render. Error details are never displayed. Both
 * actions load the document again, which discards the broken application state.
 */
export function RouteErrorPage() {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.title = `Something went wrong · ${PRODUCT_NAME}`;
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <ErrorState
      headingLevel={1}
      headingRef={headingRef}
      title="Something went wrong"
      description="The page could not be displayed. Try again. If it keeps happening, contact support."
      onRetry={() => {
        window.location.reload();
      }}
      actions={
        <Button asChild>
          <a href="/">Go to your home page</a>
        </Button>
      }
    />
  );
}
