/**
 * The access effects of deactivation (BR-EMP-06, BR-AUTH-09), for the Stage 05 use
 * case, which first takes the administration guard, checks authority and the last
 * administrator, and writes the audit entry in the same transaction.
 */
import type { ClientSession, Types } from 'mongoose';
import { revokeEmployeeSessions } from '../auth/session.service.js';
import { markEmployeeInactive } from './employee.coordination.js';

/** `false`: the employee changed first, and nothing was written. */
export async function deactivateEmployeeAccess(
  employeeId: Types.ObjectId,
  expectedVersion: number,
  at: Date,
  session: ClientSession,
): Promise<boolean> {
  if (!session.inTransaction()) throw new Error('Deactivation needs a transaction.');
  if (!(await markEmployeeInactive(employeeId, expectedVersion, session))) return false;
  await revokeEmployeeSessions(employeeId, 'employee_deactivated', at, session);
  return true;
}
