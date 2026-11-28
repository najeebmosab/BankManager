/**
 * Conditional atomic account writes (08 §7). The business conditions are part of the
 * update filter, because schema validators do not run for `$inc`. These are building
 * blocks: they record no ledger entry and are not a deposit or withdrawal service.
 */
import type { ClientSession, Types } from 'mongoose';
import {
  MAX_BALANCE_MINOR,
  MIN_BALANCE_MINOR,
  parseTransactionAmount,
  toStoredMinor,
} from '../../shared/money.js';
import { odm } from '../../shared/odm.js';
import { AccountModel } from './account.model.js';

export interface BalanceChange {
  readonly beforeMinor: bigint;
  readonly afterMinor: bigint;
}

async function changeBalance(
  accountId: Types.ObjectId,
  delta: bigint,
  balanceCondition: Readonly<Record<string, bigint>>,
  session: ClientSession,
): Promise<BalanceChange | undefined> {
  const before = await AccountModel.findOneAndUpdate(
    { _id: accountId, status: 'active', balanceMinor: odm.trusted({ ...balanceCondition }) },
    { $inc: { balanceMinor: delta, version: 1 } },
    { session, returnDocument: 'before' },
  ).lean();
  if (before === null) return undefined;
  return { beforeMinor: before.balanceMinor, afterMinor: before.balanceMinor + delta };
}

/**
 * Lowers the balance of an active account only if it covers the amount. Returns
 * `undefined` when the account is missing, not active, or has insufficient funds.
 * Must be called inside a transaction that also records the movement.
 */
export function debitActiveAccount(
  accountId: Types.ObjectId,
  amountMinor: number,
  session: ClientSession,
): Promise<BalanceChange | undefined> {
  const amount = toStoredMinor(parseTransactionAmount(amountMinor));
  return changeBalance(accountId, -amount, { $gte: amount + BigInt(MIN_BALANCE_MINOR) }, session);
}

/** Raises the balance of an active account only while it stays within the limit. */
export function creditActiveAccount(
  accountId: Types.ObjectId,
  amountMinor: number,
  session: ClientSession,
): Promise<BalanceChange | undefined> {
  const amount = toStoredMinor(parseTransactionAmount(amountMinor));
  return changeBalance(accountId, amount, { $lte: BigInt(MAX_BALANCE_MINOR) - amount }, session);
}
