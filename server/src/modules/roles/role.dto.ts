/** Explicit Role and Permission shapes (10 §2). Nothing is copied that is not named. */
import { z } from 'zod';
import { type ActorAuthority, canDeleteRole, canEditRole } from './authority.js';
import { PERMISSION_CATALOG, PERMISSION_KEYS, PERMISSION_MODULES } from './permission-catalog.js';
import type { StoredRole } from './role.grants.js';

export const ROLE_ACTIONS = ['update', 'delete'] as const;
export type RoleAction = (typeof ROLE_ACTIONS)[number];

export const roleSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  permissionKeys: z.array(z.enum(PERMISSION_KEYS)),
  isSystemRole: z.boolean(),
  assignedEmployeeCount: z.int().nonnegative(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  allowedActions: z.array(z.enum(ROLE_ACTIONS)),
});

export type RoleDto = z.infer<typeof roleSchema>;

export const assignableRoleSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  description: z.string(),
});

export const permissionSchema = z.strictObject({
  key: z.enum(PERMISSION_KEYS),
  name: z.string(),
  module: z.enum(PERMISSION_MODULES),
  description: z.string(),
});

/** Display only: the server decides every operation again (owner decision 2026-12-03). */
export function roleActionsFor(
  actor: ActorAuthority,
  role: StoredRole,
  assignedEmployeeCount: number,
): RoleAction[] {
  const actions: RoleAction[] = [];
  if (actor.permissions.has('roles.update') && canEditRole(actor, role, role.permissions).allowed) {
    actions.push('update');
  }
  if (
    actor.permissions.has('roles.delete') &&
    canDeleteRole(actor, role, assignedEmployeeCount).allowed
  ) {
    actions.push('delete');
  }
  return actions;
}

export function toRoleDto(
  role: StoredRole,
  assignedEmployeeCount: number,
  actor: ActorAuthority,
): RoleDto {
  return {
    id: role._id.toString(),
    name: role.name,
    description: role.description,
    permissionKeys: [...role.permissions],
    isSystemRole: role.isSystemRole,
    assignedEmployeeCount,
    createdAt: role.createdAt.toISOString(),
    updatedAt: role.updatedAt.toISOString(),
    allowedActions: roleActionsFor(actor, role, assignedEmployeeCount),
  };
}

export function toAssignableRoleDto(role: StoredRole): z.infer<typeof assignableRoleSchema> {
  return { id: role._id.toString(), name: role.name, description: role.description };
}

/** API-35: the catalog in its fixed order, from the application-owned definition. */
export function permissionCatalogDto(): z.infer<typeof permissionSchema>[] {
  return PERMISSION_CATALOG.map(({ key, name, module, description }) => ({
    key,
    name,
    module,
    description,
  }));
}
