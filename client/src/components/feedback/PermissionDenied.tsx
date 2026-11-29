import { ShieldAlert } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { EmptyState } from './EmptyState';

export interface PermissionDeniedProps {
  /** A destination the person may open. */
  actions: ReactNode;
  title?: string;
  description?: string;
  headingLevel?: 1 | 2 | 3;
  headingRef?: Ref<HTMLHeadingElement>;
}

/** Explains a refusal without naming or requesting the protected data. */
export function PermissionDenied({
  actions,
  title = 'You do not have access to this page',
  description = 'Your role does not include the permission this page needs. Ask an administrator if you need it.',
  headingLevel = 1,
  headingRef,
}: PermissionDeniedProps) {
  return (
    <EmptyState
      icon={ShieldAlert}
      title={title}
      description={description}
      headingLevel={headingLevel}
      headingRef={headingRef}
      actions={actions}
    />
  );
}
