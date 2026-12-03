/** Strict request schemas of API-34 to 39 (10 §8). Unknown fields and operators fail. */
import { z } from 'zod';
import { listQueryShape, objectIdString } from '../../shared/list-query.js';
import { recordable } from '../auth/auth.schemas.js';
import { PERMISSION_KEYS } from './permission-catalog.js';
import {
  ROLE_DESCRIPTION_MAX_LENGTH,
  ROLE_NAME_MAX_LENGTH,
  ROLE_NAME_MIN_LENGTH,
} from './role.model.js';

export const ROLE_SORT_FIELDS = ['name', 'createdAt'] as const;

/** API-34, default mode. */
export const roleListQuerySchema = z.strictObject(listQueryShape(ROLE_SORT_FIELDS));

/** API-34, assignable mode: "No other parameters". */
export const assignableQuerySchema = z.strictObject({ assignable: z.literal('true') });

export const roleIdParamsSchema = z.strictObject({ id: objectIdString });

const singleLine = (value: string) => !/[\r\n]/.test(value);

const roleName = z
  .string()
  .trim()
  .refine(
    (value) => {
      const length = Array.from(value).length;
      return length >= ROLE_NAME_MIN_LENGTH && length <= ROLE_NAME_MAX_LENGTH;
    },
    { abort: true },
  )
  .refine(singleLine)
  .refine(recordable)
  .meta({ minLength: ROLE_NAME_MIN_LENGTH, maxLength: ROLE_NAME_MAX_LENGTH });

const roleDescription = z
  .string()
  .trim()
  .refine((value) => Array.from(value).length <= ROLE_DESCRIPTION_MAX_LENGTH, { abort: true })
  .refine(recordable)
  .meta({ maxLength: ROLE_DESCRIPTION_MAX_LENGTH });

/** Unique, known keys, at least one (Q-05, approved 2026-12-03). */
const permissionKeys = z
  .array(z.enum(PERMISSION_KEYS))
  .min(1)
  .max(PERMISSION_KEYS.length)
  .refine((keys) => new Set(keys).size === keys.length)
  .meta({ uniqueItems: true });

export const createRoleBodySchema = z.strictObject({
  name: roleName,
  description: roleDescription.default(''),
  permissionKeys,
});

export const updateRoleBodySchema = z
  .strictObject({
    name: roleName.optional(),
    description: roleDescription.optional(),
    permissionKeys: permissionKeys.optional(),
  })
  .refine((body) => Object.keys(body).length > 0)
  .meta({ minProperties: 1 });

export type RoleListQuery = z.output<typeof roleListQuerySchema>;
export type CreateRoleInput = z.output<typeof createRoleBodySchema>;
export type UpdateRoleInput = z.output<typeof updateRoleBodySchema>;
