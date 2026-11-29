import type { ReactNode } from 'react';
import { Banner } from './Banner';

export interface UnresolvedOperationWarningProps {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/**
 * Presentation only. All wording comes from the caller, and detecting, storing, and
 * resolving an operation belong to Stage 08. It has no dismiss control.
 */
export function UnresolvedOperationWarning(props: UnresolvedOperationWarningProps) {
  return <Banner tone="warning" {...props} />;
}
