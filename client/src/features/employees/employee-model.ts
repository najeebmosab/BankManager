/** The Employee shapes of API-28 to API-34 (10, sections 2 and 7). */
import { z } from 'zod';

export const EMPLOYEE_STATUSES = ['active', 'inactive'] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export const EMPLOYEE_ACTIONS = ['update', 'changeStatus', 'assignRole'] as const;
export type EmployeeAction = (typeof EMPLOYEE_ACTIONS)[number];

export const EMPLOYEE_SORT_FIELDS = ['createdAt', 'lastName', 'employeeNumber'] as const;
export type EmployeeSortField = (typeof EMPLOYEE_SORT_FIELDS)[number];

/** A record identifier: 24 hexadecimal characters (10, section 1). */
export const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/;

export const employeeSchema = z.object({
  id: z.string().min(1),
  employeeNumber: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  phone: z.string(),
  role: z.object({ id: z.string(), name: z.string() }),
  status: z.enum(EMPLOYEE_STATUSES),
  activationPending: z.boolean(),
  lastLoginAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  // Presentation only; the server decides every operation. An unknown action is ignored.
  allowedActions: z
    .array(z.string())
    .transform((given) => EMPLOYEE_ACTIONS.filter((action) => given.includes(action))),
});

export type Employee = z.output<typeof employeeSchema>;

export const assignableRoleSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  description: z.string(),
});

export type AssignableRole = z.output<typeof assignableRoleSchema>;

export function fullName(person: { firstName: string; lastName: string }): string {
  return `${person.firstName} ${person.lastName}`;
}

export function allows(employee: Employee, action: EmployeeAction): boolean {
  return employee.allowedActions.includes(action);
}
