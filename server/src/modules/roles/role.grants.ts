/**
 * Roles with the permission keys they grant, read for each use (BR-RBAC-02). Stage 05
 * reads all roles at once where it needs several: the catalog is small (at most a few
 * dozen roles of at most 26 keys).
 */
import type { ClientSession, Types } from 'mongoose';
import { odm } from '../../shared/odm.js';
import type { RoleGrant } from './authority.js';
import { PERMISSION_KEYS, type PermissionKey } from './permission-catalog.js';
import { PermissionModel } from './permission.model.js';
import { isProtectedRole, type Role, RoleModel } from './role.model.js';

export interface StoredRole extends RoleGrant {
  readonly _id: Types.ObjectId;
  readonly name: string;
  readonly description: string;
  readonly isSystemRole: boolean;
  /** In catalog order. */
  readonly permissions: readonly PermissionKey[];
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

type RoleDocument = Role & { readonly _id: Types.ObjectId };

async function permissionKeysById(session: ClientSession | null) {
  const permissions = await PermissionModel.find({}, { key: 1 }).session(session).lean();
  return new Map(permissions.map(({ _id, key }) => [_id.toString(), key]));
}

function toStoredRole(role: RoleDocument, keysById: ReadonlyMap<string, PermissionKey>) {
  const granted = new Set(role.permissionIds.map((id) => keysById.get(id.toString())));
  return {
    _id: role._id,
    name: role.name,
    description: role.description,
    isSystemRole: role.isSystemRole,
    isProtected: isProtectedRole(role),
    // An identifier without a catalog entry grants nothing.
    permissions: PERMISSION_KEYS.filter((key) => granted.has(key)),
    version: role.version,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  } satisfies StoredRole;
}

/** `null` when the role does not exist. */
export async function readRole(
  roleId: Types.ObjectId,
  session: ClientSession | null = null,
): Promise<StoredRole | null> {
  const role = await RoleModel.findById(roleId).session(session).lean();
  if (role === null) return null;
  return toStoredRole(role, await permissionKeysById(session));
}

/** Every role, keyed by its identifier string. */
export async function readAllRoles(
  session: ClientSession | null = null,
): Promise<ReadonlyMap<string, StoredRole>> {
  // One after the other: operations of one session must not run in parallel.
  const roles = await RoleModel.find({}).session(session).lean();
  const keysById = await permissionKeysById(session);
  return new Map(roles.map((role) => [role._id.toString(), toStoredRole(role, keysById)]));
}

/** The stored identifiers of catalog keys. A missing catalog entry is an inconsistency. */
export async function permissionIdsFor(
  keys: readonly PermissionKey[],
  session: ClientSession,
): Promise<Types.ObjectId[]> {
  const found = await PermissionModel.find({ key: odm.trusted({ $in: [...keys] }) }, { key: 1 })
    .session(session)
    .lean();
  if (found.length !== new Set(keys).size) throw new Error('The permission catalog is incomplete.');
  const idByKey = new Map(found.map(({ _id, key }) => [key, _id]));
  return PERMISSION_KEYS.filter((key) => keys.includes(key)).map((key) => {
    const id = idByKey.get(key);
    if (id === undefined) throw new Error('The permission catalog is incomplete.');
    return id;
  });
}
