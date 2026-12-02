import { FileQuestion } from 'lucide-react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { HomeLink } from './HomeLink';

/** SYS-404. The requested address is never echoed into the page. */
export function NotFoundPage({ homePath }: { homePath?: string }) {
  return (
    <EmptyState
      icon={FileQuestion}
      headingLevel={1}
      title="Page not found"
      description="The address does not match any page. It may be mistyped or out of date."
      actions={<HomeLink to={homePath} />}
    />
  );
}
