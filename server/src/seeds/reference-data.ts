/**
 * Reference data (08 §8, OI-22), applied in one transaction:
 * - the permission catalog is application-owned and synchronized on every run;
 * - the five default roles are created only when no role exists, so edited or deleted
 *   ordinary roles are never overwritten or recreated;
 * - the protected role is kept present and complete;
 * - the settings record is created if missing and never reset.
 * It creates no employee, credential, customer, account, transaction, or audit entry.
 */
import type { ClientSession, Types } from 'mongoose';
import { EmployeeModel } from '../modules/employees/employee.model.js';
import {
  type DefaultRole,
  ORDINARY_DEFAULT_ROLES,
  SYSTEM_ADMINISTRATOR_KEY,
  SYSTEM_ADMINISTRATOR_ROLE,
} from '../modules/roles/default-roles.js';
import { PERMISSION_CATALOG, type PermissionKey } from '../modules/roles/permission-catalog.js';
import { PermissionModel } from '../modules/roles/permission.model.js';
import { isProtectedRole, ROLE_NAME_COLLATION, RoleModel } from '../modules/roles/role.model.js';
import {
  DEFAULT_BANK_NAME,
  SETTINGS_ID,
  SettingsModel,
} from '../modules/settings/settings.model.js';
import { duplicateKeyFields } from '../shared/database-errors.js';
import { odm } from '../shared/odm.js';
import { runInTransaction } from '../shared/transaction-runner.js';

export type SeedFailure = 'PROTECTED_ROLE_CONFLICT' | 'INCONSISTENT_REFERENCE_DATA';

export class SeedError extends Error {
  override readonly name = 'SeedError';

  constructor(
    readonly code: SeedFailure | 'CONCURRENT_SEED',
    message: string,
  ) {
    super(message);
  }
}

export interface SeedResult {
  readonly bootstrapped: boolean;
  readonly permissionsCreated: number;
  readonly permissionsUpdated: number;
  readonly rolesCreated: number;
  readonly protectedRoleRestored: boolean;
  readonly settingsCreated: boolean;
}

export interface SeedOptions {
  /** Test hook: runs inside the transaction after all writes, before the commit. */
  readonly beforeCommit?: () => Promise<void>;
}

async function syncPermissions(session: ClientSession) {
  let created = 0;
  let updated = 0;
  for (const { key, name, module, description } of PERMISSION_CATALOG) {
    const result = await PermissionModel.updateOne(
      { key },
      { $set: { name, module, description } },
      { upsert: true, session },
    );
    created += result.upsertedCount;
    updated += result.modifiedCount;
  }
  const stored = await PermissionModel.find().session(session).lean();
  const ids = new Map(stored.map((permission) => [permission.key, permission._id]));
  return { created, updated, ids };
}

function idsFor(role: DefaultRole, ids: ReadonlyMap<PermissionKey, Types.ObjectId>) {
  return role.permissionKeys.map((key) => {
    const id = ids.get(key);
    if (id === undefined) {
      throw new SeedError('INCONSISTENT_REFERENCE_DATA', `Permission ${key} is missing.`);
    }
    return id;
  });
}

/**
 * References must resolve; MongoDB does not enforce them. The protected role's
 * permissions are not checked here because the seed restores them.
 */
async function assertReferences(
  permissionIds: ReadonlySet<string>,
  session: ClientSession,
): Promise<void> {
  const roles = await RoleModel.find().session(session).lean();
  const roleIds = new Set(roles.map((role) => role._id.toString()));
  const dangling = roles.some(
    (role) =>
      !isProtectedRole(role) && role.permissionIds.some((id) => !permissionIds.has(id.toString())),
  );
  if (dangling) {
    throw new SeedError('INCONSISTENT_REFERENCE_DATA', 'A role references a missing permission.');
  }
  const assigned = await EmployeeModel.aggregate<{ _id: Types.ObjectId }>([
    { $group: { _id: '$roleId' } },
  ]).session(session);
  if (assigned.some((entry) => !roleIds.has(entry._id.toString()))) {
    throw new SeedError('INCONSISTENT_REFERENCE_DATA', 'An employee references a missing role.');
  }
}

