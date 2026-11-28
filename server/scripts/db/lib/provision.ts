/**
 * Idempotent initialization of the replica set, administrator, roles, and users.
 * Existing passwords are never replaced.
 */
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  APP_ROLE_NAME,
  DATABASE_TARGETS,
  LOOPBACK_HOST,
  REPLICA_SET_NAME,
} from '../../../src/config/database-targets.js';
import type { CredentialKind } from '../../../src/config/local-files.js';
import { describeDatabaseError } from '../../../src/shared/database-errors.js';
import { inspectInstance } from './instance.js';
import { type InstanceLayout, isExternalInstance } from './layout.js';
import { adminClient, anonymousClient, withConnection } from './mongo.js';
import { appRole, ownerRole, type RoleDefinition } from './roles.js';
import { readAdmin, readCredentials } from './secrets.js';

type Client = ReturnType<typeof adminClient>;
type Database = ReturnType<Client['db']>;

const AUTHENTICATION_FAILED = 18;
const ALREADY_INITIALIZED = 23;
const PRIMARY_TIMEOUT_MS = 60_000;

async function initiate(client: Client, layout: InstanceLayout): Promise<boolean> {
  try {
    await client.db('admin').command({
      replSetInitiate: {
        _id: REPLICA_SET_NAME,
        members: [{ _id: 0, host: `${LOOPBACK_HOST}:${String(layout.port)}` }],
      },
    });
    return true;
  } catch (error) {
    if (describeDatabaseError(error).code === ALREADY_INITIALIZED) return false;
    throw error;
  }
}

async function waitForPrimary(client: Client, layout: InstanceLayout): Promise<void> {
  const deadline = Date.now() + PRIMARY_TIMEOUT_MS;
  for (;;) {
    const hello = await client.db('admin').command({ hello: 1 });
    if (hello['isWritablePrimary'] === true) {
      const me = `${LOOPBACK_HOST}:${String(layout.port)}`;
      if (hello['setName'] !== REPLICA_SET_NAME || hello['me'] !== me) {
        throw new Error('The instance belongs to a different replica set. Nothing was changed.');
      }
      return;
    }
    if (Date.now() > deadline) throw new Error('The replica set did not elect a primary.');
    await sleep(500);
  }
}

/** Creates the replica set and the first user through the localhost exception. */
async function bootstrapAdministrator(layout: InstanceLayout): Promise<string[]> {
  const client = anonymousClient(layout);
  try {
    await client.connect();
    const initiated = await initiate(client, layout);
    await waitForPrimary(client, layout);
    const { username, password } = readAdmin(layout);
    await client.db('admin').command({
      createUser: username,
      pwd: password,
      roles: [
        { role: 'userAdminAnyDatabase', db: 'admin' },
        { role: 'clusterAdmin', db: 'admin' },
      ],
    });
    return [...(initiated ? ['replica set initiated'] : []), 'administrator created'];
  } catch (error) {
    const { codeName, code } = describeDatabaseError(error);
    throw new Error(
      `First-time initialization failed (${codeName ?? String(code)}). If users already ` +
        'exist, the stored administrator credentials do not match this data directory.',
      { cause: error },
    );
  } finally {
    await client.close();
  }
}

async function ensureRole(db: Database, name: string, definition: RoleDefinition): Promise<string> {
  const found = await db.command({ rolesInfo: name });
  const exists = Array.isArray(found['roles']) && found['roles'].length > 0;
  await db.command({ [exists ? 'updateRole' : 'createRole']: name, ...definition });
  return `role ${name} ${exists ? 'verified' : 'created'}`;
}

async function ensureUser(layout: InstanceLayout, db: Database, kind: CredentialKind) {
  const credentials = readCredentials(layout, kind);
  const target = DATABASE_TARGETS[layout.target];
  const role = kind === 'app' ? APP_ROLE_NAME : target.ownerRole;
  const roles = [{ role, db: target.database }];
  const found = await db.command({ usersInfo: credentials.username });
  const exists = Array.isArray(found['users']) && found['users'].length > 0;

  if (!exists) {
    await db.command({
      createUser: credentials.username,
      pwd: credentials.password,
      roles,
    });
    return `user ${credentials.username} created`;
  }
  await db.command({ updateUser: credentials.username, roles });
  // Proves the stored password still matches; it is never overwritten.
  await withConnection(credentials, () => Promise.resolve());
  return `user ${credentials.username} verified`;
}

export async function provisionInstance(layout: InstanceLayout): Promise<string[]> {
  // Nothing is written to a server that has not proved to be this project's instance.
  if (!isExternalInstance(process.env)) {
    const { state } = await inspectInstance(layout);
    if (state !== 'running' && state !== 'unprovisioned') {
      throw new Error(
        `The server on port ${String(layout.port)} is not verified as this instance (${state}). Nothing was changed.`,
      );
    }
  }

  const steps: string[] = [];
  const probe = adminClient(layout);
  try {
    await probe.connect();
    await probe.db('admin').command({ ping: 1 });
  } catch (error) {
    if (describeDatabaseError(error).code !== AUTHENTICATION_FAILED) throw error;
    steps.push(...(await bootstrapAdministrator(layout)));
  } finally {
    await probe.close();
  }

  const client = adminClient(layout);
  try {
    await client.connect();
    const hello = await client.db('admin').command({ hello: 1 });
    if (hello['setName'] === undefined && (await initiate(client, layout))) {
      steps.push('replica set initiated');
    }
    await waitForPrimary(client, layout);

    const target = DATABASE_TARGETS[layout.target];
    const db = client.db(target.database);
    steps.push(await ensureRole(db, target.ownerRole, ownerRole(layout.target)));
    steps.push(await ensureRole(db, APP_ROLE_NAME, appRole(target.database)));
    steps.push(await ensureUser(layout, db, 'owner'));
    steps.push(await ensureUser(layout, db, 'app'));
    if (!isExternalInstance(process.env)) writeFileSync(layout.provisionedFile, '');
    return steps;
  } finally {
    await client.close();
  }
}
