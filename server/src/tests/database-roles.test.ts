import { describe, expect, it } from 'vitest';
import { appRole, ownerRole } from '../../scripts/db/lib/roles.js';

const actions = (role: ReturnType<typeof appRole>) =>
  new Set(role.privileges.flatMap((privilege) => privilege.actions));

describe('T-DB-11 database role definitions', () => {
  it('gives the development maintenance role no way to delete, drop, or skip validation', () => {
    const role = ownerRole('development');
    expect(role.roles).toStrictEqual([]);
    expect([...actions(role)].sort()).toStrictEqual([
      'collMod',
      'createCollection',
      'createIndex',
      'find',
      'insert',
      'listCollections',
      'listIndexes',
      'update',
    ]);
    expect(new Set(role.privileges.map((privilege) => privilege.resource.db))).toStrictEqual(
      new Set(['bankmanager_dev']),
    );
    expect(
      role.privileges
        .filter(({ actions: granted }) => granted.includes('insert') || granted.includes('update'))
        .map((privilege) => privilege.resource.collection),
    ).toStrictEqual(['permissions', 'roles', 'settings']);
  });

  it('limits the application role to its own database and no schema actions', () => {
    const role = appRole('bankmanager_dev');
    expect(role.roles).toStrictEqual([]);
    expect([...actions(role)].sort()).toStrictEqual([
      'find',
      'insert',
      'listCollections',
      'listIndexes',
      'remove',
      'update',
    ]);
    expect(new Set(role.privileges.map((privilege) => privilege.resource.db))).toStrictEqual(
      new Set(['bankmanager_dev']),
    );
  });
});
