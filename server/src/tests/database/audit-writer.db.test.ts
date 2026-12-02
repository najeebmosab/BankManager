/** The audit writer on the real replica set, as the application database user. */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  type AuditEntry,
  AuditWriteError,
  recordSignInFailure,
  writeAudit,
} from '../../modules/audit-logs/audit-writer.js';
import { claimEmployeeVersion } from '../../modules/employees/employee.coordination.js';
import { createLogger } from '../../shared/logger.js';
import { odm, Types } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { employeeDocument } from './support/fixtures.js';
import { rawCollection, useTestDatabase } from './support/harness.js';

const database = useTestDatabase();

beforeEach(async () => {
  await database.clean();
});

const raw = (name: string) => rawCollection(database.owner(), name);
const stored = () =>
  raw('auditLogs')
    .find({}, { sort: { _id: 1 } })
    .toArray();

const employee = new Types.ObjectId();
const sessionId = new Types.ObjectId();
const role = new Types.ObjectId();
const OLD_PHONE = '+972500000011';
const NEW_PHONE = '+972500000022';
const EMAIL = 'private.person@example.test';

const base = (requestId: string) => ({ entityId: employee, requestId });

const ENTRIES: readonly AuditEntry[] = [
  { ...base('r1'), action: 'auth.login.succeeded', actorId: employee },
  { ...base('r2'), action: 'auth.logout', actorId: employee, entityId: sessionId },
  { ...base('r3'), action: 'auth.refresh.reuse_detected', actorId: employee, entityId: sessionId },
  { ...base('r4'), action: 'auth.password.changed', actorId: employee },
  { ...base('r5'), action: 'auth.password.reset_requested', actorId: null },
  { ...base('r6'), action: 'auth.password.reset', actorId: null },
  { ...base('r7'), action: 'auth.account.activated', actorId: null },
  {
    ...base('r8'),
    action: 'profile.updated',
    actorId: employee,
    changes: {
      firstName: { from: 'Old', to: 'New' },
      phone: { from: OLD_PHONE, to: NEW_PHONE },
    },
  },
  {
    ...base('r9'),
    action: 'employee.created',
    actorId: null,
    changes: {
      status: { to: 'active' },
      roleId: { to: role },
      email: { to: EMAIL },
    },
  },
];

const write = (entry: AuditEntry) =>
  runInTransaction(odm.connection, (session) => writeAudit(entry, session));

describe('T-SEC-26 stored audit entries', () => {
  it('stores every Stage 04 state change completely, redacted, and with string IDs', async () => {
    for (const entry of ENTRIES) await write(entry);
    const entries = await stored();

    expect(entries.map((entry) => String(entry['action']))).toStrictEqual(
      ENTRIES.map((entry) => entry.action),
    );
    for (const entry of entries) {
      expect(Object.keys(entry).sort()).toStrictEqual(
        [
          '_id',
          'action',
          'changes',
          'createdAt',
          'employeeId',
          'entityId',
          'entityType',
          'requestId',
        ].sort(),
      );
      expect(entry['createdAt']).toBeInstanceOf(Date);
    }
    expect(entries[0]).toMatchObject({
      employeeId: employee,
      entityType: 'Employee',
      entityId: employee,
      changes: null,
      requestId: 'r1',
    });
    expect(entries[1]).toMatchObject({
      employeeId: employee,
      entityType: 'Session',
      entityId: sessionId,
    });
    expect(entries[4]).toMatchObject({ employeeId: null, entityId: employee });
    expect(entries[7]?.['changes']).toStrictEqual({
      firstName: { from: 'Old', to: 'New' },
      phone: '[REDACTED]',
    });
    expect(entries[8]?.['changes']).toStrictEqual({
      status: { to: 'active' },
      roleId: { to: role.toHexString() },
      email: '[REDACTED]',
    });
    const text = JSON.stringify(entries);
    for (const value of [OLD_PHONE, NEW_PHONE, EMAIL]) expect(text).not.toContain(value);
  });

  it('requires a session that is inside a transaction', async () => {
    const session = await odm.connection.startSession();
    try {
      await expect(
        writeAudit({ ...base('r'), action: 'auth.password.reset', actorId: null }, session),
      ).rejects.toThrow(AuditWriteError);
    } finally {
      await session.endSession();
    }
    expect(await stored()).toStrictEqual([]);
  });

  async function changeWithAudit(entry: AuditEntry, after?: () => Promise<void>) {
    const target = employeeDocument();
    await raw('employees').insertOne({ ...target });
    const run = runInTransaction(odm.connection, async (session) => {
      expect(await claimEmployeeVersion(target._id, 0, session)).toBe(true);
      await writeAudit(entry, session);
      await after?.();
    });
    const version = async () =>
      (await raw('employees').findOne({ _id: target._id }))?.['version'] as unknown;
    return { run, version };
  }

  const reset: AuditEntry = { ...base('r'), action: 'auth.password.reset', actorId: null };

  it('commits the entry together with the change', async () => {
    const { run, version } = await changeWithAudit(reset);
    await run;
    expect(await version()).toBe(1);
    expect(await stored()).toHaveLength(1);
  });

  it('keeps no entry when the change fails afterwards', async () => {
    const { run, version } = await changeWithAudit(reset, () =>
      Promise.reject(new Error('injected failure')),
    );
    await expect(run).rejects.toThrow('injected failure');
    expect(await version()).toBe(0);
    expect(await stored()).toStrictEqual([]);
  });

  it.each(['password', 'token', 'refreshToken', 'note'])(
    'stores neither entry nor change when the field "%s" is submitted',
    async (field) => {
      const changes = Object.fromEntries([[field, { to: 'synthetic-value' }]]);
      const { run, version } = await changeWithAudit({ ...reset, changes });
      await expect(run).rejects.toThrow(AuditWriteError);
      expect(await version()).toBe(0);
      expect(await stored()).toStrictEqual([]);
    },
  );
});

describe('T-SEC-26 failed sign-ins (S4-5)', () => {
  const lines: string[] = [];
  const logger = createLogger('debug', (line) => lines.push(line));

  beforeEach(() => {
    lines.length = 0;
  });

  it.each([
    ['a matched employee', employee],
    ['an unknown email', null],
  ])('records %s without an actor, changes, or email', async (_label, matched) => {
    await recordSignInFailure({ employeeId: matched, requestId: 'failed-1' }, logger);
    const [entry, ...others] = await stored();
    expect(others).toStrictEqual([]);
    expect(entry).toMatchObject({
      employeeId: null,
      action: 'auth.login.failed',
      entityType: 'Employee',
      entityId: matched,
      changes: null,
      requestId: 'failed-1',
    });
    expect(lines).toStrictEqual([]);
  });

  it('is kept although a surrounding transaction rolls back', async () => {
    await expect(
      runInTransaction(odm.connection, async () => {
        await recordSignInFailure({ employeeId: null, requestId: 'failed-2' }, logger);
        throw new Error('injected failure');
      }),
    ).rejects.toThrow('injected failure');
    expect(await stored()).toHaveLength(1);
  });

  it('never rejects, and logs a write failure without request data', async () => {
    await expect(
      recordSignInFailure({ employeeId: employee, requestId: 'not valid!' }, logger),
    ).resolves.toBeUndefined();
    expect(await stored()).toStrictEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('could not be audited');
    expect(lines[0]).not.toContain(employee.toHexString());
    expect(lines[0]).not.toContain('not valid!');
  });
});
