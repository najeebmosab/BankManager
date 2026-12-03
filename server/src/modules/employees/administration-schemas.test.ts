/**
 * Strict request schemas and explicit response shapes of API-28 to 39 (10 §2, §7;
 * OI-27; Q-05; T-SEC-27): gate G3, F4.
 */
import { describe, expect, it } from 'vitest';
import { Types } from '../../shared/odm.js';
import type { ActorAuthority } from '../roles/authority.js';
import { PERMISSION_KEYS } from '../roles/permission-catalog.js';
import { toAssignableRoleDto, toRoleDto } from '../roles/role.dto.js';
import type { StoredRole } from '../roles/role.grants.js';
import {
  assignableQuerySchema,
  createRoleBodySchema,
  roleListQuerySchema,
  updateRoleBodySchema,
} from '../roles/role.schemas.js';
import { toEmployeeDto } from './employee.dto.js';
import {
  createEmployeeBodySchema,
  employeeListQuerySchema,
  employeeRoleBodySchema,
  employeeStatusBodySchema,
  updateEmployeeBodySchema,
} from './employee.schemas.js';

const ID = '0123456789abcdef01234567';
const newEmployee = {
  firstName: 'Rana',
  lastName: 'Saleh',
  email: 'rana.saleh@bank.example',
  phone: '+972500000123',
  roleId: ID,
};

describe('employee request schemas', () => {
  it('accept a valid creation and refuse a password, a status, or an unknown field', () => {
    expect(createEmployeeBodySchema.safeParse(newEmployee).success).toBe(true);
    for (const extra of [{ password: 'x' }, { status: 'active' }, { isAdmin: true }]) {
      expect(createEmployeeBodySchema.safeParse({ ...newEmployee, ...extra }).success).toBe(false);
    }
    expect(
      createEmployeeBodySchema.safeParse({ ...newEmployee, roleId: { $ne: null } }).success,
    ).toBe(false);
  });

  it('let an edit change name and phone only: email, role, and status are refused (OI-27)', () => {
    expect(updateEmployeeBodySchema.safeParse({ phone: '+972500000124' }).success).toBe(true);
    expect(updateEmployeeBodySchema.safeParse({}).success).toBe(false);
    for (const field of [
      { email: 'other@bank.example' },
      { roleId: ID },
      { status: 'inactive' },
      { version: 1 },
    ]) {
      expect(updateEmployeeBodySchema.safeParse({ firstName: 'Rana', ...field }).success).toBe(
        false,
      );
    }
  });

  it('allow only the known statuses and a well-formed role', () => {
    expect(employeeStatusBodySchema.safeParse({ status: 'inactive' }).success).toBe(true);
    expect(employeeStatusBodySchema.safeParse({ status: 'deleted' }).success).toBe(false);
    expect(employeeRoleBodySchema.safeParse({ roleId: ID }).success).toBe(true);
    expect(employeeRoleBodySchema.safeParse({ roleId: ID, status: 'active' }).success).toBe(false);
  });

  it('allowlist the list filters and sorts', () => {
    expect(employeeListQuerySchema.safeParse({ sort: 'lastName', status: 'active' }).success).toBe(
      true,
    );
    expect(employeeListQuerySchema.safeParse({ sort: 'email' }).success).toBe(false);
    expect(employeeListQuerySchema.safeParse({ email: 'a@bank.example' }).success).toBe(false);
    expect(employeeListQuerySchema.safeParse({ roleId: 'not-an-id' }).success).toBe(false);
  });
});

describe('role request schemas', () => {
  it('require at least one known, unique permission (Q-05)', () => {
    const base = { name: 'Front desk' };
    expect(createRoleBodySchema.parse({ ...base, permissionKeys: ['customers.view'] })).toEqual({
      name: 'Front desk',
      description: '',
      permissionKeys: ['customers.view'],
    });
    for (const permissionKeys of [
      [],
      ['customers.view', 'customers.view'],
      ['customers.delete'],
      [...PERMISSION_KEYS, 'customers.view'],
    ]) {
      expect(createRoleBodySchema.safeParse({ ...base, permissionKeys }).success).toBe(false);
    }
  });

  it('bound the name and refuse a multi-line name', () => {
    const keys = { permissionKeys: ['customers.view'] };
    expect(createRoleBodySchema.safeParse({ name: 'A', ...keys }).success).toBe(false);
    expect(createRoleBodySchema.safeParse({ name: 'A'.repeat(61), ...keys }).success).toBe(false);
    expect(createRoleBodySchema.safeParse({ name: 'Front\ndesk', ...keys }).success).toBe(false);
    expect(createRoleBodySchema.safeParse({ name: 'Ok', ...keys, systemKey: 'X' }).success).toBe(
      false,
    );
  });

  it('need one field to edit, and allow the assignable mode only on its own (I-02)', () => {
    expect(updateRoleBodySchema.safeParse({}).success).toBe(false);
    expect(updateRoleBodySchema.safeParse({ isProtected: false }).success).toBe(false);
    expect(assignableQuerySchema.safeParse({ assignable: 'true' }).success).toBe(true);
    expect(assignableQuerySchema.safeParse({ assignable: 'true', page: '1' }).success).toBe(false);
    expect(assignableQuerySchema.safeParse({ assignable: 'false' }).success).toBe(false);
    expect(roleListQuerySchema.safeParse({ sort: 'permissionIds' }).success).toBe(false);
  });
});

describe('response shapes', () => {
  const role: StoredRole = {
    _id: new Types.ObjectId(ID),
    name: 'Front desk',
    description: '',
    isSystemRole: false,
    isProtected: false,
    permissions: ['customers.view'],
    version: 7,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-02T00:00:00.000Z'),
  };
  const viewer: ActorAuthority = {
    employeeId: 'f'.repeat(24),
    permissions: new Set(['employees.view', 'roles.view']),
    holdsProtectedRole: false,
  };
  const SECRETS = /passwordHash|credentialToken|tokenHash|version|permissionIds|_id/;

  it('copy no credential, token, version, or internal field of an employee', () => {
    const stored = {
      _id: new Types.ObjectId(),
      employeeNumber: 'EMP-12345678',
      firstName: 'Rana',
      lastName: 'Saleh',
      email: 'rana.saleh@bank.example',
      phone: '+972500000123',
      roleId: role._id,
      status: 'active' as const,
      activatedAt: null,
      lastLoginAt: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      passwordHash: 'synthetic-hash',
      credentialToken: { tokenHash: 'synthetic', purpose: 'activation' },
      version: 4,
    };
    const dto = toEmployeeDto(stored, role, viewer);
    expect(JSON.stringify(dto)).not.toMatch(SECRETS);
    expect(dto).toMatchObject({ activationPending: true, allowedActions: [] });
  });

  it('copy no version or permission identifier of a role', () => {
    const dto = toRoleDto(role, 2, viewer);
    expect(JSON.stringify(dto)).not.toMatch(SECRETS);
    expect(dto).toMatchObject({ assignedEmployeeCount: 2, allowedActions: [] });
    expect(Object.keys(toAssignableRoleDto(role)).sort()).toEqual(['description', 'id', 'name']);
  });
});
