/**
 * Sign-in, refresh, and logout (API-01 to 03; 09, section 10; 11, section 4). Nothing
 * here touches the response: only a returned result carries credentials, so a failure
 * can neither issue them nor change the cookie (OI-08).
 */
import {
  AppError,
  concurrentModification,
  sessionRevoked,
  unauthenticated,
} from '../../shared/errors.js';
import type { Logger } from '../../shared/logger.js';
import { odm } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { recordSignInFailure, writeAudit } from '../audit-logs/audit-writer.js';
import { claimSignIn } from '../employees/employee.coordination.js';
import { EmployeeModel } from '../employees/employee.model.js';
import { readRoleAuthority } from '../roles/role.authority-reader.js';
import { type MeDto, toMeDto } from './auth.dto.js';
import type { AuthDependencies } from './dependencies.js';
import { mayUseSessions } from './identity.js';
import type { VerifiedRefreshToken } from './refresh-token.js';
import { isSessionUsable } from './session.model.js';
import {
  createSession,
  findSessionWithHashes,
  isWithinGrace,
  revokeSession,
  rotateSession,
} from './session.service.js';

/** How often a sign-in that lost the version claim reads and verifies again. */
export const MAX_SIGN_IN_ATTEMPTS = 3;

export interface Credentials {
  readonly accessToken: string;
  readonly expiresInSeconds: number;
  readonly user: MeDto;
  /** For the cookie only; never part of a response body. */
  readonly refresh: {
    readonly token: string;
    readonly rememberMe: boolean;
    readonly expiresAt: Date;
  };
}

export interface SignInInput {
  /** Normalized. */
  readonly email: string;
  readonly password: string;
  readonly rememberMe: boolean;
  /** The session of an authentic cookie sent with the request, which is replaced. */
  readonly presentedSessionId: string | undefined;
  readonly requestId: string;
}

/** Demo profile only: an absolute, short session lifetime. */
export const DEMO_SESSION_MS = 2 * 60 * 60 * 1000;

