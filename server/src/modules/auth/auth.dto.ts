/** Explicit response shapes (10, section 2). Nothing is copied that is not named. */
import type { Types } from 'mongoose';
import { z } from 'zod';
import type { Employee } from '../employees/employee.model.js';
import { PERMISSION_KEYS, type PermissionKey } from '../roles/permission-catalog.js';
import type { RoleAuthority } from '../roles/role.authority-reader.js';

export type EmployeeForMe = Pick<
  Employee,
  'employeeNumber' | 'firstName' | 'lastName' | 'email' | 'phone' | 'lastLoginAt'
> & { readonly _id: Types.ObjectId };

export interface MeDto {
  readonly id: string;
  readonly employeeNumber: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly phone: string;
  readonly role: { readonly id: string; readonly name: string };
  readonly permissions: readonly PermissionKey[];
  readonly lastLoginAt: string | null;
}

export function toMeDto(employee: EmployeeForMe, authority: RoleAuthority): MeDto {
  // An employee always has a role (BR-EMP-01); without one the data is inconsistent.
  if (authority.role === null) throw new Error('The employee role is missing.');
  return {
    id: employee._id.toString(),
    employeeNumber: employee.employeeNumber,
    firstName: employee.firstName,
    lastName: employee.lastName,
    email: employee.email,
    phone: employee.phone,
    role: { id: authority.role.id, name: authority.role.name },
    permissions: authority.permissions,
    lastLoginAt: employee.lastLoginAt?.toISOString() ?? null,
  };
}

// ---- Response schemas, for the API document and the contract tests ----------

export const meSchema = z.strictObject({
  id: z.string(),
  employeeNumber: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  phone: z.string(),
  role: z.strictObject({ id: z.string(), name: z.string() }),
  permissions: z.array(z.enum(PERMISSION_KEYS)),
  lastLoginAt: z.iso.datetime().nullable(),
}) satisfies z.ZodType<MeDto>;

export const credentialsSchema = z.strictObject({
  accessToken: z.string(),
  expiresInSeconds: z.int().positive(),
  user: meSchema,
});

export const emptyDataSchema = z.strictObject({});

export const recoveryAcceptedSchema = z.strictObject({ message: z.string() });
