/**
 * The changes offered for a customer: from the actor's permissions and the customer's
 * status only (S6-07). Presentation only; the server decides every request.
 */
import { CircleMinus, CirclePause, CirclePlay, type LucideIcon, Pencil } from 'lucide-react';
import type { PermissionKey } from '@/lib/permissions';
import { type Customer, type StatusAction, statusActionsFor } from './customer-model';

/** The edit dialog reads the full record first (CUS-D2), so it needs `customers.view`. */
export const EDIT_PERMISSIONS: readonly PermissionKey[] = ['customers.view', 'customers.update'];
export const STATUS_PERMISSIONS: readonly PermissionKey[] = [
  'customers.view',
  'customers.manageStatus',
];

export interface CustomerAction {
  id: 'edit' | StatusAction;
  label: string;
  icon: LucideIcon;
  destructive: boolean;
  permissions: readonly PermissionKey[];
}

const STATUS_ACTIONS: Readonly<Record<StatusAction, Omit<CustomerAction, 'permissions'>>> = {
  suspend: { id: 'suspend', label: 'Suspend', icon: CirclePause, destructive: false },
  reactivate: { id: 'reactivate', label: 'Reactivate', icon: CirclePlay, destructive: false },
  deactivate: { id: 'deactivate', label: 'Deactivate', icon: CircleMinus, destructive: true },
};

/** Edit in every status (S6-06), then only the transitions allowed from the status. */
export function customerActions(customer: Customer): CustomerAction[] {
  return [
    {
      id: 'edit',
      label: 'Edit',
      icon: Pencil,
      destructive: false,
      permissions: EDIT_PERMISSIONS,
    },
    ...statusActionsFor(customer.status).map((action) => ({
      ...STATUS_ACTIONS[action],
      permissions: STATUS_PERMISSIONS,
    })),
  ];
}

export type CustomerDialog =
  | { kind: 'edit'; customer: Customer }
  | { kind: 'status'; customer: Customer; action: StatusAction };

export function dialogFor(customer: Customer, action: CustomerAction['id']): CustomerDialog {
  return action === 'edit' ? { kind: 'edit', customer } : { kind: 'status', customer, action };
}
