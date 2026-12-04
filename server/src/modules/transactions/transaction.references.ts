/**
 * Turns stored ledger records into Transaction DTOs: the account numbers and performers
 * they refer to are read in two queries for a whole page (API-15, 22, 23, 24; Stage 08
 * money answers). `balanceSnapshots` only for an actor holding `accounts.view` (10 §2).
 */
import type { ClientSession, Types } from 'mongoose';
import { odm } from '../../shared/odm.js';
import { AccountModel } from '../accounts/account.model.js';
import { EmployeeModel } from '../employees/employee.model.js';
import {
  type EmployeeRefDto,
  type StoredTransaction,
  toTransaction,
  type TransactionDto,
} from './transaction.dto.js';

export async function presentTransactions(
  transactions: readonly StoredTransaction[],
  permissions: ReadonlySet<string>,
  session: ClientSession | null = null,
): Promise<TransactionDto[]> {
  const accountIds = new Map<string, Types.ObjectId>();
  const employeeIds = new Map<string, Types.ObjectId>();
  for (const transaction of transactions) {
    for (const id of [transaction.sourceAccountId, transaction.destinationAccountId]) {
      if (id !== null) accountIds.set(id.toString(), id);
    }
    employeeIds.set(transaction.performedBy.toString(), transaction.performedBy);
  }
  const accounts =
    accountIds.size === 0
      ? []
      : await AccountModel.find(
          { _id: odm.trusted({ $in: [...accountIds.values()] }) },
          { accountNumber: 1 },
        )
          .session(session)
          .lean();
  const employees =
    employeeIds.size === 0
      ? []
      : await EmployeeModel.find(
          { _id: odm.trusted({ $in: [...employeeIds.values()] }) },
          { employeeNumber: 1, firstName: 1, lastName: 1 },
        )
          .session(session)
          .lean();
  const references = {
    accountNumbers: new Map(
      accounts.map((account) => [account._id.toString(), account.accountNumber]),
    ),
    employees: new Map<string, EmployeeRefDto>(
      employees.map((employee) => [
        employee._id.toString(),
        {
          id: employee._id.toString(),
          employeeNumber: employee.employeeNumber,
          firstName: employee.firstName,
          lastName: employee.lastName,
        },
      ]),
    ),
  };
  const withSnapshots = permissions.has('accounts.view');
  return transactions.map((transaction) =>
    toTransaction(transaction, references, { withSnapshots }),
  );
}
