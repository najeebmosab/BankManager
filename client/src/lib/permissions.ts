/**
 * Permission-aware presentation only. It hides what a person cannot use; it is never a
 * security control, which stays on the server. Keys mirror the server permission
 * catalog. Nothing here depends on role names.
 */
import { createContext, useCallback, useContext } from 'react';

export const PERMISSION_KEYS = [
  'customers.view',
  'customers.create',
  'customers.update',
  'customers.manageStatus',
  'accounts.view',
  'accounts.create',
  'accounts.freeze',
  'accounts.unfreeze',
  'accounts.close',
  'transactions.view',
  'transactions.deposit',
  'transactions.withdraw',
  'transactions.transfer',
  'employees.view',
  'employees.create',
  'employees.update',
  'employees.manageStatus',
  'employees.assignRole',
  'roles.view',
  'roles.create',
  'roles.update',
  'roles.delete',
  'dashboard.view',
  'reports.view',
  'auditLogs.view',
  'settings.manage',
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

/** Deny by default: with no provider, nothing is permitted. */
export const PermissionContext = createContext<ReadonlySet<PermissionKey>>(new Set());

/** Returns a check that is true only when every given key is granted. */
export function useCan(): (...keys: PermissionKey[]) => boolean {
  const granted = useContext(PermissionContext);
  return useCallback(
    (...keys: PermissionKey[]) => keys.every((key) => granted.has(key)),
    [granted],
  );
}
