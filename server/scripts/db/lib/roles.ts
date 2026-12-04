/** Database roles with the least privileges each user needs. */
import {
  DATABASE_TARGETS,
  type DatabaseEnvironment,
} from '../../../src/config/database-targets.js';

const READ = ['find'];
const APPEND = ['find', 'insert'];
const WRITE = ['find', 'insert', 'update'];

/**
 * The running application. It cannot create, change, or drop collections or indexes,
 * cannot bypass validation, cannot change or delete ledger and audit records, and
 * cannot write the permission catalog.
 */
export const APP_COLLECTION_ACTIONS: Readonly<Record<string, readonly string[]>> = {
  customers: WRITE,
  accounts: WRITE,
  transactions: APPEND,
  // Registered, then updated once from pending to a terminal state; never removed.
  financialOperations: WRITE,
  employees: WRITE,
  roles: [...WRITE, 'remove'],
  permissions: READ,
  sessions: WRITE,
  auditLogs: APPEND,
  settings: ['find', 'update'],
};

const SEEDED_COLLECTIONS = ['permissions', 'roles', 'settings'];

export interface RoleDefinition {
  readonly privileges: {
    resource: { db: string; collection: string };
    actions: string[];
  }[];
  readonly roles: { role: string; db: string }[];
}

export function appRole(database: string): RoleDefinition {
  return {
    privileges: [
      ...Object.entries(APP_COLLECTION_ACTIONS).map(([collection, actions]) => ({
        resource: { db: database, collection },
        actions: [...actions],
      })),
      // For the read-only schema check at startup.
      {
        resource: { db: database, collection: '' },
        actions: ['listCollections', 'listIndexes'],
      },
    ],
    roles: [],
  };
}

/**
 * Maintenance (initialization and seed). In development it has no remove or drop action
 * and writes documents only to the seeded collections. Schema maintenance still needs
 * `collMod` and `createIndex`, with which this user could weaken a validator or add a
 * deleting TTL index, so it is a trusted account. The disposable test database also
 * allows dropping and bypassing validation, which the tests need.
 */
export function ownerRole(target: DatabaseEnvironment): RoleDefinition {
  const { database } = DATABASE_TARGETS[target];
  if (target === 'test') {
    return {
      privileges: [],
      roles: [
        { role: 'readWrite', db: database },
        { role: 'dbAdmin', db: database },
      ],
    };
  }
  return {
    privileges: [
      {
        resource: { db: database, collection: '' },
        actions: [
          ...READ,
          'createCollection',
          'createIndex',
          'collMod',
          'listCollections',
          'listIndexes',
        ],
      },
      ...SEEDED_COLLECTIONS.map((collection) => ({
        resource: { db: database, collection },
        actions: ['insert', 'update'],
      })),
    ],
    roles: [],
  };
}