async function ensureProtectedRole(
  permissionIds: Types.ObjectId[],
  session: ClientSession,
): Promise<'created' | 'restored' | 'unchanged'> {
  const { name, description } = SYSTEM_ADMINISTRATOR_ROLE;
  const sameName = await RoleModel.findOne({ name })
    .collation(ROLE_NAME_COLLATION)
    .session(session)
    .lean();
  if (sameName !== null && !isProtectedRole(sameName)) {
    throw new SeedError(
      'PROTECTED_ROLE_CONFLICT',
      'Another role already uses the protected role name. Rename it, then seed again.',
    );
  }

  const current = await RoleModel.findOne({ systemKey: SYSTEM_ADMINISTRATOR_KEY })
    .session(session)
    .lean();
  if (current === null) {
    await RoleModel.create(
      [
        {
          name,
          description,
          permissionIds,
          isSystemRole: true,
          systemKey: SYSTEM_ADMINISTRATOR_KEY,
          guardVersion: 0,
        },
      ],
      { session },
    );
    return 'created';
  }

  const held = new Set(current.permissionIds.map((id) => id.toString()));
  const complete =
    held.size === permissionIds.length && permissionIds.every((id) => held.has(id.toString()));
  const guarded = typeof current.guardVersion === 'number';
  if (
    complete &&
    guarded &&
    current.isSystemRole &&
    current.name === name &&
    current.description === description
  ) {
    return 'unchanged';
  }
  await RoleModel.updateOne(
    { _id: current._id },
    {
      $set: {
        name,
        description,
        permissionIds,
        isSystemRole: true,
        ...(guarded ? {} : { guardVersion: 0 }),
      },
      $inc: { version: 1 },
    },
    // Repairing the system mark is the one deliberate change of that immutable field.
    { session, overwriteImmutable: true },
  );
  return 'restored';
}

/**
 * Applies the reference data on the application's default connection. The caller must
 * have verified the target (see `assertSeedTarget`). Safe to repeat and to run
 * concurrently.
 */
export function seedReferenceData(options: SeedOptions = {}): Promise<SeedResult> {
  return runInTransaction(
    odm.connection,
    async (session) => {
      const bootstrapped = (await RoleModel.countDocuments().session(session)) === 0;
      if (bootstrapped && (await EmployeeModel.countDocuments().session(session)) > 0) {
        throw new SeedError(
          'INCONSISTENT_REFERENCE_DATA',
          'Employees exist but no role does. Restore the roles before seeding.',
        );
      }

      const permissions = await syncPermissions(session);
      await assertReferences(
        new Set([...permissions.ids.values()].map((id) => id.toString())),
        session,
      );

      const protectedRole = await ensureProtectedRole(
        idsFor(SYSTEM_ADMINISTRATOR_ROLE, permissions.ids),
        session,
      );

      let rolesCreated = protectedRole === 'created' ? 1 : 0;
      if (bootstrapped) {
        await RoleModel.create(
          ORDINARY_DEFAULT_ROLES.map((role) => ({
            name: role.name,
            description: role.description,
            permissionIds: idsFor(role, permissions.ids),
          })),
          { session, ordered: true },
        );
        rolesCreated += ORDINARY_DEFAULT_ROLES.length;
      }

      const settingsCreated =
        (await SettingsModel.findById(SETTINGS_ID).session(session).lean()) === null;
      if (settingsCreated) {
        await SettingsModel.create([{ _id: SETTINGS_ID, bankName: DEFAULT_BANK_NAME }], {
          session,
        });
      }

      await options.beforeCommit?.();
      return {
        bootstrapped,
        permissionsCreated: permissions.created,
        permissionsUpdated: permissions.updated,
        rolesCreated,
        // Creating the protected role in an existing database is a repair.
        protectedRoleRestored:
          protectedRole === 'restored' || (protectedRole === 'created' && !bootstrapped),
        settingsCreated,
      };
    },
    {
      // A concurrent seed that committed first surfaces as a duplicate key.
      retryOn: (error) =>
        duplicateKeyFields(error) === undefined
          ? undefined
          : new SeedError('CONCURRENT_SEED', 'Seeding conflicted with another run.'),
    },
  );
}
