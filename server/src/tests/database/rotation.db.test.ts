/**
 * Credential and key file rotation on a throwaway instance of its own, in a temporary
 * folder. The development database and the shared test instance are never touched.
 * Skipped where this tooling does not run the server itself (CI uses a service).
 */
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { initialize } from '../../../scripts/db/lib/commands.js';
import {
  isRecordedInstance,
  recordedPid,
  startInstance,
  stopInstance,
} from '../../../scripts/db/lib/instance.js';
import {
  type InstanceLayout,
  instanceLayout,
  isExternalInstance,
} from '../../../scripts/db/lib/layout.js';
import { adminClient, directClient, withConnection } from '../../../scripts/db/lib/mongo.js';
import { provisionInstance } from '../../../scripts/db/lib/provision.js';
import { rotateInstance } from '../../../scripts/db/lib/rotate.js';
import {
  readAdmin,
  previousPath,
  readCredentials,
  secretFile,
  type SecretKind,
  stagedPath,
  stageSecret,
} from '../../../scripts/db/lib/secrets.js';
import { DATABASE_TARGETS } from '../../config/database-targets.js';

const PORT = 27_219;
// A missing local `mongod` is a failure, not a reason to skip.
const unavailable = isExternalInstance(process.env);
const KINDS: readonly SecretKind[] = ['admin', 'app', 'owner', 'keyfile'];
const MARKER = 'rotation-marker';

