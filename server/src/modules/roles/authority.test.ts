/** The pure rules of 11, section 8 (T-SEC-24 share; endpoints are Stage 05). */
import { describe, expect, it } from 'vitest';
import {
  type ActorAuthority,
  canAssignRole,
  canChangeEmployeeStatus,
  canCreateEmployee,
  canCreateRole,
  canDeleteRole,
  canEditEmployee,
  canEditRole,
  type RoleGrant,
} from './authority.js';
import { PERMISSION_KEYS, type PermissionKey } from './permission-catalog.js';

const role = (permissions: readonly PermissionKey[], isProtected = false): RoleGrant => ({
  permissions,
  isProtected,
});

const manager: ActorAuthority = {
  employeeId: 'actor',
  permissions: new Set(['customers.view', 'accounts.view', 'employees.update']),
  holdsProtectedRole: false,
};
/** Every permission, but through a custom role. */
const almighty: ActorAuthority = {
  employeeId: 'actor',
  permissions: new Set(PERMISSION_KEYS),
  holdsProtectedRole: false,
};
const administrator: ActorAuthority = { ...almighty, holdsProtectedRole: true };

const within = role(['customers.view']);
const equal = role(['customers.view', 'accounts.view', 'employees.update']);
const beyond = role(['customers.view', 'roles.create']);
const protectedRole = role(PERMISSION_KEYS, true);
const other = (grant: RoleGrant) => ({ employeeId: 'other', role: grant });
const self = (grant: RoleGrant) => ({ employeeId: 'actor', role: grant });

const allowed = { allowed: true };
const escalation = { allowed: false, reason: 'PRIVILEGE_ESCALATION_DENIED' };
const selfDenied = { allowed: false, reason: 'SELF_OPERATION_FORBIDDEN' };
const protectedDenied = { allowed: false, reason: 'PROTECTED_ROLE' };

describe('authority over employees', () => {
  it.each([
    ['a role within', within, allowed],
    ['an equal role', equal, allowed],
    ['no permissions', role([]), allowed],
    ['a role beyond', beyond, escalation],
    ['the protected role', protectedRole, escalation],
  ])('creating and editing with %s', (_label, grant, expected) => {
    expect(canCreateEmployee(manager, grant)).toStrictEqual(expected);
    expect(canEditEmployee(manager, other(grant))).toStrictEqual(expected);
    expect(canChangeEmployeeStatus(manager, other(grant))).toStrictEqual(expected);
  });

  it('lets only a holder act on the protected role, whatever the permissions', () => {
    for (const [actor, expected] of [
      [almighty, escalation],
      [administrator, allowed],
    ] as const) {
      expect(canCreateEmployee(actor, protectedRole)).toStrictEqual(expected);
      expect(canEditEmployee(actor, other(protectedRole))).toStrictEqual(expected);
      expect(canChangeEmployeeStatus(actor, other(protectedRole))).toStrictEqual(expected);
      expect(canAssignRole(actor, other(protectedRole), within)).toStrictEqual(expected);
      expect(canAssignRole(actor, other(within), protectedRole)).toStrictEqual(expected);
    }
  });

  it('denies a self-targeted status or role change, also to an administrator', () => {
    for (const actor of [manager, administrator]) {
      expect(canChangeEmployeeStatus(actor, self(within))).toStrictEqual(selfDenied);
      expect(canAssignRole(actor, self(within), within)).toStrictEqual(selfDenied);
    }
  });

  it.each([
    ['both within', within, equal, allowed],
    ['the current role beyond', beyond, within, escalation],
    ['the new role beyond', within, beyond, escalation],
  ])('assigning a role with %s', (_label, current, next, expected) => {
    expect(canAssignRole(manager, other(current), next)).toStrictEqual(expected);
  });
});

describe('authority over roles', () => {
  it('creates only within the actor permissions', () => {
    expect(canCreateRole(manager, within.permissions)).toStrictEqual(allowed);
    expect(canCreateRole(manager, beyond.permissions)).toStrictEqual(escalation);
  });

  it.each([
    ['both within', within, equal, allowed],
    ['the current set beyond', beyond, within, escalation],
    ['the new set beyond', within, beyond, escalation],
  ])('edits with %s', (_label, current, next, expected) => {
    expect(canEditRole(manager, current, next.permissions)).toStrictEqual(expected);
  });

  it('never edits or deletes the protected role', () => {
    expect(canEditRole(administrator, protectedRole, [])).toStrictEqual(protectedDenied);
    expect(canDeleteRole(administrator, protectedRole, 0)).toStrictEqual(protectedDenied);
  });

  it('deletes only an unassigned role within the actor permissions', () => {
    expect(canDeleteRole(manager, within, 0)).toStrictEqual(allowed);
    expect(canDeleteRole(manager, within, 1)).toStrictEqual({
      allowed: false,
      reason: 'ROLE_IN_USE',
    });
    expect(canDeleteRole(manager, beyond, 0)).toStrictEqual(escalation);
  });
});
