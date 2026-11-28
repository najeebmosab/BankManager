/** Version-conditional employee write (08 §7). A building block, not an auth service. */
import type { ClientSession, Types } from 'mongoose';
import { EmployeeModel } from './employee.model.js';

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
