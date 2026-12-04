/**
 * The ledger, read only (API-15, API-23, API-24; BR-FIN-08). Records are never changed
 * or deleted, and no route does either (T-FIN-25). Sorts are total (10 §1.2).
 */
import type { Types } from 'mongoose';
import { businessDayEnd, businessDayStart } from '../../shared/business-date.js';
import { AppError } from '../../shared/errors.js';
import { escapeRegExp, type Pagination, paginationOf } from '../../shared/list-query.js';
import { odm } from '../../shared/odm.js';
import { AccountModel } from '../accounts/account.model.js';
import { customerNotFound } from '../customers/customer.service.js';
import { CustomerModel } from '../customers/customer.model.js';
import { TRANSACTION_PROJECTION, type TransactionDto } from './transaction.dto.js';
import { TransactionModel } from './transaction.model.js';
import { presentTransactions } from './transaction.references.js';
import type { CustomerTransactionQuery, TransactionListQuery } from './transaction.schemas.js';

export const transactionNotFound = () =>
  new AppError(404, 'TRANSACTION_NOT_FOUND', 'The transaction does not exist.');

interface SortQuery {
  readonly sort?: 'createdAt' | 'amountMinor' | undefined;
  readonly order?: 'asc' | 'desc' | undefined;
}

/** Newest first by default; every order ends with `_id`. */
export function transactionSort(query: SortQuery): Record<string, 1 | -1> {
  const field = query.sort ?? 'createdAt';
  const direction = (query.order ?? (field === 'createdAt' ? 'desc' : 'asc')) === 'asc' ? 1 : -1;
  return { [field]: direction, _id: direction };
}

interface DateQuery {
  readonly from?: string | undefined;
  readonly to?: string | undefined;
}

function dateRange(query: DateQuery): Record<string, unknown> {
  if (query.from === undefined && query.to === undefined) return {};
  return {
    createdAt: odm.trusted({
      ...(query.from === undefined ? {} : { $gte: businessDayStart(query.from) }),
      ...(query.to === undefined ? {} : { $lt: businessDayEnd(query.to) }),
    }),
  };
}

const ASCII = /^[\x20-\x7E]*$/;

/** The filter of API-23; exported for the `explain` evidence. */
export function transactionListFilter(query: TransactionListQuery): Record<string, unknown> {
  const filter: Record<string, unknown> = { ...dateRange(query) };
  if (query.type !== undefined) filter['type'] = query.type;
  if (query.performedBy !== undefined) filter['performedBy'] = query.performedBy;
  if (query.accountId !== undefined) {
    filter['$or'] = [
      { sourceAccountId: query.accountId },
      { destinationAccountId: query.accountId },
    ];
  }
  if (query.search !== undefined) {
    // E8-06: an escaped, anchored prefix; numbers are stored in upper case, so an ASCII
    // term is upper-cased and any other term can match nothing (as D7-08).
    const term = ASCII.test(query.search) ? query.search.toUpperCase() : query.search;
    filter['transactionNumber'] = odm.trusted({ $regex: `^${escapeRegExp(term)}` });
  }
  return filter;
}

/** The filter of API-15 for the customer's accounts; exported for the `explain` evidence. */
export function customerTransactionFilter(
  accountIds: readonly Types.ObjectId[],
  query: CustomerTransactionQuery,
): Record<string, unknown> {
  const filter: Record<string, unknown> = {
    $or: [
      { sourceAccountId: odm.trusted({ $in: [...accountIds] }) },
      { destinationAccountId: odm.trusted({ $in: [...accountIds] }) },
    ],
    ...dateRange(query),
  };
  if (query.type !== undefined) filter['type'] = query.type;
  return filter;
}

export interface TransactionPage {
  readonly data: TransactionDto[];
  readonly pagination: Pagination;
}

async function page(
  filter: Record<string, unknown>,
  query: SortQuery & { readonly page: number; readonly pageSize: number },
  permissions: ReadonlySet<string>,
): Promise<TransactionPage> {
  const totalItems = await TransactionModel.countDocuments(filter);
  const transactions = await TransactionModel.find(filter, TRANSACTION_PROJECTION)
    .sort(transactionSort(query))
    .skip((query.page - 1) * query.pageSize)
    .limit(query.pageSize)
    .lean();
  return {
    data: await presentTransactions(transactions, permissions),
    pagination: paginationOf(query, totalItems),
  };
}

export function createTransactionService() {
  return {
    /** API-23. */
    list(query: TransactionListQuery, permissions: ReadonlySet<string>) {
      return page(transactionListFilter(query), query, permissions);
    },

    /** API-24. */
    async get(id: Types.ObjectId, permissions: ReadonlySet<string>): Promise<TransactionDto> {
      const transaction = await TransactionModel.findById(id, TRANSACTION_PROJECTION).lean();
      if (transaction === null) throw transactionNotFound();
      const [presented] = await presentTransactions([transaction], permissions);
      if (presented === undefined) throw transactionNotFound();
      return presented;
    },

    /**
     * API-15: the movements of every account the customer holds, kept after closure
     * (E8-05). The customer must exist; both permissions are checked by the route.
     */
    async listForCustomer(
      customerId: Types.ObjectId,
      query: CustomerTransactionQuery,
      permissions: ReadonlySet<string>,
    ): Promise<TransactionPage> {
      if ((await CustomerModel.exists({ _id: customerId })) === null) throw customerNotFound();
      const accounts = await AccountModel.find({ customerId }, { _id: 1 }).lean();
      if (accounts.length === 0) return { data: [], pagination: paginationOf(query, 0) };
      return page(
        customerTransactionFilter(
          accounts.map((account) => account._id),
          query,
        ),
        query,
        permissions,
      );
    },
  };
}

export type TransactionService = ReturnType<typeof createTransactionService>;
