import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MATRIX,
  PERMISSION_KEYS_BY_MODULE,
} from '../../tests/support/permission-matrix.js';
import {
  ORDINARY_DEFAULT_ROLES,
  SYSTEM_ADMINISTRATOR_KEY,
  SYSTEM_ADMINISTRATOR_ROLE,
} from './default-roles.js';
import { PERMISSION_CATALOG, PERMISSION_KEYS } from './permission-catalog.js';

const roles = [SYSTEM_ADMINISTRATOR_ROLE, ...ORDINARY_DEFAULT_ROLES];

describe('T-DB-05 permission catalog and default roles', () => {
  it('holds the 26 specified keys in their modules', () => {
    expect(PERMISSION_KEYS).toHaveLength(26);
    expect(new Set(PERMISSION_KEYS).size).toBe(26);
    for (const [module, keys] of Object.entries(PERMISSION_KEYS_BY_MODULE)) {
      expect(
        PERMISSION_CATALOG.filter((entry) => entry.module === module)
          .map((entry) => entry.key)
          .sort(),
      ).toStrictEqual([...keys].sort());
    }
  });

  it('defines exactly five roles', () => {
    expect(roles.map((role) => role.name)).toStrictEqual(Object.keys(DEFAULT_MATRIX));
    expect(SYSTEM_ADMINISTRATOR_KEY).toBe('SYSTEM_ADMINISTRATOR');
  });

  it.each([
    ['System Administrator', 26],
    ['Bank Manager', 20],
    ['Bank Teller', 7],
    ['Customer Service Officer', 11],
    ['Auditor', 6],
  ])('gives %s exactly its %d permissions', (name, total) => {
    const keys = roles.find((role) => role.name === name)?.permissionKeys ?? [];
    expect(keys).toHaveLength(total);
    expect([...keys].sort()).toStrictEqual([...(DEFAULT_MATRIX[name] ?? [])].sort());
  });
});
