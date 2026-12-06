/**
 * Prepares and maintains the hosted demo database (docs/demo/DEMO_ARCHITECTURE.md). It
 * runs only with the demo profile and only against a database whose name ends in
 * `_demo` on a hosted cluster, whatever `NODE_ENV` says. Everything is idempotent.
 */
import { randomBytes } from 'node:crypto';
import type { Connection } from 'mongoose';
import { DEMO_DATABASE_SUFFIX, type DatabaseConfig } from '../config/database-env.js';
import { initializeSchema } from '../database/schema.js';
import { writeAudit } from '../modules/audit-logs/audit-writer.js';
import type { AuthDependencies } from '../modules/auth/dependencies.js';
import { EmployeeModel } from '../modules/employees/employee.model.js';
import { takeAdministrationGuard, touchRole } from '../modules/roles/role.coordination.js';
import { RoleModel } from '../modules/roles/role.model.js';
import { CustomerModel } from '../modules/customers/customer.model.js';
import { seedDemoData } from '../seeds/demo-data.js';
import { seedReferenceData } from '../seeds/reference-data.js';
import { runTransactionWithIdentifier } from '../shared/identifiers.js';
import type { Logger } from '../shared/logger.js';
import { odm } from '../shared/odm.js';
import { seedDemoExtras } from './dataset.js';
import { DEMO_PERSONAS, type DemoPersona } from './personas.js';

export class DemoTargetError extends Error {
  override readonly name = 'DemoTargetError';
}

/** Every destructive step passes through this check. */
export function assertDemoTarget(
  config: Pick<DatabaseConfig, 'database' | 'srv'>,
  connection: Connection,
): void {
  if (config.srv !== true) throw new DemoTargetError('the demo database must be a hosted cluster');
  if (!config.database.endsWith(DEMO_DATABASE_SUFFIX)) {
    throw new DemoTargetError('the database name does not end in _demo');
  }
  if (connection.db?.databaseName !== config.database) {
    throw new DemoTargetError('the connection does not use the configured database');
  }
}

async function ensurePersona(persona: DemoPersona, auth: AuthDependencies): Promise<boolean> {
  if ((await EmployeeModel.exists({ email: persona.email })) !== null) return false;
  // The plain value is never stored, shown, or returned: nobody can sign in with it.
  const passwordHash = await auth.passwords.hash(randomBytes(32).toString('base64url'));
  return runTransactionWithIdentifier(odm.connection, 'EMP', async (session, employeeNumber) => {
    const role = await RoleModel.findOne({ name: persona.roleName }).session(session).lean();
    if (role === null) throw new DemoTargetError(`role "${persona.roleName}" is missing`);
    await takeAdministrationGuard(session);
    if (!(await touchRole(role._id, session))) throw new DemoTargetError('role changed');
    const at = auth.now();
    const employee = new EmployeeModel({
      employeeNumber,
      firstName: persona.firstName,
      lastName: persona.lastName,
      email: persona.email,
      phone: persona.phone,
      passwordHash,
      roleId: role._id,
      status: 'active',
      activatedAt: at,
      passwordChangedAt: at,
    });
    await employee.save({ session });
    await writeAudit(
      {
        action: 'employee.created',
        actorId: null,
        entityId: employee._id,
        requestId: 'demo-bootstrap',
        changes: {
          firstName: { to: employee.firstName },
          lastName: { to: employee.lastName },
          status: { to: employee.status },
          roleId: { to: role._id },
          email: { to: employee.email },
          phone: { to: employee.phone },
        },
      },
      session,
    );
    return true;
  });
}

export interface BootstrapSummary {
  readonly personasCreated: number;
  readonly customers: number;
}

/** Reference data, personas, and the synthetic ledger; the target was already checked. */
export async function seedDemoDatabase(
  auth: AuthDependencies,
  logger: Logger,
): Promise<BootstrapSummary> {
  await seedReferenceData();
  let personasCreated = 0;
  for (const persona of DEMO_PERSONAS) {
    if (await ensurePersona(persona, auth)) personasCreated += 1;
  }
  await seedDemoData({ now: auth.now });
  await seedDemoExtras({ now: auth.now });
  const customers = await CustomerModel.countDocuments();
  logger.info('demo database ready', { personasCreated, customers });
  return { personasCreated, customers };
}

export async function bootstrapDemoDatabase(
  config: DatabaseConfig,
  auth: AuthDependencies,
  logger: Logger,
): Promise<BootstrapSummary> {
  assertDemoTarget(config, odm.connection);
  await initializeSchema(odm.connection);
  return seedDemoDatabase(auth, logger);
}

/** The collections a reset empties: everything the application writes. */
const RESETTABLE = [
  'sessions',
  'auditLogs',
  'financialOperations',
  'transactions',
  'accounts',
  'customers',
  'employees',
  'roles',
  'permissions',
  'settings',
] as const;

/** Deletes the documents of every application collection. The caller checked the target. */
export async function emptyDemoCollections(db: NonNullable<Connection['db']>): Promise<void> {
  const existing = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray()).map((entry) => entry.name),
  );
  for (const name of RESETTABLE) {
    if (existing.has(name)) await db.collection(name).deleteMany({});
  }
}

/**
 * Empties the demo database and seeds it again. Visitors lose their sessions and their
 * changes. The target check runs first; there is no parameter that names a database.
 */
export async function resetDemoDatabase(
  config: DatabaseConfig,
  auth: AuthDependencies,
  logger: Logger,
): Promise<BootstrapSummary> {
  assertDemoTarget(config, odm.connection);
  const db = odm.connection.db;
  if (db === undefined) throw new DemoTargetError('no database connection');
  await emptyDemoCollections(db);
  logger.warn('demo database emptied; seeding again', {});
  return bootstrapDemoDatabase(config, auth, logger);
}

export interface MaintenanceOptions {
  readonly config: DatabaseConfig;
  readonly auth: AuthDependencies;
  readonly logger: Logger;
  /** Reset when the seed is older than this. */
  readonly maxAgeMs?: number;
  /** Reset early when visitors have created this many transactions or more. */
  readonly maxTransactions?: number;
  readonly intervalMs?: number;
}

const FIRST_DEMO_NATIONAL_ID = '990000001';

/** Starts the periodic check. The timer never keeps the process alive. */
export function startDemoMaintenance({
  config,
  auth,
  logger,
  maxAgeMs = 6 * 60 * 60 * 1000,
  maxTransactions = 1_500,
  intervalMs = 10 * 60 * 1000,
}: MaintenanceOptions): () => void {
  let running = false;
  const check = async () => {
    if (running) return;
    running = true;
    try {
      const seeded = await CustomerModel.findOne(
        { nationalId: FIRST_DEMO_NATIONAL_ID },
        { createdAt: 1 },
      ).lean();
      const transactions = await odm.connection.collection('transactions').estimatedDocumentCount();
      const stale = seeded === null || auth.now().getTime() - seeded.createdAt.getTime() > maxAgeMs;
      if (stale || transactions > maxTransactions) {
        logger.warn('scheduled demo reset', { stale, transactions });
        await resetDemoDatabase(config, auth, logger);
      }
    } catch (error) {
      logger.error('demo maintenance failed', {
        reason: error instanceof Error ? error.name : 'unknown',
      });
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void check(), intervalMs);
  timer.unref();
  return () => {
    clearInterval(timer);
  };
}
