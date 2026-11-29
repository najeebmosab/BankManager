import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { PERMISSIONS_FIXTURE, SESSION_FIXTURE } from '../session-fixture';
import { ShellFrame } from '../ShellFrame';
import { parsePreviewPermissions, PREVIEW_PARAMETER } from './preview-permissions';

/**
 * Development only (routes.tsx selects it only when `import.meta.env.DEV`). The shell
 * with another permission set, chosen by `?permissions=`. The choice stays while the
 * shell stays open; reloading an address without the parameter restores the fixture.
 */
export function DevPreviewShell() {
  const [searchParams] = useSearchParams();
  const requested = searchParams.get(PREVIEW_PARAMETER);
  const [preview, setPreview] = useState(requested);
  if (requested !== null && requested !== preview) setPreview(requested);

  const permissions = useMemo(
    () => (preview === null ? PERMISSIONS_FIXTURE : parsePreviewPermissions(preview)),
    [preview],
  );
  const session =
    preview === null || preview === 'all'
      ? SESSION_FIXTURE
      : { ...SESSION_FIXTURE, roleName: 'Preview permission set' };

  return <ShellFrame session={session} permissions={permissions} />;
}
