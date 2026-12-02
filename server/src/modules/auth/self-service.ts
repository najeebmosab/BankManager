/**
 * What a signed-in employee changes about themselves (API-05 and 08; BR-EMP-08,
 * BR-AUTH-09). The employee is always the authenticated one, never one named by the
 * request.
 */
import { AppError, concurrentModification, sessionRevoked } from '../../shared/errors.js';
import { odm } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { type AuditFieldChange, writeAudit } from '../audit-logs/audit-writer.js';
import { replacePassword, updateOwnProfile } from '../employees/employee.coordination.js';
import { EmployeeModel } from '../employees/employee.model.js';
import { readRoleAuthority } from '../roles/role.authority-reader.js';
import { type MeDto, toMeDto } from './auth.dto.js';
import type { ProfileChanges } from './auth.schemas.js';
import type { AuthDependencies } from './dependencies.js';
import { type AuthenticatedActor, mayUseSessions } from './identity.js';
import { hashNewPassword } from './new-password.js';
import { claimLiveSession, revokeEmployeeSessions, revokeSession } from './session.service.js';

/** How often a password change that lost the version claim reads and verifies again. */
export const MAX_PASSWORD_CHANGE_ATTEMPTS = 3;

const PROFILE_FIELDS = ['firstName', 'lastName', 'phone'] as const;

export function createSelfService(dependencies: AuthDependencies) {
  const { now, passwords } = dependencies;

  return {
    /** Unchanged values write nothing and audit nothing. */
    updateProfile(
      actor: AuthenticatedActor,
      requested: ProfileChanges,
      requestId: string,
    ): Promise<MeDto> {
      const { _id } = actor.employee;
      return runInTransaction(odm.connection, async (session) => {
        const employee = await EmployeeModel.findById(_id).session(session).lean();
        if (employee === null || !mayUseSessions(employee)) throw sessionRevoked();

        const changes: Record<string, AuditFieldChange> = {};
        const update: Partial<Record<(typeof PROFILE_FIELDS)[number], string>> = {};
        for (const field of PROFILE_FIELDS) {
          const value = requested[field];
          if (value === undefined || value === employee[field]) continue;
          changes[field] = { from: employee[field], to: value };
          update[field] = value;
        }
        if (Object.keys(update).length > 0) {
          // The requesting session must still be live: it may have just been ended.
          if (!(await claimLiveSession(actor.sessionId, now(), session))) throw sessionRevoked();
          if (!(await updateOwnProfile(_id, update, session))) throw sessionRevoked();
          await writeAudit(
            { action: 'profile.updated', actorId: _id, entityId: _id, changes, requestId },
            session,
          );
        }
        const authority = await readRoleAuthority(employee.roleId, session);
        return toMeDto({ ...employee, ...update }, authority);
      });
    },

    /** Ends every session of the employee, the current one included. */
    async changePassword(
      actor: AuthenticatedActor,
      input: { readonly currentPassword: string; readonly newPassword: string },
      requestId: string,
    ): Promise<void> {
      const { _id } = actor.employee;
      for (let attempt = 1; attempt <= MAX_PASSWORD_CHANGE_ATTEMPTS; attempt += 1) {
        const employee = await EmployeeModel.findById(_id).select('+passwordHash').lean();
        if (employee === null || !mayUseSessions(employee)) throw sessionRevoked();
        if (!(await passwords.verify(input.currentPassword, employee.passwordHash))) {
          throw new AppError(
            400,
            'CURRENT_PASSWORD_INCORRECT',
            'The current password is incorrect.',
          );
        }
        const passwordHash = await hashNewPassword(dependencies, input.newPassword, employee.email);

        const changed = await runInTransaction(odm.connection, async (session) => {
          const at = now();
          const won = await replacePassword(_id, employee.version, passwordHash, at, session);
          if (!won) return false;
          // The requesting session must still be live: a logout may have ended it.
          const own = await revokeSession(actor.sessionId, 'password_change', at, session);
          if (own === null) throw sessionRevoked();
          await revokeEmployeeSessions(_id, 'password_change', at, session);
          await writeAudit(
            { action: 'auth.password.changed', actorId: _id, entityId: _id, requestId },
            session,
          );
          return true;
        });
        if (changed) return;
      }
      throw concurrentModification();
    },
  };
}

export type SelfService = ReturnType<typeof createSelfService>;