describe.skipIf(unavailable)('local credential rotation', () => {
  let home = '';
  let layout: InstanceLayout;

  // Values stay inside the test; assertions compare names and booleans only, so that a
  // failure cannot print a secret.
  const snapshot = () =>
    new Map(KINDS.map((kind) => [kind, readFileSync(secretFile(layout, kind), 'utf8')]));
  const changed = (before: Map<SecretKind, string>) => {
    const after = snapshot();
    return KINDS.filter((kind) => before.get(kind) !== after.get(kind));
  };
  const leftovers = () => KINDS.filter((kind) => existsSync(stagedPath(secretFile(layout, kind))));

  const succeeds = (attempt: Promise<unknown>) =>
    attempt.then(
      () => true,
      () => false,
    );

  async function adminAccepted(admin = readAdmin(layout)): Promise<boolean> {
    const client = directClient(layout, admin);
    try {
      return await succeeds(client.connect().then(() => client.db('admin').command({ ping: 1 })));
    } finally {
      await client.close();
    }
  }

  const userAccepted = (config: ReturnType<typeof readCredentials>) =>
    succeeds(withConnection(config, () => Promise.resolve()));

  const currentAccepted = async () => [
    await adminAccepted(),
    await userAccepted(readCredentials(layout, 'app')),
    await userAccepted(readCredentials(layout, 'owner')),
  ];

  const markerCount = () =>
    withConnection(readCredentials(layout, 'owner'), (connection) =>
      connection.collection<{ _id: string }>('customers').countDocuments({ _id: MARKER }),
    );

  beforeAll(async () => {
    home = mkdtempSync(path.join(tmpdir(), 'bankmanager-rotation-'));
    layout = instanceLayout(
      { BANKMANAGER_DB_HOME: home, BANKMANAGER_TEST_DB_PORT: String(PORT) },
      'test',
    );
    await startInstance(layout);
    await provisionInstance(layout);
    await initialize(layout);
    // The owner of the disposable test database may bypass validation.
    await withConnection(readCredentials(layout, 'owner'), (connection) =>
      connection
        .collection<{ _id: string }>('customers')
        .insertOne({ _id: MARKER }, { bypassDocumentValidation: true }),
    );
  }, 180_000);

  afterAll(async () => {
    if (home === '') return;
    try {
      await stopInstance(layout);
    } catch (error) {
      // A failed test can leave credentials out of step. Only the process that proves
      // to run this temporary configuration is ended.
      const pid = recordedPid(layout);
      if (pid !== undefined && isRecordedInstance(layout, pid)) process.kill(pid);
      throw error;
    } finally {
      rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    }
  }, 120_000);

  it('replaces every secret, keeps the data, and refuses the old passwords', async () => {
    const before = snapshot();
    const oldAdmin = readAdmin(layout);
    const oldApp = readCredentials(layout, 'app');
    const oldOwner = readCredentials(layout, 'owner');

    const steps = await rotateInstance(layout);

    expect(steps).toHaveLength(4);
    expect(changed(before)).toStrictEqual(KINDS);
    expect(leftovers()).toStrictEqual([]);
    expect(await currentAccepted()).toStrictEqual([true, true, true]);
    expect([
      await adminAccepted(oldAdmin),
      await userAccepted(oldApp),
      await userAccepted(oldOwner),
    ]).toStrictEqual([false, false, false]);
    expect(await markerCount()).toBe(1);
    expect(readCredentials(layout, 'app').username).toBe(DATABASE_TARGETS.test.appUser);
  }, 180_000);

  it('resumes after changes that were applied but not saved', async () => {
    // The state left by an interruption right after the database accepted new passwords.
    stageSecret(layout, 'app');
    stageSecret(layout, 'admin');
    const app = readCredentials(layout, 'app', stagedPath(layout.appFile));
    const admin = readAdmin(layout, stagedPath(layout.adminFile));
    const client = adminClient(layout);
    try {
      await client.connect();
      await client
        .db(DATABASE_TARGETS.test.database)
        .command({ updateUser: app.username, pwd: app.password });
      await client.db('admin').command({ updateUser: admin.username, pwd: admin.password });
    } finally {
      await client.close();
    }

    await rotateInstance(layout);

    expect(leftovers()).toStrictEqual([]);
    // The staged values are the ones adopted, not newly generated ones.
    expect(readCredentials(layout, 'app').password === app.password).toBe(true);
    expect(await currentAccepted()).toStrictEqual([true, true, true]);
    expect(await markerCount()).toBe(1);
  }, 180_000);

  it('works on a stopped instance and leaves it stopped', async () => {
    await stopInstance(layout);
    const before = snapshot();

    await rotateInstance(layout);

    expect(changed(before)).toStrictEqual(KINDS);
    expect(await startInstance(layout)).toBe('started');
    expect(await currentAccepted()).toStrictEqual([true, true, true]);
    expect(await markerCount()).toBe(1);
  }, 180_000);

  it('puts the old key back after an interrupted key step', async () => {
    // The state left by a run killed after the new key was in place but unproven.
    await stopInstance(layout);
    const working = readFileSync(layout.keyFile, 'utf8');
    copyFileSync(layout.keyFile, previousPath(layout.keyFile));
    writeFileSync(layout.keyFile, 'not a key file\n');

    await rotateInstance(layout);

    expect(existsSync(previousPath(layout.keyFile))).toBe(false);
    expect(readFileSync(layout.keyFile, 'utf8') === working).toBe(false);
    await startInstance(layout);
    expect(await currentAccepted()).toStrictEqual([true, true, true]);
    expect(await markerCount()).toBe(1);
  }, 180_000);

  it('refuses to run beside another rotation and changes nothing', async () => {
    const lockFile = path.join(layout.directory, 'rotate.lock');
    writeFileSync(lockFile, '', { flag: 'wx' });
    const before = snapshot();
    try {
      await expect(rotateInstance(layout)).rejects.toThrow('running or was interrupted');
      expect(changed(before)).toStrictEqual([]);
      expect(existsSync(lockFile)).toBe(true);
    } finally {
      rmSync(lockFile, { force: true });
    }
  });

  it('refuses a folder that holds no provisioned instance', async () => {
    const empty = instanceLayout(
      { BANKMANAGER_DB_HOME: path.join(home, 'absent'), BANKMANAGER_TEST_DB_PORT: '27220' },
      'test',
    );

    await expect(rotateInstance(empty)).rejects.toThrow('not a provisioned instance');
    expect(existsSync(empty.secretsDirectory)).toBe(false);
  });
});
