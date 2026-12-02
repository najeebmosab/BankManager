/** Version-conditional employee write (08 §7). A building block, not an auth service. */
import type { ClientSession, Types } from 'mongoose';
import { odm } from '../../shared/odm.js';
import { type CredentialToken, type Employee, EmployeeModel } from './employee.model.js';

/**
 * Increments the version only if it still equals the value read earlier. Operations
 * that change identity, role, status, or credentials must win this write; `false`
 * means another one happened first.
 */
export async function claimEmployeeVersion(
  employeeId: Types.ObjectId,
  expectedVersion: number,
  session: ClientSession,
): Promise<boolean> {
  const result = await EmployeeModel.updateOne(
    { _id: employeeId, version: expectedVersion },
    { $inc: { version: 1 } },
    { session, timestamps: false },
  );
  return result.matchedCount === 1;
}

/**
 * The sign-in write (08 §7): conditional on `active`, activated, and the version read
 * before the password was verified, so that it conflicts with anything that changes
 * credentials, status, or role. Sign-in does not increment the version.
 */
export async function claimSignIn(
  employeeId: Types.ObjectId,
  expectedVersion: number,
  at: Date,
  session: ClientSession,
): Promise<boolean> {
  const result = await EmployeeModel.updateOne(
    {
      _id: employeeId,
      version: expectedVersion,
      status: 'active',
      activatedAt: odm.trusted({ $ne: null }),
    },
    { $set: { lastLoginAt: at } },
    { session, timestamps: false },
  );
  return result.matchedCount === 1;
}

/**
 * Marks an active employee inactive, removes any pending token (OI-03), and increments
 * the version. `false` means the employee changed first. A building block: it checks no
 * authority, takes no guard, and revokes no session (see `employee.deactivation.ts`).
 */
export async function markEmployeeInactive(
  employeeId: Types.ObjectId,
  expectedVersion: number,
  session: ClientSession,
): Promise<boolean> {
  const result = await EmployeeModel.updateOne(
    { _id: employeeId, version: expectedVersion, status: 'active' },
    { $set: { status: 'inactive' }, $unset: { credentialToken: 1 }, $inc: { version: 1 } },
    { session },
  );
  return result.matchedCount === 1;
}

/**
 * Token issuance (08, section 7): conditional on the ID, the email that will be mailed,
 * `active`, and the version read. Replaces any previous token.
 */
export async function storeCredentialToken(
  employee: Pick<Employee, 'email' | 'version'> & { readonly _id: Types.ObjectId },
  credentialToken: CredentialToken,
  session: ClientSession,
): Promise<boolean> {
  const result = await EmployeeModel.updateOne(
    { _id: employee._id, email: employee.email, status: 'active', version: employee.version },
    { $set: { credentialToken }, $inc: { version: 1 } },
    { session },
  );
  return result.matchedCount === 1;
}

/**
 * Token consumption (08, sections 4.4 and 7): conditional on the token hash, purpose,
 * expiry, and status, with the activation state that the purpose requires. Sets the
 * password, removes the token, and increments the version.
 */
export async function consumeCredentialToken(
  employeeId: Types.ObjectId,
  { tokenHash, purpose }: Pick<CredentialToken, 'tokenHash' | 'purpose'>,
  passwordHash: string,
  at: Date,
  session: ClientSession,
): Promise<boolean> {
  const activating = purpose === 'activation';
  const result = await EmployeeModel.updateOne(
    {
      _id: employeeId,
      status: 'active',
      activatedAt: activating ? null : odm.trusted({ $ne: null }),
      'credentialToken.tokenHash': tokenHash,
      'credentialToken.purpose': purpose,
      'credentialToken.expiresAt': odm.trusted({ $gt: at }),
    },
    {
      $set: { passwordHash, passwordChangedAt: at, ...(activating ? { activatedAt: at } : {}) },
      $unset: { credentialToken: 1 },
      $inc: { version: 1 },
    },
    { session },
  );
  return result.matchedCount === 1;
}

/**
 * Password change (08, section 7): conditional on `active` and the version read before
 * the current password was verified. Removes any pending token.
 */
export async function replacePassword(
  employeeId: Types.ObjectId,
  expectedVersion: number,
  passwordHash: string,
  at: Date,
  session: ClientSession,
): Promise<boolean> {
  const result = await EmployeeModel.updateOne(
    { _id: employeeId, status: 'active', version: expectedVersion },
    {
      $set: { passwordHash, passwordChangedAt: at },
      $unset: { credentialToken: 1 },
      $inc: { version: 1 },
    },
    { session },
  );
  return result.matchedCount === 1;
}

/**
 * Own name and phone only (BR-EMP-08). It changes no identity, role, status, or
 * credential, so the version stays.
 */
export async function updateOwnProfile(
  employeeId: Types.ObjectId,
  { firstName, lastName, phone }: Partial<Pick<Employee, 'firstName' | 'lastName' | 'phone'>>,
  session: ClientSession,
): Promise<boolean> {
  // Named one by one: nothing else can reach this update.
  const changes = {
    ...(firstName === undefined ? {} : { firstName }),
    ...(lastName === undefined ? {} : { lastName }),
    ...(phone === undefined ? {} : { phone }),
  };
  const result = await EmployeeModel.updateOne(
    { _id: employeeId, status: 'active' },
    { $set: changes },
    { session },
  );
  return result.matchedCount === 1;
}
