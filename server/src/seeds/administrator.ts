/**
 * The development administrator (OI-18, S4-14, D3): one activated employee holding the
 * protected role, created once, with credentials the owner supplies. It never changes an
 * existing employee or password, and it refuses a second holder under another email.
 * Neither the email nor the password is returned, logged, or named in an error.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { AuthConfig } from '../config/auth-env.js';
import type { DatabaseConfig } from '../config/database-env.js';
import { writeAudit } from '../modules/audit-logs/audit-writer.js';
import { createBlocklistSource } from '../modules/auth/blocklist.js';
import { checkPassword, PASSWORD_REFUSAL_MESSAGES } from '../modules/auth/password-policy.js';
import { createPasswordService } from '../modules/auth/password.service.js';
import { EmployeeModel } from '../modules/employees/employee.model.js';
import { SYSTEM_ADMINISTRATOR_KEY } from '../modules/roles/default-roles.js';
import { takeAdministrationGuard, touchRole } from '../modules/roles/role.coordination.js';
import { RoleModel } from '../modules/roles/role.model.js';
import { SETTINGS_ID, SettingsModel } from '../modules/settings/settings.model.js';
import { duplicateKeyFields } from '../shared/database-errors.js';
import { AppError } from '../shared/errors.js';
import { runTransactionWithIdentifier } from '../shared/identifiers.js';
import { EMAIL_MAX_LENGTH, emailBson } from '../shared/model-support.js';
import { odm } from '../shared/odm.js';
import { assertAdministratorSeedTarget, SeedTargetError } from './seed-guard.js';

/** The fixed synthetic profile of S4-14. */
export const SEED_ADMINISTRATOR_PROFILE = {
  firstName: 'Development',
  lastName: 'Administrator',
  phone: '+972500000000',
} as const;

export type AdministratorSeedFailure =
  | 'MISSING_CREDENTIALS'
  | 'INVALID_EMAIL'
  | 'PASSWORD_REFUSED'
  | 'BLOCKLIST_UNAVAILABLE'
  | 'REFERENCE_DATA_MISSING'
  | 'EMAIL_CONFLICT'
  | 'ADMINISTRATOR_EXISTS';

export class AdministratorSeedError extends Error {
  override readonly name = 'AdministratorSeedError';

  constructor(
    readonly code: AdministratorSeedFailure,
    message: string,
  ) {
    super(message);
  }
}

export interface AdministratorCredentials {
  readonly email: string;
  readonly password: string;
}

const email = z.email();
const STORABLE_EMAIL = new RegExp(emailBson.pattern);

/** Both values are required; there is no default for either. The password is verbatim. */
export function readAdministratorCredentials(
  source: Readonly<Record<string, string | undefined>>,
): AdministratorCredentials {
  const address = source['SEED_ADMIN_EMAIL']?.trim().toLowerCase() ?? '';
  const password = source['SEED_ADMIN_PASSWORD'] ?? '';
  if (address === '' || password === '') {
    throw new AdministratorSeedError(
      'MISSING_CREDENTIALS',
      'Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in your own terminal. There is no default.',
    );
  }
  // Checked here, because a database or model error could repeat the value.
  if (
    address.length > EMAIL_MAX_LENGTH ||
    !email.safeParse(address).success ||
    !STORABLE_EMAIL.test(address)
  ) {
    throw new AdministratorSeedError('INVALID_EMAIL', 'SEED_ADMIN_EMAIL is not a valid address.');
  }
  return { email: address, password };
}

export interface AdministratorSeedOptions extends Pick<AuthConfig, 'bcryptCost' | 'blocklist'> {
  readonly nodeEnv: string | undefined;
  /** The configuration of the application's default connection. */
  readonly config: DatabaseConfig;
  readonly credentials: AdministratorCredentials;
  readonly now?: () => Date;
  /** Correlates the audit entry; a seed has no HTTP request. */
  readonly requestId?: string;
  /** Test hook: runs inside the transaction after all writes, before the commit. */
  readonly beforeCommit?: () => Promise<void>;
}

