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
 * The `updatedAt` of a write to a customer read as `previous`: the current time, but
 * always later than `previous`, so that every change of the record gives it a new
 * version even within one millisecond or after a clock step back (P6-03).
 */
export function nextUpdatedAt(previous: Date, now: Date): Date {
  return new Date(Math.max(now.getTime(), previous.getTime() + 1));
}

/**
 * Changes the status only if it still has the expected value, and writes the
 * coordination field. Allowed transitions are decided by the Stage 06 service.
 * `updatedAt` is the record's new version, from `nextUpdatedAt` (P6-03); it is required,
 * so that no status change can skip the strictly later version.
 */
export async function replaceCustomerStatus(
  customerId: Types.ObjectId,
  expected: CustomerStatus,
  next: CustomerStatus,
  session: ClientSession,
  updatedAt: Date,
): Promise<boolean> {
  const result = await CustomerModel.updateOne(
    { _id: customerId, status: expected },
    { $set: { status: next, updatedAt }, $inc: { activityVersion: 1 } },
    { session, timestamps: false },
  );
  return result.matchedCount === 1;
}
