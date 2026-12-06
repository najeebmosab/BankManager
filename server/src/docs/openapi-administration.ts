/**
 * API-28 to 39 in the API document (Stage 05). Request bodies and query parameters come
 * from the validation schemas that the routes apply; responses from strict schemas.
 */
import { z } from 'zod';
import { employeeSchema } from '../modules/employees/employee.dto.js';
import {
  createEmployeeBodySchema,
  employeeListQuerySchema,
  employeeRoleBodySchema,
  employeeStatusBodySchema,
  updateEmployeeBodySchema,
} from '../modules/employees/employee.schemas.js';
import { assignableRoleSchema, permissionSchema, roleSchema } from '../modules/roles/role.dto.js';
import {
  createRoleBodySchema,
  roleListQuerySchema,
  updateRoleBodySchema,
} from '../modules/roles/role.schemas.js';

export type ErrorsByStatus = Readonly<Record<number, readonly string[]>>;

export interface AdministrationOperation {
  readonly operationId: string;
  readonly summary: string;
  readonly tag:
    | 'Customers'
    | 'Accounts'
    | 'Transactions'
    | 'Employees'
    | 'Roles'
    | 'Dashboard'
    | 'Reports'
    | 'Audit logs'
    | 'Settings';
  readonly permission: string;
  readonly path?: 'id';
  readonly query?: z.ZodObject;
  readonly body?: z.ZodType;
  readonly status?: 200 | 201;
  readonly data: z.ZodType;
  readonly paginated?: true;
  /** The request carries a required `Idempotency-Key` header (BR-IDM-01). */
  readonly idempotencyKey?: true;
  /** A replayed answer carries `Idempotent-Replayed: true` (10 §6). */
  readonly replayHeader?: true;
  readonly errors?: readonly ErrorsByStatus[];
}

export const paginationSchema = z.strictObject({
  page: z.int().positive(),
  pageSize: z.int().positive(),
  totalItems: z.int().nonnegative(),
  totalPages: z.int().nonnegative(),
});

const FORBIDDEN: ErrorsByStatus = { 403: ['FORBIDDEN'] };
const ESCALATION: ErrorsByStatus = { 403: ['PRIVILEGE_ESCALATION_DENIED'] };
const SELF: ErrorsByStatus = { 403: ['SELF_OPERATION_FORBIDDEN'] };
const EMPLOYEE_NOT_FOUND: ErrorsByStatus = { 404: ['EMPLOYEE_NOT_FOUND'] };
const ROLE_NOT_FOUND: ErrorsByStatus = { 404: ['ROLE_NOT_FOUND'] };

export const ADMINISTRATION_OPERATIONS: Readonly<
  Record<string, Readonly<Record<string, AdministrationOperation>>>
