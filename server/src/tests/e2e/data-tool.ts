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
import { connectDatabase, disconnectDatabase } from '../../config/database.js';
import { seedDemoData } from '../../seeds/demo-data.js';
import { seedReferenceData } from '../../seeds/reference-data.js';
import { Types } from '../../shared/odm.js';
import {
  cleanDatabase,
  openConnection,
  rawCollection,
  type Raw,
  storedId,
  testConfig,
} from '../database/support/harness.js';
import {
  accountDocument,
  businessNumber,
  customerDocument,
  depositDocument,
  employeeDocument,
  newId,
  protectedRoleDocument,
  roleDocument,
  settingsDocument,
} from '../database/support/fixtures.js';
import { assertSafeTestDatabase } from '../database/support/safety.js';
import { addCalendarDays, businessDate, businessDayStart } from '../../shared/business-date.js';

const email = z.string().regex(/^[a-z0-9.-]+@e2e\.example\.test$/);
const objectId = z.string().regex(/^[0-9a-f]{24}$/);
const permissions = z.array(z.enum(PERMISSION_CATALOG.map((entry) => entry.key)));

const commandSchema = z.discriminatedUnion('command', [
  /** Empties the test database and writes the permission catalog. */
  z.object({ command: z.literal('reset') }),
  /**
   * Portfolio screenshots only (tests/showcase): after a reset, the reference data (default
   * roles), one administrator, the ledger-based demo data, and a few synthetic employees
   * with default roles. Test database only; passes the same guard as every command.
   */
  z.object({
    command: z.literal('showcase-data'),
    adminEmail: email,
    adminPassword: z.string().min(15),
    employees: z
      .array(
        z.object({
          firstName: z.string().min(1).max(50),
          lastName: z.string().min(1).max(50),
          email,
          roleName: z.string().min(1).max(60),
        }),
      )
      .max(20),
  }),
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
  /** Synthetic customers (Stage 06), inserted as stored; returns their IDs and numbers. */
  z.object({
    command: z.literal('customers'),
    customers: z
      .array(
        z.object({
          firstName: z.string().min(1).max(50),
          lastName: z.string().min(1).max(50),
          status: z.enum(['active', 'suspended', 'inactive']).default('active'),
          nationalId: z
            .string()
            .regex(/^\d{9}$/)
            .optional(),
          /** Stage 09: when the customer was added (new customers in a report period). */
          createdAt: z.iso.datetime().optional(),
        }),
      )
      .min(1)
      .max(60),
  }),
  /**
   * An account fixture of a customer (Stage 06 blocked deactivation; no money moves). A
   * non-zero balance is inserted only here, in the test instance (T-FIN-20, Stage 07).
   */
  z.object({
    command: z.literal('account-fixture'),
    customerId: z.string().regex(/^[0-9a-f]{24}$/),
    status: z.enum(['active', 'frozen', 'closed']),
    balanceMinor: z.int().min(0).max(1_000_000_000).optional(),
    /** Stage 09: the account type and the opening (and closing) instant of a report. */
    accountType: z.enum(['current', 'savings']).optional(),
    createdAt: z.iso.datetime().optional(),
  }),
  /** A customer's stored status and the actions of its audit entries. */
  z.object({
    command: z.literal('customer-state'),
    customerId: z.string().regex(/^[0-9a-f]{24}$/),
  }),
  /** A customer's accounts as stored (number, status, balance) and their audit actions. */
  z.object({
    command: z.literal('account-state'),
    customerId: z.string().regex(/^[0-9a-f]{24}$/),
  }),
  /**
   * Stage 08: the stored balances of some accounts, and the ledger entries and financial
   * operation records that touch them, as stored. Reads only.
   */
  z.object({
    command: z.literal('money-state'),
    accountIds: z
      .array(z.string().regex(/^[0-9a-f]{24}$/))
      .min(1)
      .max(10),
  }),
  /**
   * Stage 09: employees who never sign in (pending, no password), to perform fixture
   * transactions; returns their minimal identity.
   */
  z.object({
    command: z.literal('staff'),
    lastNames: z.array(z.string().min(1).max(50)).min(1).max(30),
  }),
  /**
   * Stage 09: ledger entries at chosen instants, inserted as stored, for the dashboard
   * and report figures. Balances are not changed: the figures of balances come from the
   * accounts, never from movements (BR-RPT-02). An entry is placed either at `createdAt`
   * or at 10:00 Asia/Jerusalem `daysAgo` business dates before today (today: one second
   * ago, later entries newer). Returns today's business date and the entries.
   */
  z.object({
    command: z.literal('transactions-fixture'),
    entries: z
      .array(
        z.object({
          type: z.enum(['deposit', 'withdrawal', 'transfer']),
          sourceAccountId: objectId.optional(),
          destinationAccountId: objectId.optional(),
          amountMinor: z.int().min(1).max(1_000_000_000),
          performedById: objectId,
          description: z.string().min(1).max(100).optional(),
          createdAt: z.iso.datetime().optional(),
          daysAgo: z.int().min(0).max(400).optional(),
        }),
      )
      .min(1)
      .max(100),
  }),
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
      // The seed inserts the one settings record (08 §9); every journey reads it.
      await raw('settings').insertOne(settingsDocument({ bankName: 'BankManager' }));
      return {};
    }

    if (command.command === 'showcase-data') {
      const passwords = await createPasswordService({ cost: BCRYPT_COST, nodeEnv: 'test' });
      const ownerConfig = testConfig('owner');
      await disconnectDatabase().catch(() => undefined);
      await connectDatabase(ownerConfig);
      await seedReferenceData();
      await disconnectDatabase();
      const protectedRole = await raw('roles').findOne({ systemKey: 'SYSTEM_ADMINISTRATOR' });
      if (protectedRole === null) throw new Error('The protected role was not created.');
      const activated = new Date('2026-01-15T10:00:00.000Z');
      await raw('employees').insertOne(
        employeeDocument({
          employeeNumber: businessNumber('EMP', 1),
          firstName: 'Noor',
          lastName: 'Haddad',
          email: command.adminEmail,
          passwordHash: await passwords.hash(command.adminPassword),
          activatedAt: activated,
          roleId: storedId(protectedRole._id),
        }),
      );
      await connectDatabase(testConfig('app'));
      const summary = await seedDemoData({ now: () => new Date() });
      await disconnectDatabase();
      let number = 2;
      for (const person of command.employees) {
        const role = await raw('roles').findOne({ name: person.roleName });
        if (role === null) throw new Error('A showcase role does not exist.');
        await raw('employees').insertOne(
          employeeDocument({
            employeeNumber: businessNumber('EMP', number),
            firstName: person.firstName,
            lastName: person.lastName,
            email: person.email,
            // Nobody signs in as these people; the hash is of a value that is never kept.
            passwordHash: await passwords.hash(`Unused ${String(randomInt(1e9, 9e9))} synthetic`),
            activatedAt: activated,
            roleId: storedId(role._id),
          }),
        );
        number += 1;
      }
      return summary;
    }

    if (command.command === 'customers') {
      const documents = command.customers.map((customer, index) =>
        customerDocument({
          firstName: customer.firstName,
          lastName: customer.lastName,
          status: customer.status,
          // Synthetic, outside the 1xxxxxxxx range of the database fixtures.
          nationalId: customer.nationalId ?? String(700_000_000 + randomInt(0, 99_999_000)),
          customerNumber: businessNumber('CUS', randomInt(1, 100_000_000)),
          email: `customer-${String(index)}-${String(randomInt(1, 1_000_000))}@e2e.example.test`,
          createdAt: customer.createdAt
            ? new Date(customer.createdAt)
            : new Date(Date.parse('2026-11-01T08:00:00.000Z') + index * 3_600_000),
          updatedAt: customer.createdAt
            ? new Date(customer.createdAt)
            : new Date(Date.parse('2026-11-01T08:00:00.000Z') + index * 3_600_000),
        }),
      );
      await raw('customers').insertMany(documents);
      return documents.map((document) => ({
        id: document._id.toHexString(),
        customerNumber: document.customerNumber,
      }));
    }

    if (command.command === 'account-fixture') {
      const account = accountDocument({
        // One process per command: a random suffix, as for employees.
        accountNumber: businessNumber('ACC', randomInt(1, 100_000_000)),
        customerId: new Types.ObjectId(command.customerId),
        status: command.status,
        ...(command.accountType ? { accountType: command.accountType } : {}),
        ...(command.createdAt
          ? { createdAt: new Date(command.createdAt), updatedAt: new Date(command.createdAt) }
          : {}),
        // A closed account always has a zero balance (08 §4.2 validator).
        balanceMinor: command.status === 'closed' ? 0n : BigInt(command.balanceMinor ?? 0),
        closedAt:
          command.status === 'closed'
            ? new Date(command.createdAt ?? '2026-11-02T08:00:00.000Z')
            : null,
      });
      await raw('accounts').insertOne(account);
      return { id: account._id.toHexString(), accountNumber: account.accountNumber };
    }

    if (command.command === 'money-state') {
      const ids = command.accountIds.map((value) => new Types.ObjectId(value));
      const accounts = await raw('accounts')
        .find({ _id: { $in: ids } })
        .toArray();
      const transactions = await raw('transactions')
        .find(
          { $or: [{ sourceAccountId: { $in: ids } }, { destinationAccountId: { $in: ids } }] },
          { sort: { _id: 1 } },
        )
        .toArray();
      // Only the records of these accounts: other specs may share the database (G2-12).
      const operations = await raw('financialOperations')
        .find(
          { $or: [{ sourceAccountId: { $in: ids } }, { destinationAccountId: { $in: ids } }] },
          { sort: { _id: 1 } },
        )
        .toArray();
      return {
        balances: Object.fromEntries(
          accounts.map((account) => [
            String(storedId(account._id)),
            String(account['balanceMinor']),
          ]),
        ),
        transactions: transactions.map((entry) => ({
          type: entry['type'] as unknown,
          amountMinor: String(entry['amountMinor']),
        })),
        operations: operations.map((entry) => ({
          status: entry['status'] as unknown,
          operation: entry['operation'] as unknown,
        })),
      };
    }

    if (command.command === 'staff') {
      const base = randomInt(1, 90_000_000);
      const documents = command.lastNames.map((lastName, index) =>
        employeeDocument({
          employeeNumber: businessNumber('EMP', base + index),
          firstName: 'Staff',
          lastName,
          email: `staff-${String(base + index)}@e2e.example.test`,
        }),
      );
      await raw('employees').insertMany(documents);
      return documents.map((document) => ({
        id: document._id.toHexString(),
        employeeNumber: document.employeeNumber,
        firstName: document.firstName,
        lastName: document.lastName,
      }));
    }

    if (command.command === 'transactions-fixture') {
      const now = Date.now();
      const today = businessDate(new Date(now));
      const count = command.entries.length;
      const base = randomInt(1, 90_000_000);
      const documents = command.entries.map((entry, index) => {
        const placed = entry.createdAt
          ? Date.parse(entry.createdAt)
          : entry.daysAgo === undefined || entry.daysAgo === 0
            ? now - 1_000 - (count - index)
            : businessDayStart(addCalendarDays(today, -entry.daysAgo)).getTime() +
              10 * 3_600_000 +
              index;
        const source = entry.sourceAccountId ? new Types.ObjectId(entry.sourceAccountId) : null;
        const destination = entry.destinationAccountId
          ? new Types.ObjectId(entry.destinationAccountId)
          : null;
        const amount = BigInt(entry.amountMinor);
        // Shaped like a stored movement; the before and after values are illustrative.
        const snapshots = [
          ...(source ? [{ accountId: source, beforeMinor: amount, afterMinor: 0n }] : []),
          ...(destination ? [{ accountId: destination, beforeMinor: 0n, afterMinor: amount }] : []),
        ];
        return depositDocument({
          transactionNumber: businessNumber('TRX', base + index),
          type: entry.type,
          sourceAccountId: source,
          destinationAccountId: destination,
          amountMinor: amount,
          balanceSnapshots: snapshots,
          performedBy: new Types.ObjectId(entry.performedById),
          description: entry.description ?? `Synthetic ${entry.type}`,
          createdAt: new Date(placed),
        });
      });
      await raw('transactions').insertMany(documents);
      return {
        today,
        transactions: documents.map((document) => ({
          id: document._id.toHexString(),
          transactionNumber: document.transactionNumber,
          createdAt: document.createdAt.toISOString(),
        })),
      };
    }

    if (command.command === 'customer-state') {
      const customerId = new Types.ObjectId(command.customerId);
      const customer = await raw('customers').findOne({ _id: customerId });
      const audits = await raw('auditLogs')
        .find({ entityType: 'Customer', entityId: customerId }, { sort: { _id: 1 } })
        .toArray();
      return {
        status: customer?.['status'] as unknown,
        activityVersion: customer?.['activityVersion'] as unknown,
        audits: audits.map((entry) => entry['action'] as unknown),
      };
    }

    if (command.command === 'account-state') {
      const customerId = new Types.ObjectId(command.customerId);
      const accounts = await raw('accounts')
        .find({ customerId }, { sort: { _id: 1 } })
        .toArray();
      const audits = await raw('auditLogs')
        .find(
          { entityType: 'Account', entityId: { $in: accounts.map((account) => account._id) } },
          { sort: { _id: 1 } },
        )
        .toArray();
      return {
        accounts: accounts.map((account) => ({
          accountNumber: account['accountNumber'] as unknown,
          accountType: account['accountType'] as unknown,
          status: account['status'] as unknown,
          balanceMinor: String(account['balanceMinor']),
        })),
        audits: audits.map((entry) => entry['action'] as unknown),
      };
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
      const created = employeeDocument({
        employeeNumber: businessNumber('EMP', suffix),
        firstName: command.firstName,
        lastName: command.lastName,
        email: command.email,
        passwordHash: pending ? null : await passwords.hash(command.password),
        activatedAt: pending ? null : new Date('2026-01-15T10:00:00.000Z'),
        status: command.state === 'inactive' ? 'inactive' : 'active',
        roleId: storedId(role._id),
      });
      await raw('employees').insertOne(created);
      // Stage 09: the ID lets fixture transactions name this employee as the performer.
      return { roleName: String(role['name']), id: created._id.toHexString() };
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
