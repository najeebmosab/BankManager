import { ForbiddenPage } from '@/features/system/ForbiddenPage';
import { AppLayout } from '@/layouts/AppLayout';
import type { ShellSession } from '@/layouts/shell-session';
import { PermissionContext, type PermissionKey } from '@/lib/permissions';

export interface ShellFrameProps {
  session: ShellSession;
  permissions: ReadonlySet<PermissionKey>;
}

/** The application shell with the permissions that drive what it presents. */
export function ShellFrame({ session, permissions }: ShellFrameProps) {
  return (
    <PermissionContext value={permissions}>
      <AppLayout session={session} forbidden={<ForbiddenPage />} />
    </PermissionContext>
  );
}
