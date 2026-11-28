/**
 * Test-only units of work made from the production building blocks. They stand in for
 * the services of later stages and apply no permission policy.
 */
import { randomUUID } from 'node:crypto';
import type { ClientSession } from 'mongoose';
import { debitActiveAccount } from '../../../modules/accounts/account.coordination.js';
import { AccountModel } from '../../../modules/accounts/account.model.js';
import { AuditLogModel } from '../../../modules/audit-logs/audit-log.model.js';
import { touchActiveCustomer } from '../../../modules/customers/customer.coordination.js';
import { CustomerModel } from '../../../modules/customers/customer.model.js';
import { TransactionModel } from '../../../modules/transactions/transaction.model.js';
import {
  accountDocument,
  auditDocument,
  businessNumber,
  customerDocument,
  newId,
  type ObjectId,
  sha256,
} from './fixtures.js';

export class BusinessRejection extends Error {
  override readonly name = 'BusinessRejection';

  constructor(readonly code: string) {
    super(code);
  }
}

export async function createFundedAccount(balanceMinor: bigint) {
  const customer = await CustomerModel.create(customerDocument());
  const account = await AccountModel.create(
    accountDocument({ customerId: customer._id, balanceMinor }),
  );
  return { customerId: customer._id, accountId: account._id };
}

export interface Withdrawal {
  readonly customerId: ObjectId;
  readonly accountId: ObjectId;
  readonly amountMinor: number;
  readonly performedBy?: ObjectId;
  readonly idempotencyKey?: string;
  readonly transactionNumber?: string;
  readonly auditRequestId?: string;
  readonly requestFingerprint?: string;
}

/** Customer coordination, conditional debit, ledger record, and audit entry. */
export async function withdraw(request: Withdrawal, session: ClientSession): Promise<ObjectId> {
  if (!(await touchActiveCustomer(request.customerId, session))) {
    throw new BusinessRejection('CUSTOMER_NOT_ACTIVE');
  }
  const change = await debitActiveAccount(request.accountId, request.amountMinor, session);
  if (change === undefined) throw new BusinessRejection('DEBIT_REFUSED');
  const performedBy = request.performedBy ?? newId();
  const _id = newId();
  await TransactionModel.create(
    [
      {
        _id,
        transactionNumber: request.transactionNumber ?? businessNumber('TRX'),
        type: 'withdrawal',
        sourceAccountId: request.accountId,
        amountMinor: BigInt(request.amountMinor),
        balanceSnapshots: [{ accountId: request.accountId, ...change }],
        performedBy,
        idempotencyKey: request.idempotencyKey ?? randomUUID(),
        requestFingerprint: request.requestFingerprint ?? sha256('withdrawal'),
        description: 'Synthetic withdrawal',
      },
    ],
    { session },
  );
  await AuditLogModel.create(
    [
      auditDocument({
        employeeId: performedBy,
        action: 'transaction.withdrawal',
        entityType: 'Account',
        entityId: request.accountId,
        changes: { amountMinor: request.amountMinor },
        requestId: request.auditRequestId ?? 'request-1',
      }),
    ],
    { session },
  );
  return _id;
}

export async function balanceOf(accountId: ObjectId): Promise<bigint> {
  return (await AccountModel.findById(accountId).lean().orFail()).balanceMinor;
}
