/**
 * Customer management (API-09 to 13; BR-CUS-01 to 05, BR-ID-01, BR-AUD-01, 03). Every
 * mutation runs in one transaction: the requesting session and the actor's permissions
 * are confirmed on current data (I-03), the customer is read and written with its
 * business condition in the update filter, and the audit entry is written with it.
 * Customers are never deleted (BR-CUS-03).
 */
import type { ClientSession, Types } from 'mongoose';
import { businessDayEnd, businessDayStart } from '../../shared/business-date.js';
import { duplicateKeyFields } from '../../shared/database-errors.js';
import { AppError, concurrentModification } from '../../shared/errors.js';
import {
  IdentifierGenerationError,
  runTransactionWithIdentifier,
} from '../../shared/identifiers.js';
import { escapeRegExp, type Pagination, paginationOf } from '../../shared/list-query.js';
import { odm } from '../../shared/odm.js';
import { runInTransaction } from '../../shared/transaction-runner.js';
import { AccountModel } from '../accounts/account.model.js';
import { type AuditFieldChange, writeAudit } from '../audit-logs/audit-writer.js';
import type { AuthDependencies } from '../auth/dependencies.js';
import type { AuthenticatedActor } from '../auth/identity.js';
import { confirmLiveActor } from '../roles/administration.js';
import { nextUpdatedAt, replaceCustomerStatus } from './customer.coordination.js';
import {
  type CustomerDto,
  type CustomerListItemDto,
  LIST_PROJECTION,
  toCustomerAcknowledgement,
  toCustomerDetail,
  toCustomerListItem,
  type CustomerDetailDto,
} from './customer.dto.js';
import { CustomerModel, type CustomerStatus } from './customer.model.js';
import {
  CUSTOMER_EDITABLE_FIELDS,
  type CreateCustomerInput,
  type CustomerListQuery,
  type UpdateCustomerInput,
} from './customer.schemas.js';
import { exactNationalIdSearch } from './national-id.js';

export const customerNotFound = () =>
  new AppError(404, 'CUSTOMER_NOT_FOUND', 'The customer does not exist.');

// Fixed wording: no message repeats a submitted value (OI-24).
const duplicateNationalId = () =>
  new AppError(409, 'DUPLICATE_NATIONAL_ID', 'A customer with this national ID already exists.');

const identifierFailed = () =>
  new AppError(500, 'IDENTIFIER_GENERATION_FAILED', 'A customer number could not be generated.');

const hasOpenAccounts = () =>
  new AppError(
    409,
    'CUSTOMER_HAS_OPEN_ACCOUNTS',
    'The customer has active or frozen accounts and cannot be deactivated.',
  );

function invalidTransition(from: CustomerStatus, to: CustomerStatus): AppError {
  const message =
    from === to
      ? 'The customer already has this status.'
      : from === 'suspended' && to === 'inactive'
        ? 'A suspended customer must be reactivated before deactivation.'
        : 'This status change is not allowed.';
  return new AppError(409, 'INVALID_STATUS_TRANSITION', message);
}

/** BR-CUS-04: the only four transitions. */
const TRANSITIONS: Readonly<Record<CustomerStatus, readonly CustomerStatus[]>> = {
  active: ['suspended', 'inactive'],
  suspended: ['active'],
  inactive: ['active'],
};

