/**
 * Activation and password-reset tokens (BR-AUTH-07, 08; 11, section 7): 256 random
 * bits, stored only as a SHA-256 hash.
 */
import { createHash, randomBytes } from 'node:crypto';
import type { CredentialMail } from './mail.js';

export type CredentialPurpose = CredentialMail['purpose'];

/** OI-02 and BR-AUTH-08. */
export const CREDENTIAL_TOKEN_MS: Readonly<Record<CredentialPurpose, number>> = {
  activation: 24 * 60 * 60 * 1000,
  password_reset: 15 * 60 * 1000,
};

/** No new token within this time of the previous one (OI-09). */
export const REISSUE_COOLDOWN_MS = 5 * 60 * 1000;

export function hashCredentialToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function generateCredentialToken(): { readonly token: string; readonly hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashCredentialToken(token) };
}
