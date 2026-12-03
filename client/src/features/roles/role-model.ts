/** The Role and Permission shapes of API-34 to API-39 (10, sections 2 and 8). */
import { z } from 'zod';
import { PERMISSION_KEYS, type PermissionKey } from '@/lib/permissions';

export const ROLE_ACTIONS = ['update', 'delete'] as const;
export type RoleAction = (typeof ROLE_ACTIONS)[number];

export const ROLE_SORT_FIELDS = ['name', 'createdAt'] as const;
export type RoleSortField = (typeof ROLE_SORT_FIELDS)[number];

export const ROLE_NAME_MIN_LENGTH = 2;
export const ROLE_NAME_MAX_LENGTH = 60;
export const ROLE_DESCRIPTION_MAX_LENGTH = 250;

const isPermissionKey = (key: string): key is PermissionKey =>
  PERMISSION_KEYS.some((known) => known === key);

export const roleSchema = z
  .object({
    id: z.string().min(1),
    name: z.string(),
    description: z.string(),
    permissionKeys: z.array(z.string()),
    isSystemRole: z.boolean(),
    assignedEmployeeCount: z.number().int().nonnegative(),
    createdAt: z.string(),
    updatedAt: z.string(),
    // Presentation only; the server decides every operation.
    allowedActions: z
      .array(z.string())
      .transform((given) => ROLE_ACTIONS.filter((action) => given.includes(action))),
  })
  .transform(({ permissionKeys, ...role }) => ({
    ...role,
    // A key this client does not know is not shown; the server decides anyway.
    permissionKeys: permissionKeys.filter(isPermissionKey),
    // Kept so that an edit can never drop them silently (see RoleFormDialog).
    unknownPermissionKeys: permissionKeys.filter((key) => !isPermissionKey(key)),
  }));

export type Role = z.output<typeof roleSchema>;

export const permissionSchema = z.object({
  key: z.string(),
  name: z.string(),
  module: z.string(),
  description: z.string(),
});

export type Permission = z.output<typeof permissionSchema>;

export interface PermissionModule {
  module: string;
  permissions: readonly Permission[];
}

/** Modules in catalogue order (API-35 returns the fixed order). */
export function groupByModule(catalog: readonly Permission[]): PermissionModule[] {
  const groups = new Map<string, Permission[]>();
  for (const permission of catalog) {
    const group = groups.get(permission.module);
    if (group) group.push(permission);
    else groups.set(permission.module, [permission]);
  }
  return Array.from(groups, ([module, permissions]) => ({ module, permissions }));
}

export const employeesText = (count: number) =>
  `${String(count)} ${count === 1 ? 'employee' : 'employees'}`;

export const allowsRole = (role: Role, action: RoleAction) => role.allowedActions.includes(action);
