/**
 * Prepares and reads synthetic data for the browser end-to-end tests (tests/e2e). One
 * command per process: JSON on standard input, JSON on standard output.
 *
 * It reaches only the isolated test instance, and every command passes the guard of
 * destructive test cleanup first, so it writes nothing unless the test wrapper
 * authorized it (`npm run test:e2e`). No password, token, hash, or connection string is
 * ever written to the output.
 */
import { randomInt } from 'node:crypto';
import { text } from 'node:stream/consumers';
import { z } from 'zod';
import { createPasswordService } from '../../modules/auth/password.service.js';
import { PERMISSION_CATALOG } from '../../modules/roles/permission-catalog.js';
import { describeDatabaseError } from '../../shared/database-errors.js';
import {
  cleanDatabase,
  openConnection,
  rawCollection,
  type Raw,
  storedId,
  testConfig,
} from '../database/support/harness.js';
import {
  businessNumber,
  employeeDocument,
  newId,
  protectedRoleDocument,
  roleDocument,
} from '../database/support/fixtures.js';
import { assertSafeTestDatabase } from '../database/support/safety.js';

const email = z.string().regex(/^[a-z0-9.-]+@e2e\.example\.test$/);
const permissions = z.array(z.enum(PERMISSION_CATALOG.map((entry) => entry.key)));

const commandSchema = z.discriminatedUnion('command', [
  /** Empties the test database and writes the permission catalog. */
  z.object({ command: z.literal('reset') }),
  /** An employee with a role of its own. A pending one has no password yet. */
  z.object({
    command: z.literal('employee'),
    email,
    password: z.string().min(15),
    state: z.enum(['active', 'inactive', 'pending']),
    firstName: z.string(),
    lastName: z.string(),
    permissions,
    /** Holds the protected role (created once, with every key) instead of a role of its own. */
    protectedRole: z.boolean().optional(),
  }),
  z.object({ command: z.literal('sessions'), email }),
  z.object({ command: z.literal('revoke-sessions'), email }),
  z.object({ command: z.literal('expire-sessions'), email }),
  z.object({ command: z.literal('set-permissions'), email, permissions }),
  /** Makes the pending link expired and older than the reissue cooldown. */
  z.object({ command: z.literal('expire-link'), email }),
  z.object({ command: z.literal('account'), email }),
]);

type Command = z.infer<typeof commandSchema>;

const MINUTE = 60_000;
/** The production floor, which the running server uses by default. */
const BCRYPT_COST = 12;

async function run(command: Command): Promise<unknown> {
  const config = testConfig('owner');
  const connection = await openConnection(config);
  const raw = (name: string) => rawCollection(connection, name);

  try {
    await assertSafeTestDatabase(connection, config);

    if (command.command === 'reset') {
      await cleanDatabase(connection);
      await raw('permissions').insertMany(
        PERMISSION_CATALOG.map((entry) => ({ _id: newId(), ...entry })),
      );
      return {};
    }

    const permissionIds = async (keys: readonly string[]) => {
      const found = await raw('permissions')
        .find({ key: { $in: [...keys] } })
        .toArray();
      if (found.length !== keys.length) throw new Error('The permission catalog is incomplete.');
      return found.map((document) => document._id);
    };

    if (command.command === 'employee') {
      const suffix = randomInt(1, 100_000_000);
      const existing = command.protectedRole
        ? await raw('roles').findOne({ systemKey: 'SYSTEM_ADMINISTRATOR' })
        : null;
      const role: Raw =
        existing ??
        (command.protectedRole
          ? protectedRoleDocument({
              permissionIds: await permissionIds(PERMISSION_CATALOG.map(({ key }) => key)),
            })
          : roleDocument({
              name: `Synthetic Role ${String(suffix)}`,
              permissionIds: await permissionIds(command.permissions),
            }));
      if (existing === null) await raw('roles').insertOne(role);
      const passwords = await createPasswordService({ cost: BCRYPT_COST, nodeEnv: 'test' });
      const pending = command.state === 'pending';
      await raw('employees').insertOne(
        employeeDocument({
          employeeNumber: businessNumber('EMP', suffix),
          firstName: command.firstName,
          lastName: command.lastName,
          email: command.email,
          passwordHash: pending ? null : await passwords.hash(command.password),
          activatedAt: pending ? null : new Date('2026-01-15T10:00:00.000Z'),
          status: command.state === 'inactive' ? 'inactive' : 'active',
          roleId: storedId(role._id),
        }),
      );
      return { roleName: String(role['name']) };
    }

    const employee = await raw('employees').findOne({ email: command.email });
    if (employee === null) throw new Error('There is no such synthetic employee.');
    const own = { employeeId: employee._id };

    switch (command.command) {
      case 'sessions': {
        const sessions = await raw('sessions')
          .find(own, { sort: { _id: 1 } })
          .toArray();
        return sessions.map((session) => ({
          revoked: session['revokedAt'] !== null,
          revokedReason: session['revokedReason'] as unknown,
          rotationCount: Number(session['rotationCount']),
          rememberMe: session['rememberMe'] as unknown,
          lifetimeMinutes: Math.round(
            (z.date().parse(session['expiresAt']).getTime() -
              z.date().parse(session['createdAt']).getTime()) /
              MINUTE,
          ),
        }));
      }
      case 'revoke-sessions': {
        const result = await raw('sessions').updateMany(
          { ...own, revokedAt: null },
          { $set: { revokedAt: new Date(), revokedReason: 'employee_deactivated' } },
        );
        return { changed: result.modifiedCount };
      }
      case 'expire-sessions': {
        const result = await raw('sessions').updateMany(own, {
          $set: { expiresAt: new Date(Date.now() - MINUTE) },
        });
        return { changed: result.modifiedCount };
      }
      case 'set-permissions': {
        const result = await raw('roles').updateOne(
          { _id: storedId(employee['roleId']) },
          { $set: { permissionIds: await permissionIds(command.permissions) } },
        );
        return { changed: result.modifiedCount };
      }
      case 'expire-link': {
        const result = await raw('employees').updateOne(
          { _id: employee._id, credentialToken: { $exists: true } },
          {
            $set: {
              'credentialToken.issuedAt': new Date(Date.now() - 6 * MINUTE),
              'credentialToken.expiresAt': new Date(Date.now() - MINUTE),
            },
          },
        );
        return { changed: result.modifiedCount };
      }
      case 'account': {
        const audits = await raw('auditLogs')
          .find({ $or: [own, { entityId: employee._id }] }, { sort: { _id: 1 } })
          .toArray();
        const token: unknown = employee['credentialToken'];
        return {
          activated: employee['activatedAt'] !== null,
          hasLink: token !== undefined && token !== null,
          firstName: employee['firstName'] as unknown,
          audits: audits.map((entry) => entry['action'] as unknown),
        };
      }
    }
  } finally {
    await connection.close();
  }
}

try {
  const input: unknown = JSON.parse(await text(process.stdin));
  process.stdout.write(JSON.stringify(await run(commandSchema.parse(input))));
} catch (error) {
  // Driver messages may name hosts or users: only the guard's own text is passed on.
  const safe =
    error instanceof Error && error.message.startsWith('Destructive test cleanup refused')
      ? error.message
      : error instanceof Error
        ? [error.name, describeDatabaseError(error).code].filter(Boolean).join(' ')
        : 'unknown';
  process.stderr.write(`The test data command failed: ${safe}\n`);
  process.exitCode = 1;
}
