/**
 * Forgot password, password reset, and activation (API-06 and 07; 08, section 7; 11,
 * section 7). One kind of token serves both purposes and is bound to the one it was
 * issued for.
 */
import { AppError } from '../../shared/errors.js';
import { describeDatabaseError } from '../../shared/database-errors.js';
import type { Logger } from '../../shared/logger.js';
import { odm } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { writeAudit } from '../audit-logs/audit-writer.js';
import {
  consumeCredentialToken,
  storeCredentialToken,
} from '../employees/employee.coordination.js';
import { EmployeeModel } from '../employees/employee.model.js';
import {
  CREDENTIAL_TOKEN_MS,
  type CredentialPurpose,
  generateCredentialToken,
  hashCredentialToken,
  REISSUE_COOLDOWN_MS,
} from './credential-token.js';
import type { AuthDependencies } from './dependencies.js';
import { MailError } from './file-mail.js';
import type { CredentialMail } from './mail.js';
import { hashNewPassword } from './new-password.js';
import { revokeEmployeeSessions } from './session.service.js';

const invalidToken = () =>
  new AppError(400, 'INVALID_OR_EXPIRED_TOKEN', 'The link is invalid or has expired.');

/** A pending employee activates; an activated one resets. */
const purposeFor = (activatedAt: Date | null): CredentialPurpose =>
  activatedAt === null ? 'activation' : 'password_reset';

/** The operating system's short code, such as `ENOSPC`; never a message or a path. */
export function systemCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined;
  const { code } = error;
  return typeof code === 'string' && /^E[A-Z0-9]{1,30}$/.test(code) ? code : undefined;
}

export function createRecoveryService(dependencies: AuthDependencies, logger: Logger) {
  const { now, mail, tasks } = dependencies;

  /**
   * Stores a new token and its audit entry, and returns the message to send after the
   * commit. `undefined`: unknown, inactive, in the cooldown, or changed meanwhile.
   */
  const issueToken = (email: string, requestId: string) =>
    runInTransaction(odm.connection, async (session): Promise<CredentialMail | undefined> => {
      const employee = await EmployeeModel.findOne({ email })
        .select('+credentialToken')
        .session(session)
        .lean();
      if (employee === null || employee.status !== 'active') return undefined;

      const at = now();
      const previous = employee.credentialToken;
      if (previous && at.getTime() - previous.issuedAt.getTime() < REISSUE_COOLDOWN_MS) {
        return undefined;
      }
      const purpose = purposeFor(employee.activatedAt);
      const { token, hash } = generateCredentialToken();
      const expiresAt = new Date(at.getTime() + CREDENTIAL_TOKEN_MS[purpose]);
      const stored = await storeCredentialToken(
        employee,
        { tokenHash: hash, purpose, expiresAt, issuedAt: at, issuedBy: null },
        session,
      );
      if (!stored) return undefined;
      await writeAudit(
        {
          action: 'auth.password.reset_requested',
          actorId: null,
          entityId: employee._id,
          requestId,
        },
        session,
      );
      // The stored address, never the submitted one.
      return { purpose, to: employee.email, token, expiresAt };
    });

  /** The employee holding a live token of the right purpose, or `undefined`. */
  async function findByToken(tokenHash: string) {
    const employee = await EmployeeModel.findOne({ 'credentialToken.tokenHash': tokenHash })
      .select('+credentialToken')
      .lean();
    const token = employee?.credentialToken;
    if (!employee || !token || employee.status !== 'active') return undefined;
    if (token.expiresAt.getTime() <= now().getTime()) return undefined;
    if (token.purpose !== purposeFor(employee.activatedAt)) return undefined;
    return { employee, purpose: token.purpose };
  }

  return {
    /**
     * Returns at once. The work happens after the response, so that neither the answer
     * nor its timing depends on the account (D2). Nothing it logs comes from the request.
     */
    requestRecovery(email: string, requestId: string): void {
      tasks.run(
        async () => {
          const message = await issueToken(email, requestId);
          // Only after the commit. A failure leaves the token until it is replaced.
          if (message !== undefined) await mail.send(message);
        },
        (error) => {
          const { name, code } = describeDatabaseError(error);
          // A mail refusal carries fixed project text; of its cause only the code.
          const mailFailure = error instanceof MailError ? error : undefined;
          logger.error('a recovery request could not be completed', {
            requestId,
            error: name,
            code: mailFailure ? systemCode(mailFailure.cause) : code,
            reason: mailFailure?.message,
          });
        },
      );
    },

    /** The token is checked before the policy, and a policy refusal keeps it. */
    async resetPassword(token: string, newPassword: string, requestId: string): Promise<void> {
      const tokenHash = hashCredentialToken(token);
      const found = await findByToken(tokenHash);
      if (found === undefined) throw invalidToken();
      const { employee, purpose } = found;
      const passwordHash = await hashNewPassword(dependencies, newPassword, employee.email);

      const consumed = await runInTransaction(odm.connection, async (session) => {
        const at = now();
        // Conditional on the token itself: only one caller can consume it.
        const won = await consumeCredentialToken(
          employee._id,
          { tokenHash, purpose },
          passwordHash,
          at,
          session,
        );
        if (!won) return false;
        await revokeEmployeeSessions(employee._id, 'password_reset', at, session);
        await writeAudit(
          {
            action: purpose === 'activation' ? 'auth.account.activated' : 'auth.password.reset',
            actorId: null,
            entityId: employee._id,
            requestId,
          },
          session,
        );
        return true;
      });
      if (!consumed) throw invalidToken();
    },
  };
}

export type RecoveryService = ReturnType<typeof createRecoveryService>;
