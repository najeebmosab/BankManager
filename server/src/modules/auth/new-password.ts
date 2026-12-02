/** Applies the password policy to a password that is about to be set. */
import { AppError } from '../../shared/errors.js';
import { readBankName } from '../settings/settings.reader.js';
import type { AuthDependencies } from './dependencies.js';
import { checkPassword, PASSWORD_REFUSAL_MESSAGES } from './password-policy.js';

/**
 * The hash of an accepted password. A refusal is 400 `PASSWORD_POLICY_VIOLATION` with
 * a fixed message and never the value; an unreadable blocklist is 503. Call it outside
 * a transaction, because hashing is slow.
 */
export async function hashNewPassword(
  { passwords, blocklist }: Pick<AuthDependencies, 'passwords' | 'blocklist'>,
  password: string,
  email: string,
): Promise<string> {
  const context = { email, bankName: await readBankName() };
  const result = await checkPassword(password, context, blocklist);
  if (!result.accepted) {
    throw new AppError(
      400,
      'PASSWORD_POLICY_VIOLATION',
      'The password does not meet the password policy.',
      [{ field: 'newPassword', message: PASSWORD_REFUSAL_MESSAGES[result.reason] }],
    );
  }
  return passwords.hash(result.password);
}