> = {
  '/api/v1/employees': {
    get: {
      operationId: 'listEmployees',
      summary: 'List and search employees',
      tag: 'Employees',
      permission: 'employees.view',
      query: employeeListQuerySchema,
      data: z.array(employeeSchema),
      paginated: true,
      errors: [FORBIDDEN],
    },
    post: {
      operationId: 'createEmployee',
      summary: 'Create an employee and mail the activation link to the new address',
      tag: 'Employees',
      permission: 'employees.create and employees.assignRole',
      body: createEmployeeBodySchema,
      status: 201,
      data: employeeSchema,
      errors: [
        FORBIDDEN,
        ESCALATION,
        ROLE_NOT_FOUND,
        { 409: ['DUPLICATE_EMAIL'] },
        { 500: ['IDENTIFIER_GENERATION_FAILED'] },
      ],
    },
  },
  '/api/v1/employees/{id}': {
    get: {
      operationId: 'getEmployee',
      summary: 'View one employee',
      tag: 'Employees',
      permission: 'employees.view',
      path: 'id',
      data: employeeSchema,
      errors: [FORBIDDEN, EMPLOYEE_NOT_FOUND],
    },
    patch: {
      operationId: 'updateEmployee',
      summary: 'Edit first name, last name, or phone. The email cannot be changed.',
      tag: 'Employees',
      permission: 'employees.update',
      path: 'id',
      body: updateEmployeeBodySchema,
      data: employeeSchema,
      errors: [FORBIDDEN, ESCALATION, EMPLOYEE_NOT_FOUND],
    },
  },
  '/api/v1/employees/{id}/status': {
    patch: {
      operationId: 'changeEmployeeStatus',
      summary: 'Activate or deactivate an employee; deactivation ends every session',
      tag: 'Employees',
      permission: 'employees.manageStatus',
      path: 'id',
      body: employeeStatusBodySchema,
      data: employeeSchema,
      errors: [
        FORBIDDEN,
        ESCALATION,
        SELF,
        EMPLOYEE_NOT_FOUND,
        { 409: ['LAST_ADMINISTRATOR', 'INVALID_STATUS_TRANSITION'] },
      ],
    },
  },
  '/api/v1/employees/{id}/role': {
    patch: {
      operationId: 'assignEmployeeRole',
      summary: "Assign an employee's role",
      tag: 'Employees',
      permission: 'employees.assignRole',
      path: 'id',
      body: employeeRoleBodySchema,
      data: employeeSchema,
      errors: [
        FORBIDDEN,
        ESCALATION,
        SELF,
        EMPLOYEE_NOT_FOUND,
        ROLE_NOT_FOUND,
        { 409: ['LAST_ADMINISTRATOR'] },
      ],
    },
  },
  '/api/v1/roles': {
    get: {
      operationId: 'listRoles',
      summary:
        'List roles (roles.view). With `assignable=true` and no other parameter: the ' +
        'roles the caller may assign, as an unpaginated `[{id, name, description}]` ' +
        '(employees.assignRole).',
      tag: 'Roles',
      permission: 'roles.view, or employees.assignRole in assignable mode',
      query: roleListQuerySchema.extend({ assignable: z.literal('true').optional() }),
      data: z.union([z.array(roleSchema), z.array(assignableRoleSchema)]),
      paginated: true,
      errors: [FORBIDDEN],
    },
    post: {
      operationId: 'createRole',
      summary: 'Create a custom role with at least one permission',
      tag: 'Roles',
      permission: 'roles.create',
      body: createRoleBodySchema,
      status: 201,
      data: roleSchema,
      errors: [FORBIDDEN, ESCALATION, { 409: ['DUPLICATE_ROLE_NAME'] }],
    },
  },
  '/api/v1/roles/permissions': {
    get: {
      operationId: 'listPermissions',
      summary: 'The permission catalog (all 26 keys)',
      tag: 'Roles',
      permission: 'roles.view',
      data: z.array(permissionSchema),
      errors: [FORBIDDEN],
    },
  },
  '/api/v1/roles/{id}': {
    get: {
      operationId: 'getRole',
      summary: 'View one role',
      tag: 'Roles',
      permission: 'roles.view',
      path: 'id',
      data: roleSchema,
      errors: [FORBIDDEN, ROLE_NOT_FOUND],
    },
    patch: {
      operationId: 'updateRole',
      summary: 'Edit a role; the System Administrator role cannot be edited',
      tag: 'Roles',
      permission: 'roles.update',
      path: 'id',
      body: updateRoleBodySchema,
      data: roleSchema,
      errors: [
        FORBIDDEN,
        ESCALATION,
        ROLE_NOT_FOUND,
        { 409: ['PROTECTED_ROLE', 'DUPLICATE_ROLE_NAME'] },
      ],
    },
    delete: {
      operationId: 'deleteRole',
      summary: 'Delete an unassigned custom role',
      tag: 'Roles',
      permission: 'roles.delete',
      path: 'id',
      data: z.strictObject({}),
      errors: [FORBIDDEN, ESCALATION, ROLE_NOT_FOUND, { 409: ['PROTECTED_ROLE', 'ROLE_IN_USE'] }],
    },
  },
};
