/** What a role grants, read for each use so that changes apply at once (BR-RBAC-02). */
import type { ClientSession, Types } from 'mongoose';
import { odm } from '../../shared/odm.js';
import { PERMISSION_KEYS, type PermissionKey } from './permission-catalog.js';
import { PermissionModel } from './permission.model.js';
import { RoleModel } from './role.model.js';

export interface RoleAuthority {
  /** `null` when the role no longer exists: it then grants nothing. */
  readonly role: { readonly id: string; readonly name: string } | null;
  /** In catalog order. */
  readonly permissions: readonly PermissionKey[];
}

export async function readRoleAuthority(
  roleId: Types.ObjectId,
  session: ClientSession | null = null,
): Promise<RoleAuthority> {
  const role = await RoleModel.findById(roleId).session(session).lean();
  if (role === null) return { role: null, permissions: [] };
  const granted = await PermissionModel.find(
    { _id: odm.trusted({ $in: role.permissionIds }) },
    { key: 1 },
  )
    .session(session)
    .lean();
  const keys = new Set(granted.map((permission) => permission.key));
  return {
    role: { id: role._id.toString(), name: role.name },
    permissions: PERMISSION_KEYS.filter((key) => keys.has(key)),
  };
}
