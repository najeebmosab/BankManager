/**
 * Checks before a request is sent. They repeat the server rules of API-37 and API-38
 * (server/src/modules/roles); the server stays the authority.
 */
import { z } from 'zod';
import { PERMISSION_KEYS, type PermissionKey } from '@/lib/permissions';
import {
  ROLE_DESCRIPTION_MAX_LENGTH,
  ROLE_NAME_MAX_LENGTH,
  ROLE_NAME_MIN_LENGTH,
} from './role-model';

const length = (value: string) => Array.from(value).length;

export const roleFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Role name is required.')
    .refine((value) => length(value) >= ROLE_NAME_MIN_LENGTH, {
      message: `Role name needs at least ${String(ROLE_NAME_MIN_LENGTH)} characters.`,
      abort: true,
    })
    .refine((value) => length(value) <= ROLE_NAME_MAX_LENGTH, {
      message: `Role name can have at most ${String(ROLE_NAME_MAX_LENGTH)} characters.`,
      abort: true,
    })
    .refine((value) => !/[\r\n]/.test(value), { message: 'Use a single line.' }),
  description: z
    .string()
    .trim()
    .refine((value) => length(value) <= ROLE_DESCRIPTION_MAX_LENGTH, {
      message: `Description can have at most ${String(ROLE_DESCRIPTION_MAX_LENGTH)} characters.`,
    }),
  // At least one permission (Q-05, approved 2026-12-03).
  permissionKeys: z
    .array(z.string())
    .transform((keys) => PERMISSION_KEYS.filter((key) => keys.includes(key)))
    .refine((keys) => keys.length > 0, { message: 'Choose at least one permission.' }),
});

export type RoleFormInput = z.input<typeof roleFormSchema>;
export type RoleFormValues = z.output<typeof roleFormSchema>;

export interface RoleChanges {
  name?: string;
  description?: string;
  permissionKeys?: PermissionKey[];
}

const sameKeys = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((key) => b.includes(key));

/** Only changed fields are sent. `isSystemRole` is never part of a request. */
export function roleChanges(before: RoleFormValues, after: RoleFormValues): RoleChanges {
  const changes: RoleChanges = {};
  if (after.name !== before.name) changes.name = after.name;
  if (after.description !== before.description) changes.description = after.description;
  if (!sameKeys(after.permissionKeys, before.permissionKeys)) {
    changes.permissionKeys = after.permissionKeys;
  }
  return changes;
}
