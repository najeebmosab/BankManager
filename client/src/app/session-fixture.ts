/**
 * SYNTHETIC LOCAL FIXTURE. There is no authentication in this stage: this stands in for
 * the signed-in employee so that the shell can be shown. It is not a security control,
 * describes no real person, and is replaced when sign-in is built.
 */
import type { ShellSession } from '@/layouts/shell-session';
import { PERMISSION_KEYS, type PermissionKey } from '@/lib/permissions';

export const SESSION_FIXTURE: ShellSession = {
  firstName: 'Rami',
  lastName: 'Khoury',
  email: 'rami.khoury@bank.example',
  roleName: 'System Administrator',
  bankName: 'BankManager Demo',
};

export const PERMISSIONS_FIXTURE: ReadonlySet<PermissionKey> = new Set(PERMISSION_KEYS);
