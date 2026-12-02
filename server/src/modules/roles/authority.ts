/**
 * The authority policy of 11, section 8, as pure functions: whether an actor may affect
 * an employee or a role. The operation's permission key is checked by the route, and
 * these are evaluated inside the transaction that holds the administration guard
 * (Stage 05). The last-administrator rule (BR-RBAC-06) needs counts and is Stage 05.
 *
 * "Within the actor's permissions" includes equal ones, so peers may administer each
 * other (OI-26, still PROPOSED: confirm before Stage 05 uses it).
 * No function takes an email: nobody can change it (OI-27).
 */
import type { PermissionKey } from './permission-catalog.js';

export interface ActorAuthority {
  readonly employeeId: string;
  readonly permissions: ReadonlySet<PermissionKey>;
  /** Holds the protected role itself; equal permissions do not count (OI-04). */
  readonly holdsProtectedRole: boolean;
}

export interface RoleGrant {
  readonly permissions: readonly PermissionKey[];
  readonly isProtected: boolean;
}

export interface TargetEmployee {
  readonly employeeId: string;
  readonly role: RoleGrant;
}

export type AuthorityDenial =
  'SELF_OPERATION_FORBIDDEN' | 'PRIVILEGE_ESCALATION_DENIED' | 'PROTECTED_ROLE' | 'ROLE_IN_USE';

export type AuthorityDecision =
  { readonly allowed: true } | { readonly allowed: false; readonly reason: AuthorityDenial };

const ALLOWED: AuthorityDecision = { allowed: true };
const deny = (reason: AuthorityDenial): AuthorityDecision => ({ allowed: false, reason });

function holdsAll(actor: ActorAuthority, permissions: readonly PermissionKey[]): boolean {
  return permissions.every((key) => actor.permissions.has(key));
}

/** The role is within the actor's authority; the protected role needs a holder. */
function isWithin(actor: ActorAuthority, role: RoleGrant): boolean {
  return (!role.isProtected || actor.holdsProtectedRole) && holdsAll(actor, role.permissions);
}

const escalationUnless = (condition: boolean) =>
  condition ? ALLOWED : deny('PRIVILEGE_ESCALATION_DENIED');

export function canCreateEmployee(actor: ActorAuthority, role: RoleGrant): AuthorityDecision {
  return escalationUnless(isWithin(actor, role));
}

/** Editing the actor's own record is not restricted here (Q-03, Stage 05). */
export function canEditEmployee(actor: ActorAuthority, target: TargetEmployee): AuthorityDecision {
  return escalationUnless(isWithin(actor, target.role));
}

/** Activation and deactivation. */
export function canChangeEmployeeStatus(
  actor: ActorAuthority,
  target: TargetEmployee,
): AuthorityDecision {
  if (actor.employeeId === target.employeeId) return deny('SELF_OPERATION_FORBIDDEN');
  return escalationUnless(isWithin(actor, target.role));
}

export function canAssignRole(
  actor: ActorAuthority,
  target: TargetEmployee,
  next: RoleGrant,
): AuthorityDecision {
  if (actor.employeeId === target.employeeId) return deny('SELF_OPERATION_FORBIDDEN');
  return escalationUnless(isWithin(actor, target.role) && isWithin(actor, next));
}

export function canCreateRole(
  actor: ActorAuthority,
  permissions: readonly PermissionKey[],
): AuthorityDecision {
  return escalationUnless(holdsAll(actor, permissions));
}

export function canEditRole(
  actor: ActorAuthority,
  current: RoleGrant,
  next: readonly PermissionKey[],
): AuthorityDecision {
  if (current.isProtected) return deny('PROTECTED_ROLE');
  return escalationUnless(holdsAll(actor, current.permissions) && holdsAll(actor, next));
}

export function canDeleteRole(
  actor: ActorAuthority,
  role: RoleGrant,
  assignedEmployeeCount: number,
): AuthorityDecision {
  if (role.isProtected) return deny('PROTECTED_ROLE');
  if (!holdsAll(actor, role.permissions)) return deny('PRIVILEGE_ESCALATION_DENIED');
  return assignedEmployeeCount === 0 ? ALLOWED : deny('ROLE_IN_USE');
}
