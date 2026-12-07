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
import { DemoDataError, type SeedTimeline, seedDemoData } from '../seeds/demo-data.js';
import { seedReferenceData } from '../seeds/reference-data.js';
import { runTransactionWithIdentifier } from '../shared/identifiers.js';
import type { Logger } from '../shared/logger.js';
import { duplicateKeyFields } from '../shared/database-errors.js';
import { AppError } from '../shared/errors.js';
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
  try {
    return await createPersona(persona, auth);
  } catch (error) {
    // Another instance (a deploy overlap) created it first: that is the desired state.
    if (duplicateKeyFields(error) !== undefined) return false;
    throw error;
  }
}

async function createPersona(persona: DemoPersona, auth: AuthDependencies): Promise<boolean> {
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

/** How many days of history the synthetic ledger covers. */
export const HISTORY_DAYS = 30;

/**
 * A clock for seeding that starts `days` ago and is moved forward by the seeds, one
 * ledger operation at a time, ending at the real clock. Each call is a millisecond later
 * than the last, so records keep a strict order; it never passes the real clock.
 */
export function createHistoryClock(real: () => Date, days: number = HISTORY_DAYS): SeedTimeline {
  const end = real().getTime();
  const start = end - days * 86_400_000;
  let base = start;
  let ticks = 0;
  return {
    now: () => {
      ticks += 1;
      return new Date(Math.min(base + ticks, real().getTime()));
    },
    at: (progress) => {
      base = Math.max(base, start + Math.min(Math.max(progress, 0), 1) * (end - start));
      ticks = 0;
    },
  };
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
  const timeline = createHistoryClock(auth.now);
  await seedDemoData({ now: auth.now, timeline, range: [0, 0.5] });
  await seedDemoExtras({ now: auth.now, timeline, range: [0.5, 1] });
  const customers = await CustomerModel.countDocuments();
  logger.info('demo database ready', { personasCreated, customers });
  return { personasCreated, customers };
}

/**
 * Seeds, and when visitors' changes no longer let the seed complete (a renamed customer, a
 * reopened one), empties the collections and seeds once more: the demo must always start
 * again. Other failures, a lost connection for example, delete nothing. The caller checked
 * the target.
 */
export async function seedOrRebuildDemoDatabase(
  db: NonNullable<Connection['db']>,
  auth: AuthDependencies,
  logger: Logger,
): Promise<BootstrapSummary> {
  try {
    return await seedDemoDatabase(auth, logger);
  } catch (error) {
    if (!(error instanceof DemoDataError || error instanceof AppError)) throw error;
    logger.warn('demo data no longer matches the seed; rebuilding', { reason: error.name });
    await emptyDemoCollections(db);
    return seedDemoDatabase(auth, logger);
  }
}

export async function bootstrapDemoDatabase(
  config: DatabaseConfig,
  auth: AuthDependencies,
  logger: Logger,
): Promise<BootstrapSummary> {
  assertDemoTarget(config, odm.connection);
  await initializeSchema(odm.connection);
  const db = odm.connection.db;
  if (db === undefined) throw new DemoTargetError('no database connection');
  return seedOrRebuildDemoDatabase(db, auth, logger);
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
  // Sessions go first, so no new request is authenticated. The second pass removes what a
  // request already in flight wrote while the first pass was running.
  for (let pass = 0; pass < 2; pass += 1) {
    for (const name of RESETTABLE) {
      if (existing.has(name)) await db.collection(name).deleteMany({});
    }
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
      // The age of a seed is the age of its first employee: seeded customers and ledger
      // rows are back-dated on purpose (createHistoryClock), employees never are.
      const seeded = await EmployeeModel.findOne({}, { createdAt: 1 })
        .sort({ createdAt: 1, _id: 1 })
        .lean();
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