export function createAuthService(dependencies: AuthDependencies, logger: Logger) {
  const { now, passwords, accessTokens, refreshTokens } = dependencies;

  const findForSignIn = (email: string) =>
    EmployeeModel.findOne({ email }).select('+passwordHash').lean();

  type SignInEmployee = NonNullable<Awaited<ReturnType<typeof findForSignIn>>>;

  /** `undefined`: the employee changed after being read; nothing was written. */
  const openSession = (employee: SignInEmployee, input: SignInInput, lifetimeMs?: number) =>
    runInTransaction(odm.connection, async (session) => {
      const at = now();
      if (!(await claimSignIn(employee._id, employee.version, at, session))) return undefined;
      if (input.presentedSessionId !== undefined) {
        // It may belong to another employee; only that one session is written.
        await revokeSession(input.presentedSessionId, 'replaced_at_sign_in', at, session);
      }
      const id = new odm.Types.ObjectId();
      const refresh = refreshTokens.issue(id.toHexString());
      const { expiresAt } = await createSession(
        {
          id,
          employeeId: employee._id,
          refreshTokenHash: refresh.hash,
          rememberMe: input.rememberMe,
          now: at,
          ...(lifetimeMs === undefined ? {} : { lifetimeMs }),
        },
        session,
      );
      await writeAudit(
        {
          action: 'auth.login.succeeded',
          actorId: employee._id,
          entityId: employee._id,
          requestId: input.requestId,
        },
        session,
      );
      const authority = await readRoleAuthority(employee.roleId, session);
      return {
        sessionId: id.toHexString(),
        user: toMeDto({ ...employee, lastLoginAt: at }, authority),
        refresh: { token: refresh.token, rememberMe: input.rememberMe, expiresAt },
      };
    });

  /** Reuse of a superseded token: revocation and its audit entry commit together. */
  const revokeForReuse = (sessionId: string, requestId: string) =>
    runInTransaction(odm.connection, async (session) => {
      const revoked = await revokeSession(sessionId, 'reuse_detected', now(), session);
      if (revoked === null) return false;
      await writeAudit(
        {
          action: 'auth.refresh.reuse_detected',
          actorId: revoked.employeeId,
          entityId: revoked._id,
          requestId,
        },
        session,
      );
      return true;
    });

  return {
    async signIn(input: SignInInput): Promise<Credentials> {
      for (let attempt = 1; attempt <= MAX_SIGN_IN_ATTEMPTS; attempt += 1) {
        const employee = await findForSignIn(input.email);
        // One comparison for every outcome, against a dummy hash when there is none.
        const matched = await passwords.verify(input.password, employee?.passwordHash ?? null);
        if (employee === null || !matched || !mayUseSessions(employee)) {
          await recordSignInFailure(
            { employeeId: employee?._id ?? null, requestId: input.requestId },
            logger,
          );
          throw new AppError(401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.');
        }
        const opened = await openSession(employee, input);
        if (opened === undefined) continue;
        const access = await accessTokens.issue({
          employeeId: opened.user.id,
          sessionId: opened.sessionId,
        });
        return {
          accessToken: access.token,
          expiresInSeconds: access.expiresInSeconds,
          user: opened.user,
          refresh: opened.refresh,
        };
      }
      throw concurrentModification();
    },

    /**
     * The demo profile's controlled entry (docs/demo/DEMO_SECURITY_REVIEW.md): a session
     * for one seeded persona, with no password. Without the demo profile it always fails,
     * so no other deployment can ever reach it.
     */
    async signInDemoPersona(
      email: string,
      input: Omit<SignInInput, 'email' | 'password' | 'rememberMe'>,
    ): Promise<Credentials> {
      if (dependencies.config.deploymentProfile !== 'demo') {
        throw new AppError(404, 'ROUTE_NOT_FOUND', 'The requested resource was not found.');
      }
      const full: SignInInput = { ...input, email, password: '', rememberMe: false };
      for (let attempt = 1; attempt <= MAX_SIGN_IN_ATTEMPTS; attempt += 1) {
        const employee = await findForSignIn(email);
        if (employee === null || !mayUseSessions(employee)) {
          throw new AppError(503, 'DEMO_UNAVAILABLE', 'The demo is not ready. Try again shortly.');
        }
        const opened = await openSession(employee, full, DEMO_SESSION_MS);
        if (opened === undefined) continue;
        const access = await accessTokens.issue({
          employeeId: opened.user.id,
          sessionId: opened.sessionId,
        });
        return {
          accessToken: access.token,
          expiresInSeconds: access.expiresInSeconds,
          user: opened.user,
          refresh: opened.refresh,
        };
      }
      throw concurrentModification();
    },

    /** `presented` is a token whose MAC is already verified, or `null`. */
    async refresh(presented: VerifiedRefreshToken | null, requestId: string): Promise<Credentials> {
      if (presented === null) throw unauthenticated();
      const { sessionId, hash } = presented;
      // A second pass only after losing the rotation: the state is then read again.
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        const session = await findSessionWithHashes(sessionId);
        const at = now();
        if (session === null || !isSessionUsable(session, at)) throw sessionRevoked();

        const isCurrent = session.refreshTokenHash === hash;
        if (!isCurrent && !isWithinGrace(session, hash, at)) {
          // `false`: another request revoked it first, and audited it.
          if (!(await revokeForReuse(sessionId, requestId))) throw sessionRevoked();
          throw new AppError(
            401,
            'REFRESH_REUSE_DETECTED',
            'The session has ended. Sign in again.',
          );
        }
        const employee = await EmployeeModel.findById(session.employeeId).lean();
        if (employee === null || !mayUseSessions(employee)) throw sessionRevoked();
        if (!isCurrent) {
          throw new AppError(
            409,
            'REFRESH_CONFLICT_RETRY',
            'The session was just renewed. Try again.',
          );
        }
        // Everything that can fail on the database is read before the rotation.
        const user = toMeDto(employee, await readRoleAuthority(employee.roleId));
        const next = refreshTokens.issue(sessionId);
        if (!(await rotateSession(sessionId, hash, next.hash, now()))) continue;

        const access = await accessTokens.issue({ employeeId: user.id, sessionId });
        return {
          accessToken: access.token,
          expiresInSeconds: access.expiresInSeconds,
          user,
          refresh: {
            token: next.token,
            rememberMe: session.rememberMe,
            expiresAt: session.expiresAt,
          },
        };
      }
      throw concurrentModification();
    },

    /** Idempotent. Any authentic token, current or superseded, ends its session. */
    async logout(presented: VerifiedRefreshToken | null, requestId: string): Promise<void> {
      if (presented === null) return;
      await runInTransaction(odm.connection, async (session) => {
        const revoked = await revokeSession(presented.sessionId, 'logout', now(), session);
        if (revoked === null) return;
        await writeAudit(
          {
            action: 'auth.logout',
            actorId: revoked.employeeId,
            entityId: revoked._id,
            requestId,
          },
          session,
        );
      });
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
