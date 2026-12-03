/**
 * Roles and permissions (API-34 to 39; BR-RBAC-02 to 10). Every mutation runs in one
 * transaction: the administration guard first, then the actor and the role read again,
 * the authority policy, conditional writes, and the audit entry (08 §7, 11 §8).
 */
import type { ClientSession, Types } from 'mongoose';
import { duplicateKeyFields } from '../../shared/database-errors.js';
import { AppError } from '../../shared/errors.js';
import { escapeRegExp, type Page, type Pagination, paginationOf } from '../../shared/list-query.js';
import { odm } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { type AuditFieldChange, writeAudit } from '../audit-logs/audit-writer.js';
import type { AuthenticatedActor } from '../auth/identity.js';
import { EmployeeModel } from '../employees/employee.model.js';
import {
  beginAdministration,
  enforce,
  readActorAuthority,
  roleNotFound,
} from './administration.js';
import {
  type ActorAuthority,
  canCreateRole,
  canDeleteRole,
  canEditRole,
  isRoleWithin,
} from './authority.js';
import { PERMISSION_KEYS, type PermissionKey } from './permission-catalog.js';
import { type RoleDto, toAssignableRoleDto, toRoleDto } from './role.dto.js';
import { permissionIdsFor, readAllRoles, readRole } from './role.grants.js';
import { ROLE_NAME_COLLATION, RoleModel } from './role.model.js';
import type { CreateRoleInput, RoleListQuery, UpdateRoleInput } from './role.schemas.js';

const duplicateRoleName = () =>
  new AppError(409, 'DUPLICATE_ROLE_NAME', 'A role with this name already exists.');

/** A unique-index refusal on the role name becomes `DUPLICATE_ROLE_NAME`. */
function mapDuplicateName(error: unknown): never {
  const fields = duplicateKeyFields(error);
  if (fields?.length === 1 && fields[0] === 'name') throw duplicateRoleName();
  throw error;
}

/** Employees per role, for the roles named, in one read. */
async function assignedCounts(
  roleIds: readonly Types.ObjectId[],
  session: ClientSession | null = null,
): Promise<ReadonlyMap<string, number>> {
  const rows = await EmployeeModel.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { roleId: odm.trusted({ $in: [...roleIds] }) } },
    { $group: { _id: '$roleId', count: { $sum: 1 } } },
  ]).session(session);
  return new Map(rows.map(({ _id, count }) => [_id.toString(), count]));
}

async function assignedCount(roleId: Types.ObjectId, session: ClientSession | null = null) {
  return EmployeeModel.countDocuments({ roleId }).session(session);
}

const joinKeys = (keys: readonly PermissionKey[]) => keys.join(',');

export interface RolePage {
  readonly data: RoleDto[];
  readonly pagination: Pagination;
}

