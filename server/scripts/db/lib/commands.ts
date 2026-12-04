import { DATABASE_TARGETS } from '../../../src/config/database-targets.js';
import { findSchemaProblems, initializeSchema, listIndexes } from '../../../src/database/schema.js';
import { COLLECTIONS } from '../../../src/database/collections.js';
import { parsePasswordEnv } from '../../../src/config/auth-env.js';
import {
  readAdministratorCredentials,
  seedDevelopmentAdministrator,
} from '../../../src/seeds/administrator.js';
import { seedDemoData } from '../../../src/seeds/demo-data.js';
import {
  assertAdministratorSeedTarget,
  assertSeedConfiguration,
  assertSeedTarget,
} from '../../../src/seeds/seed-guard.js';
import { seedReferenceData } from '../../../src/seeds/reference-data.js';
import { describeDatabaseError } from '../../../src/shared/database-errors.js';
import type { InstanceLayout } from './layout.js';
import { adminClient, anonymousClient, withConnection, withModelConnection } from './mongo.js';
import { readCredentials } from './secrets.js';

export function initialize(layout: InstanceLayout) {
  return withConnection(readCredentials(layout, 'owner'), async (connection) => {
    const result = await initializeSchema(connection);
    const problems = await findSchemaProblems(connection);
    if (problems.length > 0) {
      throw new Error(`The schema still differs: ${problems.join('; ')}`);
    }
    return result;
  });
}

function assertSeedMode(layout: InstanceLayout, nodeEnv: string | undefined): void {
  if (nodeEnv !== layout.target) {
    throw new Error(
      `Seeding the ${layout.target} database requires NODE_ENV=${layout.target} (set it in .env or the environment).`,
    );
  }
}

export function seed(layout: InstanceLayout, nodeEnv: string | undefined) {
  assertSeedMode(layout, nodeEnv);
  const config = readCredentials(layout, 'owner');
  assertSeedConfiguration(nodeEnv, config);
  return withModelConnection(config, async (connection) => {
    await assertSeedTarget(nodeEnv, config, connection);
    return seedReferenceData();
  });
}

/**
 * The development administrator (OI-18, S4-14), as the application database user.
 * `credentials` holds the two seed variables as the caller's own process received them.
 */
export function seedAdministrator(
  layout: InstanceLayout,
  env: Readonly<Record<string, string | undefined>>,
  credentials: Readonly<Record<string, string | undefined>>,
) {
  const nodeEnv = env['NODE_ENV'];
  assertSeedMode(layout, nodeEnv);
  const config = readCredentials(layout, 'app');
  assertSeedConfiguration(nodeEnv, config);
  const options = {
    nodeEnv,
    config,
    credentials: readAdministratorCredentials(credentials),
    ...parsePasswordEnv(env, layout.target),
  };
  return withModelConnection(config, () => seedDevelopmentAdministrator(options));
}

/** The value that confirms demo data for the development database (FD-06). */
export const DEMO_DATA_CONFIRMATION = 'add-synthetic-data';

/**
 * Ledger-based synthetic demo data (08 §8, FD-06), as the application user, through the
 * application's services. The development database needs the owner's separate approval,
 * expressed as SEED_DEMO_DATA_CONFIRM=add-synthetic-data in the caller's environment.
 */
export function seedDemo(
  layout: InstanceLayout,
  env: Readonly<Record<string, string | undefined>>,
) {
  const nodeEnv = env['NODE_ENV'];
  assertSeedMode(layout, nodeEnv);
  if (layout.target === 'development' && env['SEED_DEMO_DATA_CONFIRM'] !== DEMO_DATA_CONFIRMATION) {
    throw new Error(
      `Demo data for the development database needs SEED_DEMO_DATA_CONFIRM=${DEMO_DATA_CONFIRMATION} (owner approval, FD-06).`,
    );
  }
  const config = readCredentials(layout, 'app');
  assertSeedConfiguration(nodeEnv, config);
  return withModelConnection(config, async (connection) => {
    await assertAdministratorSeedTarget(nodeEnv, config, connection);
    return seedDemoData({ now: () => new Date() });
  });
}

interface CommandLineOptions {
  readonly parsed?: {
    readonly net?: { readonly bindIp?: unknown; readonly port?: unknown };
    readonly security?: { readonly authorization?: unknown };
    readonly storage?: { readonly wiredTiger?: unknown };
  };
}

/** Evidence about the running instance. Reads only; prints no credential. */
export async function verify(layout: InstanceLayout) {
  const admin = adminClient(layout);
  let server: Record<string, unknown>;
  try {
    await admin.connect();
    const db = admin.db('admin');
    const hello = await db.command({ hello: 1 });
    const build = await db.command({ buildInfo: 1 });
    const options = (await db.command({ getCmdLineOpts: 1 })) as CommandLineOptions;
    const users = await db.command({ usersInfo: { forAllDBs: true } }).catch(() => undefined);
    server = {
      version: build['version'],
      replicaSet: hello['setName'],
      writablePrimary: hello['isWritablePrimary'],
      member: hello['me'],
      bindIp: options.parsed?.net?.bindIp,
      port: options.parsed?.net?.port,
      authorization: options.parsed?.security?.authorization,
      wiredTiger: options.parsed?.storage?.wiredTiger,
      users: Array.isArray(users?.['users'])
        ? (users['users'] as { user: string; db: string; roles: unknown }[]).map(
            ({ user, db: database, roles }) => ({ user, db: database, roles }),
          )
        : 'not listed',
    };
  } finally {
    await admin.close();
  }

  const anonymous = anonymousClient(layout);
  let unauthenticatedRead: string;
  try {
    await anonymous.connect();
    await anonymous.db(DATABASE_TARGETS[layout.target].database).collection('roles').findOne();
    unauthenticatedRead = 'ALLOWED';
  } catch (error) {
    unauthenticatedRead = `refused (${describeDatabaseError(error).codeName ?? 'error'})`;
  } finally {
    await anonymous.close();
  }

  const database = await withConnection(readCredentials(layout, 'owner'), async (connection) => {
    const db = connection.db;
    if (db === undefined) throw new Error('The database connection is not open.');
    const found = await db.listCollections({}, { nameOnly: false }).toArray();
    const collections = [];
    for (const { name } of COLLECTIONS) {
      const info = found.find((entry) => entry.name === name);
      collections.push({
        name,
        exists: info !== undefined,
        validator: info !== undefined && 'options' in info && 'validator' in (info.options ?? {}),
        documents: info === undefined ? 0 : await db.collection(name).countDocuments(),
        indexes: info === undefined ? [] : await listIndexes(connection, name),
      });
    }
    return {
      database: db.databaseName,
      collectionNames: found.map((entry) => entry.name).sort(),
      schemaProblems: await findSchemaProblems(connection),
      collections,
      rolePermissionTotals: await db
        .collection('roles')
        .aggregate([
          { $project: { _id: 0, name: 1, permissions: { $size: '$permissionIds' } } },
          { $sort: { name: 1 } },
        ])
        .toArray(),
    };
  });

  return { server, unauthenticatedRead, ...database };
}
