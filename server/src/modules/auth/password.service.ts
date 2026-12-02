import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import { bcryptCostFloor, MAX_BCRYPT_COST } from '../../config/auth-env.js';
import type { AppConfig } from '../../config/env.js';
import { isHashablePassword, normalizePassword } from './password-policy.js';

const BCRYPT_HASH = /^\$2[ab]\$(0[4-9]|1[0-5])\$[./A-Za-z0-9]{53}$/;

export interface PasswordService {
  readonly cost: number;
  /**
   * Hashes the NFC form. The caller applies the password policy first; input that
   * bcrypt would truncate or that holds NUL is refused here as a programming error.
   */
  hash(password: string): Promise<string>;
  /**
   * Always performs one bcrypt comparison, against a dummy hash when there is no usable
   * stored hash (unknown email, no password), so those cases cost the same.
   */
  verify(password: string, storedHash: string | null): Promise<boolean>;
}

export async function createPasswordService({
  cost,
  nodeEnv,
}: {
  readonly cost: number;
  readonly nodeEnv: AppConfig['nodeEnv'];
}): Promise<PasswordService> {
  // Checked again here (S4-13), and never left to the library, which raises low values.
  if (!Number.isInteger(cost) || cost < bcryptCostFloor(nodeEnv) || cost > MAX_BCRYPT_COST) {
    throw new Error('The bcrypt cost is outside the range allowed in this environment.');
  }
  // Made at construction, so the first unknown sign-in is not slower than later ones.
  const dummyHash = await bcrypt.hash(randomBytes(32).toString('base64url'), cost);

  return {
    cost,
    async hash(password) {
      const normalized = normalizePassword(password);
      if (!isHashablePassword(normalized)) throw new Error('The password cannot be hashed.');
      return bcrypt.hash(normalized, cost);
    },
    async verify(password, storedHash) {
      const normalized = normalizePassword(password);
      const usable = isHashablePassword(normalized);
      const stored = storedHash !== null && BCRYPT_HASH.test(storedHash) ? storedHash : null;
      // An unusable input is replaced, never truncated into a possible match.
      const matched = await bcrypt.compare(usable ? normalized : '', stored ?? dummyHash);
      return matched && usable && stored !== null;
    },
  };
}
