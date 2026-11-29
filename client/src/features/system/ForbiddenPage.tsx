import { PermissionDenied } from '@/components/feedback/PermissionDenied';
import { HomeLink } from './HomeLink';

/** SYS-403. It neither names nor requests the protected data. */
export function ForbiddenPage() {
  return <PermissionDenied actions={<HomeLink />} />;
}
