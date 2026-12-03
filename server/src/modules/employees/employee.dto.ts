/**
 * The explicit Employee shape (10 §2). Nothing is copied that is not named: no password
 * hash, token, or version field can reach a response (T-SEC-27).
 */
import type { Types } from 'mongoose';
import { z } from 'zod';
import {
  type ActorAuthority,
  canAssignRole,
  canChangeEmployeeStatus,
  canEditEmployee,
  type TargetEmployee,
} from '../roles/authority.js';
import type { StoredRole } from '../roles/role.grants.js';
import { type Employee, EMPLOYEE_STATUSES } from './employee.model.js';

export const EMPLOYEE_ACTIONS = ['update', 'changeStatus', 'assignRole'] as const;
export type EmployeeAction = (typeof EMPLOYEE_ACTIONS)[number];

export const employeeSchema = z.strictObject({
  id: z.string(),
  employeeNumber: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  phone: z.string(),
  role: z.strictObject({ id: z.string(), name: z.string() }),
  status: z.enum(EMPLOYEE_STATUSES),
  activationPending: z.boolean(),
  lastLoginAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  allowedActions: z.array(z.enum(EMPLOYEE_ACTIONS)),
});

export type EmployeeDto = z.infer<typeof employeeSchema>;

export type StoredEmployee = Pick<
  Employee,
  | 'employeeNumber'
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'phone'
  | 'roleId'
  | 'status'
  | 'activatedAt'
  | 'lastLoginAt'
  | 'createdAt'
  | 'updatedAt'
> & { readonly _id: Types.ObjectId };

/** Display only: the server decides every operation again (owner decision 2026-12-03). */
export function employeeActionsFor(
  actor: ActorAuthority,
  target: TargetEmployee,
): EmployeeAction[] {
  const actions: EmployeeAction[] = [];
  const { permissions } = actor;
  if (permissions.has('employees.update') && canEditEmployee(actor, target).allowed) {
    actions.push('update');
  }
  if (permissions.has('employees.manageStatus') && canChangeEmployeeStatus(actor, target).allowed) {
    actions.push('changeStatus');
  }
  // Whether some role could be assigned: the current one must be within the actor's.
  if (
    permissions.has('employees.assignRole') &&
    canAssignRole(actor, target, target.role).allowed
  ) {
    actions.push('assignRole');
  }
  return actions;
}

export function toEmployeeDto(
  employee: StoredEmployee,
  role: StoredRole,
  actor: ActorAuthority,
): EmployeeDto {
  const target: TargetEmployee = { employeeId: employee._id.toString(), role };
  return {
    id: employee._id.toString(),
    employeeNumber: employee.employeeNumber,
    firstName: employee.firstName,
    lastName: employee.lastName,
    email: employee.email,
    phone: employee.phone,
    role: { id: role._id.toString(), name: role.name },
    status: employee.status,
    activationPending: employee.activatedAt === null,
    lastLoginAt: employee.lastLoginAt?.toISOString() ?? null,
    createdAt: employee.createdAt.toISOString(),
    updatedAt: employee.updatedAt.toISOString(),
    allowedActions: employeeActionsFor(actor, target),
  };
}
