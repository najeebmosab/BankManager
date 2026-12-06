/**
 * Settings (API-48, API-49; BR-SET-01, 02). One record with the fixed ID `system`.
 * An update is one transaction: the live actor, the conditional write, and the audit
 * entry (BR-AUD-01). Concurrent updates: the last write wins (08 §3). An update that
 * names the stored name changes and audits nothing.
 */
import type { ClientSession } from 'mongoose';
import { AppError, concurrentModification } from '../../shared/errors.js';
import { odm } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { writeAudit } from '../audit-logs/audit-writer.js';
import type { AuthenticatedActor } from '../auth/identity.js';
import { EmployeeModel } from '../employees/employee.model.js';
import { confirmLiveActor } from '../roles/administration.js';
import type { SettingsDto } from './settings.dto.js';
import { SETTINGS_ID, SettingsModel } from './settings.model.js';
import type { UpdateSettingsInput } from './settings.schemas.js';

const notSeeded = () => new AppError(500, 'INTERNAL_ERROR', 'The settings record is missing.');

export function createSettingsService({ now }: { readonly now: () => Date }) {
  async function present(
    permissions: ReadonlySet<string>,
    session: ClientSession | null = null,
  ): Promise<SettingsDto> {
    const stored = await SettingsModel.findById(SETTINGS_ID).session(session).lean();
    if (stored === null) throw notSeeded();
    const base: SettingsDto = {
      bankName: stored.bankName,
      currency: stored.currency,
      timezone: stored.timezone,
    };
    if (!permissions.has('settings.manage')) return base;
    const updater =
      stored.updatedBy === null
        ? null
        : await EmployeeModel.findById(stored.updatedBy, {
            employeeNumber: 1,
            firstName: 1,
            lastName: 1,
          })
            .session(session)
            .lean();
    return {
      ...base,
      updatedBy:
        updater === null
          ? null
          : {
              id: updater._id.toString(),
              employeeNumber: updater.employeeNumber,
              firstName: updater.firstName,
              lastName: updater.lastName,
            },
      updatedAt: stored.updatedAt.toISOString(),
    };
  }

  return {
    /** API-48. */
    get(requester: AuthenticatedActor): Promise<SettingsDto> {
      return present(requester.permissions);
    },

    /** API-49. */
    async update(
      requester: AuthenticatedActor,
      input: UpdateSettingsInput,
      requestId: string,
    ): Promise<SettingsDto> {
      return runInTransaction(odm.connection, async (session) => {
        const actor = await confirmLiveActor(requester, ['settings.manage'], now(), session);
        const current = await SettingsModel.findById(SETTINGS_ID).session(session).lean();
        if (current === null) throw notSeeded();
        if (current.bankName !== input.bankName) {
          const result = await SettingsModel.updateOne(
            { _id: SETTINGS_ID, bankName: current.bankName },
            { $set: { bankName: input.bankName, updatedBy: requester.employee._id } },
            { session },
          );
          if (result.matchedCount !== 1) throw concurrentModification();
          await writeAudit(
            {
              action: 'settings.updated',
              actorId: actor.employeeId,
              entityId: null,
              changes: { bankName: { from: current.bankName, to: input.bankName } },
              requestId,
            },
            session,
          );
        }
        return present(actor.permissions, session);
      });
    },
  };
}

export type SettingsService = ReturnType<typeof createSettingsService>;
