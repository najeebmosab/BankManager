/**
 * Role coordination writes (08 §7). Building blocks for Stage 05; they apply no
 * authority policy. Neither changes `updatedAt`.
 */
import type { ClientSession, Types } from 'mongoose';
import { SYSTEM_ADMINISTRATOR_KEY } from './default-roles.js';
import { RoleModel } from './role.model.js';

/**
 * The administration guard: the first write of every administrative employee or role
 * mutation, so that such mutations conflict with one another.
 */
export async function takeAdministrationGuard(session: ClientSession): Promise<void> {
  const result = await RoleModel.updateOne(
    { systemKey: SYSTEM_ADMINISTRATOR_KEY },
    { $inc: { guardVersion: 1 } },
    { session, timestamps: false },
  );
  if (result.matchedCount !== 1) throw new Error('The protected role is missing.');
}

/** Writes the target role of an assignment. `false` means the role no longer exists. */
export async function touchRole(roleId: Types.ObjectId, session: ClientSession): Promise<boolean> {
  const result = await RoleModel.updateOne(
    { _id: roleId },
    { $inc: { version: 1 } },
    { session, timestamps: false },
  );
  return result.matchedCount === 1;
}
