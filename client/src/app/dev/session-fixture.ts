/**
 * SYNTHETIC LOCAL FIXTURE for the development preview only (S4-8). It stands in for the
 * signed-in employee when `?permissions=` asks for a preview. It is not a security
 * control, describes no real person, and is never part of a production build.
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
