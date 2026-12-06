import { describe, expect, it } from 'vitest';
import { isRestrictedInDemo } from './restrictions.js';
import { planExtraOperations } from './dataset.js';
import { DEMO_PERSONAS, findPersona } from './personas.js';

describe('demo restrictions', () => {
  it.each([
    ['POST', '/auth/login'],
    ['POST', '/auth/forgot-password'],
    ['POST', '/auth/reset-password'],
    ['POST', '/auth/change-password'],
    ['PATCH', '/auth/me'],
    ['POST', '/employees'],
    ['PATCH', '/employees/abc'],
    ['POST', '/employees/abc/role'],
    ['DELETE', '/roles/abc'],
    ['PUT', '/roles/abc'],
    ['PATCH', '/settings'],
    ['PUT', '/settings/'],
    ['POST', '/auth/login/'],
    // Express routing ignores case: so must the deny list.
    ['PATCH', '/Settings'],
    ['PUT', '/ROLES/abc'],
    ['POST', '/Employees/abc/role'],
    ['DELETE', '/EMPLOYEES/abc/'],
    ['POST', '/Auth/Change-Password'],
    ['PATCH', '/AUTH/ME'],
  ])('refuses %s %s', (method, path) => {
    expect(isRestrictedInDemo(method, path)).toBe(true);
  });

  it.each([
    ['GET', '/employees'],
    ['GET', '/roles'],
    ['GET', '/settings'],
    ['GET', '/auth/me'],
    ['POST', '/auth/refresh'],
    ['POST', '/auth/logout'],
    ['POST', '/customers'],
    ['POST', '/accounts/abc/freeze'],
    ['POST', '/transactions/deposit'],
    ['POST', '/demo/session'],
    ['GET', '/demo/config'],
    ['GET', '/reports/summary'],
  ])('allows %s %s', (method, path) => {
    expect(isRestrictedInDemo(method, path)).toBe(false);
  });
});

describe('demo personas', () => {
  it('has one persona per key with a distinct synthetic email', () => {
    const emails = DEMO_PERSONAS.map((persona) => persona.email);
    expect(new Set(emails).size).toBe(DEMO_PERSONAS.length);
    expect(emails.every((email) => email.endsWith('@demo.example.test'))).toBe(true);
    expect(findPersona('nobody')).toBeUndefined();
  });
});

describe('extended demo ledger plan', () => {
  it('is deterministic and never spends more than the simulated balance', () => {
    const plan = planExtraOperations();
    expect(planExtraOperations()).toStrictEqual(plan);
    expect(plan.length).toBeGreaterThan(20);
    expect(new Set(plan.map((op) => op.operation))).toStrictEqual(
      new Set(['deposit', 'withdrawal', 'transfer']),
    );

    const balance = new Map<string, number>();
    const key = ([c, a]: readonly [number, number]) => `${String(c)}:${String(a)}`;
    for (const op of plan) {
      if (op.operation === 'deposit') {
        balance.set(key(op.to), (balance.get(key(op.to)) ?? 0) + op.amountMinor);
        continue;
      }
      const available = balance.get(key(op.from)) ?? 0;
      expect(available).toBeGreaterThanOrEqual(op.amountMinor);
      balance.set(key(op.from), available - op.amountMinor);
      if (op.operation === 'transfer') {
        expect(key(op.from)).not.toBe(key(op.to));
        balance.set(key(op.to), (balance.get(key(op.to)) ?? 0) + op.amountMinor);
      }
    }
    expect([balance.get('2:0'), balance.get('4:0')]).toStrictEqual([0, 0]); // closed accounts are empty
  });
});
