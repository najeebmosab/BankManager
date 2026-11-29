import type { LucideIcon } from 'lucide-react';
import { type PermissionKey, useCan } from '@/lib/permissions';

interface MenuItemBase {
  id: string;
  label: string;
  icon?: LucideIcon;
  destructive?: boolean;
  disabled?: boolean;
  /** Every key must be granted. Omit for an item everyone may use. */
  permissions?: readonly PermissionKey[];
}

/** Navigation (`to`) or an action (`onSelect`). */
export type MenuItem = MenuItemBase &
  ({ to: string; onSelect?: never } | { onSelect: () => void; to?: never });

export function usePermittedItems<T extends { permissions?: readonly PermissionKey[] }>(
  items: readonly T[],
): T[] {
  const can = useCan();
  return items.filter((item) => can(...(item.permissions ?? [])));
}
