/**
 * The lifecycle changes offered for an account: from the actor's permissions and the
 * account's status only. The customer's status is not consulted (BR-ACC-07, D7-01).
 * Presentation only; the server decides every request. Money actions (Stage 08, D7-10)
 * are on the balance card of the account page, not here.
 */
import { Ban, type LucideIcon, Snowflake, Sun } from 'lucide-react';
import type { PermissionKey } from '@/lib/permissions';
import { type Account, type LifecycleAction, lifecycleActionsFor } from './account-model';

export interface AccountAction {
  id: LifecycleAction;
  label: string;
  icon: LucideIcon;
  destructive: boolean;
  permissions: readonly PermissionKey[];
}

const ACTIONS: Readonly<Record<LifecycleAction, AccountAction>> = {
  freeze: {
    id: 'freeze',
    label: 'Freeze',
    icon: Snowflake,
    destructive: false,
    permissions: ['accounts.view', 'accounts.freeze'],
  },
  unfreeze: {
    id: 'unfreeze',
    label: 'Unfreeze',
    icon: Sun,
    destructive: false,
    permissions: ['accounts.view', 'accounts.unfreeze'],
  },
  close: {
    id: 'close',
    label: 'Close account',
    icon: Ban,
    destructive: true,
    permissions: ['accounts.view', 'accounts.close'],
  },
};

export function accountActions(account: Pick<Account, 'status'>): AccountAction[] {
  return lifecycleActionsFor(account.status).map((action) => ACTIONS[action]);
}

export const ACTION_PERMISSIONS: Readonly<Record<LifecycleAction, readonly PermissionKey[]>> = {
  freeze: ACTIONS.freeze.permissions,
  unfreeze: ACTIONS.unfreeze.permissions,
  close: ACTIONS.close.permissions,
};

/** Opening an account needs a customer search, so `customers.view` too (ACC-D1). */
export const OPEN_PERMISSIONS: readonly PermissionKey[] = ['accounts.create', 'customers.view'];

export interface AccountDialog {
  account: Account;
  action: LifecycleAction;
}