export function createRoleService({ now }: { readonly now: () => Date }) {
  /** Reads the role and its count for the actor. */
  async function present(roleId: Types.ObjectId, requester: AuthenticatedActor) {
    const role = await readRole(roleId);
    if (role === null) throw roleNotFound();
    return toRoleDto(role, await assignedCount(roleId), await readActorAuthority(requester));
  }

  /**
   * The changed role as this transaction leaves it, so that a deletion committed after it
   * cannot turn a saved change into ROLE_NOT_FOUND (G3-2).
   */
  async function presentIn(roleId: Types.ObjectId, actor: ActorAuthority, session: ClientSession) {
    const role = await readRole(roleId, session);
    if (role === null) throw new Error('The changed role is missing.');
    return toRoleDto(role, await assignedCount(roleId, session), actor);
  }

  return {
    /** API-34 default mode. */
    async list(requester: AuthenticatedActor, query: RoleListQuery): Promise<RolePage> {
      const filter =
        query.search === undefined
          ? {}
          : { name: odm.trusted({ $regex: escapeRegExp(query.search), $options: 'i' }) };
      const sort = query.sort ?? 'name';
      const direction = (query.order ?? (sort === 'createdAt' ? 'desc' : 'asc')) === 'asc' ? 1 : -1;
      const page: Page = { page: query.page, pageSize: query.pageSize };

      const totalItems = await RoleModel.countDocuments(filter);
      const ids = await RoleModel.find(filter, { _id: 1 })
        .collation(ROLE_NAME_COLLATION)
        .sort({ [sort]: direction, _id: direction })
        .skip((page.page - 1) * page.pageSize)
        .limit(page.pageSize)
        .lean();
      const roles = await readAllRoles();
      const counts = await assignedCounts(ids.map(({ _id }) => _id));
      const actor = await readActorAuthority(requester);
      const data = ids.flatMap(({ _id }) => {
        const role = roles.get(_id.toString());
        // Deleted between the two reads: left out.
        return role === undefined ? [] : [toRoleDto(role, counts.get(_id.toString()) ?? 0, actor)];
      });
      return { data, pagination: paginationOf(page, totalItems) };
    },

    /**
     * API-34 assignable mode (BR-RBAC-07): only roles the actor may assign, with only
     * `id`, `name`, and `description`.
     */
    async assignable(requester: AuthenticatedActor) {
      const actor = await readActorAuthority(requester);
      const roles = [...(await readAllRoles()).values()]
        .filter((role) => isRoleWithin(actor, role))
        .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
      return roles.map(toAssignableRoleDto);
    },

    /** API-36. */
    async get(requester: AuthenticatedActor, roleId: Types.ObjectId): Promise<RoleDto> {
      return present(roleId, requester);
    },

    /** API-37. */
    async create(
      requester: AuthenticatedActor,
      input: CreateRoleInput,
      requestId: string,
    ): Promise<RoleDto> {
      return runInTransaction(odm.connection, async (session) => {
        const actor = await beginAdministration(requester, ['roles.create'], now(), session);
        enforce(canCreateRole(actor, input.permissionKeys));
        const permissionIds = await permissionIdsFor(input.permissionKeys, session);
        const [role] = await RoleModel.create(
          [{ name: input.name, description: input.description, permissionIds }],
          { session },
        );
        if (role === undefined) throw new Error('The role was not created.');
        await writeAudit(
          {
            action: 'role.created',
            actorId: actor.employeeId,
            entityId: role._id,
            changes: {
              name: { to: input.name },
              description: { to: input.description },
              permissionKeys: { to: joinKeys(orderedKeys(input.permissionKeys)) },
            },
            requestId,
          },
          session,
        );
        return presentIn(role._id, actor, session);
      }).catch(mapDuplicateName);
    },

    /** API-38. The protected role cannot be edited (BR-RBAC-05). */
    async update(
      requester: AuthenticatedActor,
      roleId: Types.ObjectId,
      input: UpdateRoleInput,
      requestId: string,
    ): Promise<RoleDto> {
      return runInTransaction(odm.connection, async (session) => {
        const actor = await beginAdministration(requester, ['roles.update'], now(), session);
        const current = await readRole(roleId, session);
        if (current === null) throw roleNotFound();
        const nextKeys = input.permissionKeys ?? current.permissions;
        enforce(canEditRole(actor, current, nextKeys));

        const changes: Record<string, AuditFieldChange> = {};
        const update: Record<string, unknown> = {};
        if (input.name !== undefined && input.name !== current.name) {
          changes['name'] = { from: current.name, to: input.name };
          update['name'] = input.name;
        }
        if (input.description !== undefined && input.description !== current.description) {
          changes['description'] = { from: current.description, to: input.description };
          update['description'] = input.description;
        }
        const ordered = orderedKeys(nextKeys);
        if (joinKeys(ordered) !== joinKeys(current.permissions)) {
          changes['permissionKeys'] = {
            from: joinKeys(current.permissions),
            to: joinKeys(ordered),
          };
          update['permissionIds'] = await permissionIdsFor(ordered, session);
        }
        // An unchanged request writes nothing and audits nothing.
        if (Object.keys(update).length === 0) return presentIn(roleId, actor, session);

        const result = await RoleModel.updateOne(
          {
            _id: roleId,
            version: current.version,
            systemKey: odm.trusted({ $exists: false }),
          },
          { $set: update, $inc: { version: 1 } },
          { session },
        );
        // The guard serializes administrative changes, so this is only a safety net.
        if (result.matchedCount !== 1) throw new Error('The role changed unexpectedly.');
        await writeAudit(
          {
            action: 'role.updated',
            actorId: actor.employeeId,
            entityId: roleId,
            changes,
            requestId,
          },
          session,
        );
        return presentIn(roleId, actor, session);
      }).catch(mapDuplicateName);
    },

    /** API-39. Only an unassigned, unprotected role within the actor's authority. */
    async remove(
      requester: AuthenticatedActor,
      roleId: Types.ObjectId,
      requestId: string,
    ): Promise<void> {
      await runInTransaction(odm.connection, async (session) => {
        const actor = await beginAdministration(requester, ['roles.delete'], now(), session);
        const role = await readRole(roleId, session);
        if (role === null) throw roleNotFound();
        // Counted under the guard: every assignment also takes it (BR-CON-05).
        enforce(canDeleteRole(actor, role, await assignedCount(roleId, session)));
        const result = await RoleModel.deleteOne(
          { _id: roleId, version: role.version, systemKey: odm.trusted({ $exists: false }) },
          { session },
        );
        if (result.deletedCount !== 1) throw new Error('The role changed unexpectedly.');
        await writeAudit(
          {
            action: 'role.deleted',
            actorId: actor.employeeId,
            entityId: roleId,
            changes: { name: { to: role.name } },
            requestId,
          },
          session,
        );
      });
    },
  };
}

function orderedKeys(keys: readonly PermissionKey[]): PermissionKey[] {
  const wanted = new Set(keys);
  return PERMISSION_KEYS.filter((key) => wanted.has(key));
}

export type RoleService = ReturnType<typeof createRoleService>;
