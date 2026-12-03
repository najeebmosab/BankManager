import type { ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';

export interface OutcomeNoticeProps {
  tone: 'info' | 'warning';
  title: string;
  requestId?: string | undefined;
  children: ReactNode;
}

/**
 * What a dialog knows after an answer that did not settle the outcome, or after it was
 * checked. It never claims a success or a failure that was not confirmed.
 */
export function OutcomeNotice({ tone, title, requestId, children }: OutcomeNoticeProps) {
  return (
    <Alert tone={tone} title={title} role="alert">
      {children}
      {requestId ? <p>Request ID {requestId}</p> : null}
    </Alert>
  );
}
