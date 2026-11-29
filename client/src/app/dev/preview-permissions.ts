/** Development only: parses `?permissions=` for previewing the shell. */
import { PERMISSION_KEYS, type PermissionKey } from '@/lib/permissions';

export const PREVIEW_PARAMETER = 'permissions';

/** `all`, or a comma-separated list of keys. Unknown keys grant nothing. */
export function parsePreviewPermissions(value: string): ReadonlySet<PermissionKey> {
  if (value === 'all') return new Set(PERMISSION_KEYS);
  const requested = new Set(value.split(','));
  return new Set(PERMISSION_KEYS.filter((key) => requested.has(key)));
}
