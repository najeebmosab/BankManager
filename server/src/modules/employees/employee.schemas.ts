/** Strict request schemas of API-28 to 33 (10 §7). Unknown fields and operators fail. */
import { z } from 'zod';
import { listQueryShape, objectIdString } from '../../shared/list-query.js';
import { emailInput, employeeNameInput, phoneInput } from '../auth/auth.schemas.js';
import { EMPLOYEE_STATUSES } from './employee.model.js';

export const EMPLOYEE_SORT_FIELDS = ['createdAt', 'lastName', 'employeeNumber'] as const;

/** API-28. */
export const employeeListQuerySchema = z.strictObject({
  ...listQueryShape(EMPLOYEE_SORT_FIELDS),
  status: z.enum(EMPLOYEE_STATUSES).optional(),
  roleId: objectIdString.optional(),
});

export const employeeIdParamsSchema = z.strictObject({ id: objectIdString });

/** API-30. No password or status: the employee activates through the mailed link. */
export const createEmployeeBodySchema = z.strictObject({
  firstName: employeeNameInput,
  lastName: employeeNameInput,
  email: emailInput,
  phone: phoneInput,
  roleId: objectIdString,
});

/**
 * API-31: name and phone only. `email` is refused like any other unknown field (OI-27),
 * and so are `roleId` and `status`, which have their own endpoints.
 */
export const updateEmployeeBodySchema = z
  .strictObject({
    firstName: employeeNameInput.optional(),
    lastName: employeeNameInput.optional(),
    phone: phoneInput.optional(),
  })
  .refine((body) => Object.keys(body).length > 0)
  .meta({ minProperties: 1 });

/** API-32. */
export const employeeStatusBodySchema = z.strictObject({ status: z.enum(EMPLOYEE_STATUSES) });

/** API-33. */
export const employeeRoleBodySchema = z.strictObject({ roleId: objectIdString });

export type EmployeeListQuery = z.output<typeof employeeListQuerySchema>;
export type CreateEmployeeInput = z.output<typeof createEmployeeBodySchema>;
export type UpdateEmployeeInput = z.output<typeof updateEmployeeBodySchema>;
