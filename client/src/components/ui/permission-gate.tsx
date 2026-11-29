import type { ReactNode } from 'react';
import { type PermissionKey, useCan } from '@/lib/permissions';

export interface PermissionGateProps {
  /** Every key must be granted. */
  permissions: readonly [PermissionKey, ...PermissionKey[]];
  children: ReactNode;
}

/** A usability aid, never a security control: the server decides. */
export function PermissionGate({ permissions, children }: PermissionGateProps) {
  const can = useCan();
  return can(...permissions) ? children : null;
}