export interface AdministratorSeedResult {
  readonly outcome: 'created' | 'unchanged';
}

const missingReferenceData = () =>
  new AdministratorSeedError(
    'REFERENCE_DATA_MISSING',
    'The protected role or the settings record is missing. Run the reference seed first.',
  );

const emailConflict = () =>
  new AdministratorSeedError(
    'EMAIL_CONFLICT',
    'An employee with this email exists without the protected role. Nothing was changed.',
  );

/**
 * Seeds through the application's default connection, which must belong to the
 * application database user. The target is verified here, before anything is read.
 */
export async function seedDevelopmentAdministrator({
  nodeEnv,
  config,
  credentials,
  bcryptCost,
  blocklist,
  now = () => new Date(),
  requestId = `seed-${randomUUID()}`,
  beforeCommit,
}: AdministratorSeedOptions): Promise<AdministratorSeedResult> {
  await assertAdministratorSeedTarget(nodeEnv, config, odm.connection);
  // The guard has refused every other value; this narrows the type.
  if (nodeEnv !== 'development' && nodeEnv !== 'test') {
    throw new SeedTargetError('NODE_ENV must be explicitly "development" or "test"');
  }

  const settings = await SettingsModel.findById(SETTINGS_ID).lean();
  if (settings === null) throw missingReferenceData();
  const checked = await checkPassword(
    credentials.password,
    { email: credentials.email, bankName: settings.bankName },
    createBlocklistSource(blocklist, nodeEnv),
  ).catch((error: unknown) => {
    // The only failure of the policy: a configured list that cannot be used.
    if (!(error instanceof AppError) || error.code !== 'SERVICE_UNAVAILABLE') throw error;
    throw new AdministratorSeedError(
      'BLOCKLIST_UNAVAILABLE',
      'The password list named by PASSWORD_BLOCKLIST_PATH cannot be read or has the ' +
        'wrong format. Nothing was changed.',
    );
  });
  if (!checked.accepted) {
    throw new AdministratorSeedError(
      'PASSWORD_REFUSED',
      `SEED_ADMIN_PASSWORD is refused (${checked.reason}). ${PASSWORD_REFUSAL_MESSAGES[checked.reason]}`,
    );
  }
  const passwords = await createPasswordService({ cost: bcryptCost, nodeEnv });
  // Hashed before the transaction, so that it stays short.
  const passwordHash = await passwords.hash(checked.password);

  try {
    return await runTransactionWithIdentifier(
      odm.connection,
      'EMP',
      async (session, employeeNumber): Promise<AdministratorSeedResult> => {
        const role = await RoleModel.findOne({ systemKey: SYSTEM_ADMINISTRATOR_KEY })
          .session(session)
          .lean();
        if (role === null) throw missingReferenceData();
        const existing = await EmployeeModel.findOne({ email: credentials.email })
          .session(session)
          .lean();
        // A repeat writes nothing at all.
        if (existing?.roleId.equals(role._id) === true) return { outcome: 'unchanged' };

        // The first write of an administrative employee mutation (08, section 7).
        await takeAdministrationGuard(session);
        if (existing !== null) throw emailConflict();
        if ((await EmployeeModel.exists({ roleId: role._id }).session(session)) !== null) {
          throw new AdministratorSeedError(
            'ADMINISTRATOR_EXISTS',
            'Another employee already holds the protected role. Nothing was changed.',
          );
        }
        if (!(await touchRole(role._id, session))) throw missingReferenceData();

        const at = now();
        const employee = new EmployeeModel({
          ...SEED_ADMINISTRATOR_PROFILE,
          employeeNumber,
          email: credentials.email,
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
            requestId,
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
        await beforeCommit?.();
        return { outcome: 'created' };
      },
    );
  } catch (error) {
    // A writer outside the guard took the email first.
    if (duplicateKeyFields(error)?.includes('email') === true) throw emailConflict();
    throw error;
  }
}