export function isAllowedTransition(from: CustomerStatus, to: CustomerStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/**
 * Matched from the start of the value, without case (S6-04). Names are matched with a
 * case-insensitive expression. The customer number (uppercase), email (lowercase), and
 * phone (digits) are stored in one case only, which the collection validator enforces,
 * so the term is put in that case and matched case-sensitively: the same results, and
 * the index bounds stay narrow (I-02 of Stage 06, explain evidence).
 */
const SEARCH_FIELDS = {
  customerNumber: (term: string) => term.toUpperCase(),
  email: (term: string) => term.toLowerCase(),
  phone: (term: string) => term,
  firstName: undefined,
  lastName: undefined,
} as const;

const ASCII = /^[\x20-\x7E]*$/;

/** The `lastName` order is last name, first name, `_id` (08 §4.1). */
const SORTS = {
  createdAt: ['createdAt'],
  lastName: ['lastName', 'firstName'],
  customerNumber: ['customerNumber'],
} as const;

/** The open statuses that block deactivation (BR-CUS-04). */
const OPEN_ACCOUNT_STATUSES = ['active', 'frozen'] as const;

const isDuplicateNationalId = (error: unknown) => {
  const fields = duplicateKeyFields(error);
  return fields?.length === 1 && fields[0] === 'nationalId';
};

function readCustomer(customerId: Types.ObjectId, session: ClientSession | null = null) {
  return CustomerModel.findById(customerId).session(session).lean();
}

/** The filter of API-09; exported for the search `explain` evidence. */
export function customerListFilter(query: CustomerListQuery): Record<string, unknown> {
  const filter: Record<string, unknown> = {};
  if (query.status !== undefined) filter['status'] = query.status;
  if (query.from !== undefined || query.to !== undefined) {
    filter['createdAt'] = odm.trusted({
      ...(query.from === undefined ? {} : { $gte: businessDayStart(query.from) }),
      ...(query.to === undefined ? {} : { $lt: businessDayEnd(query.to) }),
    });
  }
  if (query.search !== undefined) {
    // Validated, at most 100 characters, and escaped: the term matches itself only,
    // anchored at the start. Each operator is marked as the server's own.
    const term = query.search;
    // Case mapping agrees with the database's caseless matching for ASCII only (G1-F8).
    const ascii = ASCII.test(term);
    const branches: Record<string, unknown>[] = Object.entries(SEARCH_FIELDS).map(
      ([field, normalize]) => ({
        [field]: odm.trusted(
          normalize === undefined || !ascii
            ? { $regex: `^${escapeRegExp(term)}`, $options: 'i' }
            : { $regex: `^${escapeRegExp(normalize(term))}` },
        ),
      }),
    );
    // A national ID is matched only as a whole nine-digit term, never in part (OI-10).
    const nationalId = exactNationalIdSearch(query.search);
    if (nationalId !== undefined) branches.push({ nationalId });
    filter['$or'] = branches;
  }
  return filter;
}

/**
 * Sort keys whose value is unique (index `customerNumber_unique`): they order every
 * document alone, so the `_id` tie-breaker is redundant and is left out, which lets the
 * unique index serve the sort (P6-02).
 */
const UNIQUE_SORT_FIELDS: ReadonlySet<CustomerListQuery['sort'] & string> = new Set([
  'customerNumber',
]);

/**
 * The sort of API-09. Every order is total: it ends with `_id` (10 §1.2), except on a
 * unique key, which is already total (P6-02).
 */
export function customerListSort(query: CustomerListQuery): Record<string, 1 | -1> {
  const sortField = query.sort ?? 'createdAt';
  const direction =
    (query.order ?? (sortField === 'createdAt' ? 'desc' : 'asc')) === 'asc' ? 1 : -1;
  const sort: Record<string, 1 | -1> = {};
  for (const field of SORTS[sortField]) sort[field] = direction;
  if (!UNIQUE_SORT_FIELDS.has(sortField)) sort['_id'] = direction;
  return sort;
}

export interface CustomerPage {
  readonly data: CustomerListItemDto[];
  readonly pagination: Pagination;
}

export function createCustomerService({ now }: Pick<AuthDependencies, 'now'>) {
  /**
   * The committed customer as a mutation answers it: the full record only for an actor
   * who may view customers, judged on the permissions read in the transaction (G1-F6);
   * otherwise an acknowledgement without personal information (P6-04).
   */
  async function present(
    customerId: Types.ObjectId,
    permissions: ReadonlySet<string>,
  ): Promise<CustomerDto> {
    const customer = await readCustomer(customerId);
    if (customer === null) throw customerNotFound();
    return permissions.has('customers.view')
      ? toCustomerDetail(customer)
      : toCustomerAcknowledgement(customer);
  }

  return {
    /** API-09. */
    async list(query: CustomerListQuery): Promise<CustomerPage> {
      const filter = customerListFilter(query);
      const totalItems = await CustomerModel.countDocuments(filter);
      const customers = await CustomerModel.find(filter, LIST_PROJECTION)
        .sort(customerListSort(query))
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean();
      return {
        data: customers.map(toCustomerListItem),
        pagination: paginationOf(query, totalItems),
      };
    },

    /** API-10: the full record; nothing embedded (BR-AUD-05). */
    async get(customerId: Types.ObjectId): Promise<CustomerDetailDto> {
      const customer = await readCustomer(customerId);
      if (customer === null) throw customerNotFound();
      return toCustomerDetail(customer);
    },

    /** API-11 (BR-CUS-01, 02, BR-ID-01): a new `active` customer with a generated number. */
    async create(
      requester: AuthenticatedActor,
      input: CreateCustomerInput,
      requestId: string,
    ): Promise<CustomerDto> {
      const { customerId, permissions } = await runTransactionWithIdentifier(
        odm.connection,
        'CUS',
        async (session, customerNumber) => {
          const actor = await confirmLiveActor(requester, ['customers.create'], now(), session);
          const createdAt = new Date(now().getTime());
          const [customer] = await CustomerModel.create(
            [
              {
                customerNumber,
                firstName: input.firstName,
                lastName: input.lastName,
                nationalId: input.nationalId,
                email: input.email,
                phone: input.phone,
                dateOfBirth: input.dateOfBirth,
                address: input.address,
                status: 'active',
                createdBy: actor.employeeId,
                // The injected clock stamps the record (the demo back-dates its history); Mongoose types the
                // timestamp field with an internal Date brand that no ordinary Date satisfies.
                // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
                createdAt,
              },
            ],
            { session },
          );
          if (customer === undefined) throw new Error('The customer was not created.');
          await writeAudit(
            {
              action: 'customer.created',
              actorId: actor.employeeId,
              entityId: customer._id,
              changes: {
                customerNumber: { to: customerNumber },
                firstName: { to: input.firstName },
                lastName: { to: input.lastName },
                status: { to: 'active' },
                nationalId: { to: input.nationalId },
                email: { to: input.email },
                phone: { to: input.phone },
                dateOfBirth: { to: input.dateOfBirth },
                address: { to: input.address },
              },
              requestId,
            },
            session,
          );
          return { customerId: customer._id, permissions: actor.permissions };
        },
      ).catch((error: unknown) => {
        if (error instanceof IdentifierGenerationError) throw identifierFailed();
        // The unique index decides, including between concurrent requests (BR-CUS-02).
        if (isDuplicateNationalId(error)) throw duplicateNationalId();
        throw error;
      });
      return present(customerId, permissions);
    },

    /**
     * API-12 (BR-CUS-01, 02, BR-AUD-03): changed fields only, in any status (S6-06). An
     * unchanged request writes and audits nothing.
     *
     * Optimistic concurrency (P6-03): the request names the `updatedAt` it was prepared
     * from. Every change of the record's information or status gives it a new, strictly
     * later `updatedAt` (`nextUpdatedAt`); account activity does not (08 §7,
     * `touchActiveCustomer`). A different value means another change came first:
     * `CONCURRENT_MODIFICATION`, nothing written or audited. The same value is also the
     * update filter, so a change committed after this transaction's snapshot makes it
     * conflict and run again, and then fail the check.
     */
    async update(
      requester: AuthenticatedActor,
      customerId: Types.ObjectId,
      input: UpdateCustomerInput,
      requestId: string,
    ): Promise<CustomerDto> {
      const permissions = await runInTransaction(odm.connection, async (session) => {
        const actor = await confirmLiveActor(requester, ['customers.update'], now(), session);
        const target = await readCustomer(customerId, session);
        if (target === null) throw customerNotFound();
        const expected = new Date(input.expectedUpdatedAt);
        if (target.updatedAt.getTime() !== expected.getTime()) throw concurrentModification();

        const changes: Record<string, AuditFieldChange> = {};
        const update: Partial<Record<(typeof CUSTOMER_EDITABLE_FIELDS)[number], string>> = {};
        for (const field of CUSTOMER_EDITABLE_FIELDS) {
          const value = input[field];
          if (value === undefined || value === target[field]) continue;
          changes[field] = { from: target[field], to: value };
          update[field] = value;
        }
        if (Object.keys(update).length === 0) return actor.permissions;
        // A competing write to this customer conflicts with this transaction, which then
        // runs again on current data. The version is part of the filter as well.
        const result = await CustomerModel.updateOne(
          { _id: customerId, updatedAt: expected },
          { $set: { ...update, updatedAt: nextUpdatedAt(target.updatedAt, now()) } },
          { session, timestamps: false },
        );
        if (result.matchedCount !== 1) throw concurrentModification();
        await writeAudit(
          {
            action: 'customer.updated',
            actorId: actor.employeeId,
            entityId: customerId,
            changes,
            requestId,
          },
          session,
        );
        return actor.permissions;
      }).catch((error: unknown) => {
        if (isDuplicateNationalId(error)) throw duplicateNationalId();
        throw error;
      });
      return present(customerId, permissions);
    },

    /**
     * API-13 (BR-CUS-04, 05, BR-CON-01, 02): conditional on the status read, with the
     * coordination field (08 §7). Deactivation then verifies, in the same transaction,
     * that no account is active or frozen. Accounts are never changed.
     */
    async changeStatus(
      requester: AuthenticatedActor,
      customerId: Types.ObjectId,
      status: CustomerStatus,
      requestId: string,
    ): Promise<CustomerDto> {
      const permissions = await runInTransaction(odm.connection, async (session) => {
        const actor = await confirmLiveActor(requester, ['customers.manageStatus'], now(), session);
        const target = await readCustomer(customerId, session);
        if (target === null) throw customerNotFound();
        if (!isAllowedTransition(target.status, status)) {
          throw invalidTransition(target.status, status);
        }
        const updatedAt = nextUpdatedAt(target.updatedAt, now());
        if (!(await replaceCustomerStatus(customerId, target.status, status, session, updatedAt))) {
          throw concurrentModification();
        }
        if (status === 'inactive') {
          const open = await AccountModel.exists({
            customerId,
            status: odm.trusted({ $in: OPEN_ACCOUNT_STATUSES }),
          }).session(session);
          if (open !== null) throw hasOpenAccounts();
        }
        await writeAudit(
          {
            action: 'customer.status_changed',
            actorId: actor.employeeId,
            entityId: customerId,
            changes: { status: { from: target.status, to: status } },
            requestId,
          },
          session,
        );
        return actor.permissions;
      });
      return present(customerId, permissions);
    },
  };
}

export type CustomerService = ReturnType<typeof createCustomerService>;
