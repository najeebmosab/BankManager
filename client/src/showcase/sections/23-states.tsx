import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Demo } from '@/showcase/Demo';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { FilteredEmptyState } from '@/components/feedback/FilteredEmptyState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { PermissionDenied } from '@/components/feedback/PermissionDenied';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { LiveRegion } from '@/components/ui/live-region';
import { TextLink } from '@/components/ui/link';

export default function StatesSection() {
  const [message, setMessage] = useState('');
  const home = <TextLink to="/showcase/states">Go to your home page</TextLink>;

  return (
    <>
      <LiveRegion visuallyHidden={false} className="text-sm text-fg-secondary">
        {message}
      </LiveRegion>
      <Demo title="Loading: stats">
        <LoadingSkeleton shape="stats" />
      </Demo>
      <Demo title="Loading: table rows">
        <LoadingSkeleton count={4} />
      </Demo>
      <Demo title="Loading: details">
        <LoadingSkeleton shape="details" count={4} />
      </Demo>
      <Demo title="Empty">
        <Card>
          <EmptyState
            title="No customers yet"
            description="Customers appear here after they are created."
            actions={
              <Button variant="primary">
                <Plus aria-hidden="true" />
                Add customer
              </Button>
            }
          />
        </Card>
      </Demo>
      <Demo title="Filtered empty">
        <Card>
          <FilteredEmptyState
            onClear={() => {
              setMessage('Filters cleared (simulated)');
            }}
          />
        </Card>
      </Demo>
      <Demo title="Error, retryable">
        <Card>
          <ErrorState
            requestId="req_sample01"
            onRetry={() => {
              setMessage('Retry requested (simulated)');
            }}
          />
        </Card>
      </Demo>
      <Demo title="Error, not retryable">
        <Card>
          <ErrorState
            title="This record is not available"
            description="It may have been removed. Return to the list."
            actions={home}
          />
        </Card>
      </Demo>
      <Demo title="Permission denied">
        {/* Level 2 here, because the showcase page already has its heading. */}
        <Card>
          <PermissionDenied headingLevel={2} actions={home} />
        </Card>
      </Demo>
    </>
  );
}
