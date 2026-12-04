/**
 * The common start of every administrative employee or role mutation (08 §7, 11 §8):
 * take the administration guard first, then re-read the actor inside the transaction,
 * so that authority is judged on committed state that no concurrent administrative
 * change can alter before this transaction ends.
 */
import type { ClientSession, Types } from 'mongoose';
import { AppError, forbidden, sessionRevoked } from '../../shared/errors.js';
import { odm } from '../../shared/odm.js';
import type { AuthenticatedActor } from '../auth/identity.js';
import { mayUseSessions } from '../auth/identity.js';
import { claimLiveSession } from '../auth/session.service.js';
import { EmployeeModel } from '../employees/employee.model.js';
import type { ActorAuthority, AuthorityDecision } from './authority.js';
import { SYSTEM_ADMINISTRATOR_KEY } from './default-roles.js';
import type { PermissionKey } from './permission-catalog.js';
import { takeAdministrationGuard } from './role.coordination.js';
import { readRole } from './role.grants.js';
import { RoleModel } from './role.model.js';

/**
 * Takes the guard, then confirms that the requesting session is live, the actor may
 * still use it, and the actor still holds every `required` key (checked by the route
 * before the transaction, and again here on current data).
 */
export async function beginAdministration(
  requester: AuthenticatedActor,
  required: readonly PermissionKey[],
  at: Date,
  session: ClientSession,
): Promise<ActorAuthority> {
  await takeAdministrationGuard(session);
  return confirmLiveActor(requester, required, at, session);
}

/**
 * Inside a mutation's transaction (I-03 of Stage 06): the requesting session is still live (it is
 * written, so a concurrent revocation conflicts), the actor may still use it, and the
 * actor's role, read on current data, still holds every `required` key. Customer
 * mutations (Stage 06) use this without the administration guard.
 */
export async function confirmLiveActor(
  requester: AuthenticatedActor,
  required: readonly PermissionKey[],
  at: Date,
  session: ClientSession,
): Promise<ActorAuthority> {
  const authority = await confirmLiveEmployee(requester, at, session);
  if (required.length === 0 || !required.every((key) => authority.permissions.has(key))) {
    throw forbidden();
  }
  return authority;
}

/**
 * The same confirmation for an operation that needs authentication only (Stage 08
 * cancellation of one's own financial operation, FD-03): the session is live and the
 * employee may use it. The current permissions are returned, never required.
 */
export async function confirmLiveEmployee(
  requester: AuthenticatedActor,
  at: Date,
  session: ClientSession,
): Promise<ActorAuthority> {
  const employee = await EmployeeModel.findById(requester.employee._id).session(session).lean();
  if (employee === null || !mayUseSessions(employee)) throw sessionRevoked();
  if (!(await claimLiveSession(requester.sessionId, at, session))) throw sessionRevoked();
  const role = await readRole(employee.roleId, session);
  return {
    employeeId: employee._id.toString(),
    permissions: new Set(role?.permissions ?? []),
    holdsProtectedRole: role?.isProtected === true,
  };
}

/** The actor's authority for display decisions (`allowedActions`), outside a mutation. */
export async function readActorAuthority(requester: AuthenticatedActor): Promise<ActorAuthority> {
  const holdsProtectedRole =
    (await RoleModel.exists({
      _id: requester.employee.roleId,
      systemKey: SYSTEM_ADMINISTRATOR_KEY,
    })) !== null;
  return {
    employeeId: requester.employee._id.toString(),
    permissions: requester.permissions,
    holdsProtectedRole,
  };
}

const DENIALS = {
  SELF_OPERATION_FORBIDDEN: () =>
    new AppError(403, 'SELF_OPERATION_FORBIDDEN', 'You cannot change your own role or status.'),
  PRIVILEGE_ESCALATION_DENIED: () =>
    new AppError(
      403,
      'PRIVILEGE_ESCALATION_DENIED',
      'This change goes beyond the permissions you hold.',
    ),
  PROTECTED_ROLE: () =>
    new AppError(409, 'PROTECTED_ROLE', 'The System Administrator role cannot be changed.'),
  ROLE_IN_USE: () =>
    new AppError(409, 'ROLE_IN_USE', 'The role is assigned to employees and cannot be deleted.'),
} as const;

/** Throws the documented error of a refused decision. */
export function enforce(decision: AuthorityDecision): void {
  if (!decision.allowed) throw DENIALS[decision.reason]();
}

export const roleNotFound = () => new AppError(404, 'ROLE_NOT_FOUND', 'The role does not exist.');

export const lastAdministrator = () =>
  new AppError(409, 'LAST_ADMINISTRATOR', 'At least one active System Administrator must remain.');

/**
 * BR-RBAC-06, under the guard: refuses when no active, activated holder of the
 * protected role other than `leaving` would remain.
 */
export async function assertAnotherAdministratorRemains(
  leaving: Types.ObjectId,
  protectedRoleId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  const others = await EmployeeModel.countDocuments({
    _id: odm.trusted({ $ne: leaving }),
    roleId: protectedRoleId,
    status: 'active',
    activatedAt: odm.trusted({ $ne: null }),
  }).session(session);
  if (others === 0) throw lastAdministrator();
}
