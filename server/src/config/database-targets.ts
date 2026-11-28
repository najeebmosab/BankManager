/**
 * The local databases this project may use (ADR-011). Development and test run on
 * separate MongoDB instances, with separate data directories, users, and credentials.
 * Names and ports here are not secrets.
 */
export const LOOPBACK_HOST = '127.0.0.1';
export const REPLICA_SET_NAME = 'rs0';

export const DATABASE_TARGETS = {
  development: {
    database: 'bankmanager_dev',
    defaultPort: 27_117,
    ownerUser: 'bankmanager_dev_owner',
    appUser: 'bankmanager_dev_app',
    ownerRole: 'bankmanagerDevelopmentOwner',
  },
  test: {
    database: 'bankmanager_test',
    defaultPort: 27_118,
    ownerUser: 'bankmanager_test_owner',
    appUser: 'bankmanager_test_app',
    /** Doubles as the marker that proves a database is the disposable test one. */
    ownerRole: 'bankmanagerTestOwner',
  },
} as const;

export type DatabaseEnvironment = keyof typeof DATABASE_TARGETS;

/** The least-privilege role of the running application. */
export const APP_ROLE_NAME = 'bankmanagerApp';
