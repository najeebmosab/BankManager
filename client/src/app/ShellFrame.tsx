import { ForbiddenPage } from '@/features/system/ForbiddenPage';
import { AppLayout, type AppLayoutProps } from '@/layouts/AppLayout';
import { PermissionContext, type PermissionKey } from '@/lib/permissions';

export interface ShellFrameProps extends Omit<AppLayoutProps, 'forbidden'> {
  permissions: ReadonlySet<PermissionKey>;
}

/** The application shell with the permissions that drive what it presents. */
export function ShellFrame({ permissions, ...layout }: ShellFrameProps) {
  return (
    <PermissionContext value={permissions}>
      <AppLayout {...layout} forbidden={<ForbiddenPage />} />
    </PermissionContext>
  );
}
