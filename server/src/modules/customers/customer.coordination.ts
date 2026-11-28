/**
 * Shared-document writes that make competing operations conflict (08 §7). These are
 * building blocks for later services; they apply no permission or business workflow.
 */
import type { ClientSession, Types } from 'mongoose';
import { CustomerModel, type CustomerStatus } from './customer.model.js';

/**
 * Marks activity on an **active** customer. Returns `false` when the customer is
 * missing or not active. Does not change `updatedAt`.
 */
export async function touchActiveCustomer(
  customerId: Types.ObjectId,
  session: ClientSession,
): Promise<boolean> {
  const result = await CustomerModel.updateOne(
    { _id: customerId, status: 'active' },
    { $inc: { activityVersion: 1 } },
    { session, timestamps: false },
  );
  return result.matchedCount === 1;
}

/**
 * Changes the status only if it still has the expected value, and writes the
 * coordination field. Allowed transitions are decided by the Stage 06 service.
 */
export async function replaceCustomerStatus(
  customerId: Types.ObjectId,
  expected: CustomerStatus,
  next: CustomerStatus,
  session: ClientSession,
): Promise<boolean> {
  const result = await CustomerModel.updateOne(
    { _id: customerId, status: expected },
    { $set: { status: next }, $inc: { activityVersion: 1 } },
    { session },
  );
  return result.matchedCount === 1;
}
