/**
 * Money movements with server-side recovery (ADR-007, ADR-014 option B+; FD-01 to
 * FD-04). Every request is first **registered** (API-51): a durable, idempotent record
 * of the employee's intent. Money moves only through an explicit **execution** of that
 * record (API-25 to 27 by key, API-53 by ID), and a pending record can be **cancelled**
 * by its owner (API-54 by ID, API-55 by key, which leaves a tombstone).
 *
 * One execution is one MongoDB transaction (08 §7, BR-FIN-04):
 *
 * 1. The live actor is confirmed (session written, status, current permission).
 * 2. The record is read. A terminal record answers with its stored result: the original
 *    transaction (replay), the stored rejection, or `OPERATION_CANCELLED`.
 * 3. Every business condition is decided **by reads, before any write** (review H1):
 *    accounts exist and are active, their customers are active, funds cover the amount,
 *    the destination stays within the balance limit.
 * 4. A definitive rejection writes only the record (`pending` → `rejected`) and commits.
 * 5. Otherwise: each customer's coordination write, each account's conditional balance
 *    write in ascending account ID order, the ledger record, the audit entry, and the
 *    record (`pending` → `executed`), all in the same commit. A conditional write that
 *    matches nothing contradicts the reads of step 3: the transaction is aborted with
 *    `FinancialIntegrityError` and nothing is committed; it is never turned into a
 *    rejection.
 *
 * Execution, cancellation, and a duplicate execution all write the record, so under
 * concurrency exactly one terminal state wins; the loser runs again and finds it. The
 * ledger's unique `{performedBy, idempotencyKey}` index is a second guarantee.
 */
import type { ClientSession, Types } from 'mongoose';
import { duplicateKeyFields } from '../../shared/database-errors.js';
import { AppError, concurrentModification } from '../../shared/errors.js';
import {
  IdempotencyError,
  isIdempotencyKeyCollision,
  normalizeDescription,
  requestFingerprint,
} from '../../shared/idempotency.js';
import {
  CURRENCY,
  fromStoredMinor,
  MAX_BALANCE_MINOR,
  MoneyError,
  parseTransactionAmount,
  toStoredMinor,
} from '../../shared/money.js';
import { odm, Types as ObjectIds } from '../../shared/odm.js';
import {
  IdentifierGenerationError,
  runTransactionWithIdentifier,
} from '../../shared/identifiers.js';
import {
  runInTransaction,
  type SessionProvider,
  TransactionError,
} from '../../shared/transaction-runner.js';
import {
  type BalanceChange,
  creditActiveAccount,
  debitActiveAccount,
} from '../accounts/account.coordination.js';
import { AccountModel } from '../accounts/account.model.js';
import { writeAudit } from '../audit-logs/audit-writer.js';
import type { AuthDependencies } from '../auth/dependencies.js';
import type { AuthenticatedActor } from '../auth/identity.js';
import { touchActiveCustomer } from '../customers/customer.coordination.js';
import { CustomerModel } from '../customers/customer.model.js';
import { confirmLiveActor, confirmLiveEmployee } from '../roles/administration.js';
import type { PermissionKey } from '../roles/permission-catalog.js';
import {
  type FinancialOperationDto,
  OPERATION_PROJECTION,
  type StoredOperation,
  toFinancialOperation,
} from './financial-operation.dto.js';
import {
  type FinalRejectionCode,
  type FinancialOperation,
  FinancialOperationModel,
} from './financial-operation.model.js';
import { TRANSACTION_PROJECTION, type TransactionDto } from './transaction.dto.js';
import { TransactionModel, type TransactionType } from './transaction.model.js';
import { presentTransactions } from './transaction.references.js';

type ObjectId = Types.ObjectId;

/** The permission that each operation needs (BR-FIN-05 to 07). */
export const OPERATION_PERMISSIONS: Readonly<Record<TransactionType, PermissionKey>> = {
  deposit: 'transactions.deposit',
  withdrawal: 'transactions.withdraw',
  transfer: 'transactions.transfer',
};

// ---- Errors: fixed wording; no balance, owner, or other figure (10 §6) ----------------

const REJECTIONS: Readonly<Record<FinalRejectionCode, () => AppError>> = {
  ACCOUNT_NOT_FOUND: () => new AppError(404, 'ACCOUNT_NOT_FOUND', 'The account does not exist.'),
  ACCOUNT_NOT_ACTIVE: () => new AppError(409, 'ACCOUNT_NOT_ACTIVE', 'The account is not active.'),
  CUSTOMER_NOT_ACTIVE: () =>
    new AppError(409, 'CUSTOMER_NOT_ACTIVE', 'The customer is not active.'),
  INSUFFICIENT_BALANCE: () =>
    new AppError(422, 'INSUFFICIENT_BALANCE', 'Insufficient account balance.'),
  BALANCE_LIMIT_EXCEEDED: () =>
    new AppError(
      422,
      'BALANCE_LIMIT_EXCEEDED',
      'The operation would take the account above its balance limit.',
    ),
};

/** The AppError of a stored definitive rejection; a replay answers with the same one. */
export const rejectionError = (code: FinalRejectionCode): AppError => REJECTIONS[code]();

export const operationNotFound = () =>
  new AppError(404, 'OPERATION_NOT_FOUND', 'The financial operation does not exist.');
const operationNotRegistered = () =>
  new AppError(
    409,
    'OPERATION_NOT_REGISTERED',
    'The financial operation must be registered before it is executed.',
  );
const operationCancelled = () =>
  new AppError(409, 'OPERATION_CANCELLED', 'The operation was cancelled and will never execute.');
const unresolvedOperationExists = () =>
  new AppError(
    409,
    'UNRESOLVED_OPERATION_EXISTS',
    'Resolve your unresolved financial operation before starting another.',
  );
const keyConflict = () =>
  new AppError(
    409,
    'IDEMPOTENCY_KEY_CONFLICT',
    'The idempotency key was already used for a different request.',
  );
const sameAccountTransfer = () =>
  new AppError(422, 'SAME_ACCOUNT_TRANSFER', 'A transfer needs two different accounts.');
const identifierFailed = () =>
  new AppError(500, 'IDENTIFIER_GENERATION_FAILED', 'A transaction number could not be generated.');

/**
 * A conditional write matched nothing although the reads of the same transaction showed
 * that it would match. This cannot happen under snapshot isolation (a concurrent change
 * is a write conflict, which reruns the body); it aborts everything and is never
 * converted into a business rejection (review H1). Answered as 500 and logged.
 */
export class FinancialIntegrityError extends Error {
  override readonly name = 'FinancialIntegrityError';

  constructor(step: string) {
    super(`A financial write did not match the state read before it (${step}).`);
  }
}

// ---- Static request checks ------------------------------------------------------------

export interface FinancialRequestInput {
  readonly operation: TransactionType;
  readonly sourceAccountId?: string | undefined;
  readonly destinationAccountId?: string | undefined;
  readonly amountMinor: number;
  readonly description: string;
}

interface NormalizedRequest {
  readonly operation: TransactionType;
  readonly sourceAccountId: ObjectId | null;
  readonly destinationAccountId: ObjectId | null;
  readonly amountMinor: number;
  readonly description: string;
  readonly fingerprint: string;
}

const validation = (field: string, message: string) =>
  new AppError(400, 'VALIDATION_ERROR', 'The request is not valid.', [{ field, message }]);

/**
 * BR-LIM-01, BR-IDM-02, BR-FIN-07: applied before anything is stored or read, at
 * registration and again at execution by key, so that both fingerprint the same
 * normalized payload.
 */
export function normalizeRequest(input: FinancialRequestInput): NormalizedRequest {
  let description: string;
  try {
    description = normalizeDescription(input.description);
  } catch (error) {
    if (error instanceof IdempotencyError) throw validation('description', 'Is not valid.');
    throw error;
  }
  let amountMinor: number;
  try {
    amountMinor = parseTransactionAmount(input.amountMinor);
  } catch (error) {
    if (error instanceof MoneyError && error.code === 'AMOUNT_EXCEEDS_LIMIT') {
      throw new AppError(422, 'AMOUNT_EXCEEDS_LIMIT', 'The amount exceeds the transaction limit.');
    }
    if (error instanceof MoneyError) throw validation('amountMinor', 'Is not valid.');
    throw error;
  }
  const source = input.operation === 'deposit' ? undefined : input.sourceAccountId;
  const destination = input.operation === 'withdrawal' ? undefined : input.destinationAccountId;
  if (input.operation === 'transfer' && source === destination) throw sameAccountTransfer();
  const shape =
    input.operation === 'deposit'
      ? { operation: 'deposit' as const, destinationAccountId: destination ?? '' }
      : input.operation === 'withdrawal'
        ? { operation: 'withdrawal' as const, sourceAccountId: source ?? '' }
        : {
            operation: 'transfer' as const,
            sourceAccountId: source ?? '',
            destinationAccountId: destination ?? '',
          };
  let fingerprint: string;
  try {
    fingerprint = requestFingerprint({ ...shape, amountMinor, description });
  } catch (error) {
    if (error instanceof IdempotencyError) throw validation('body', 'Is not valid.');
    throw error;
  }
  return {
    operation: input.operation,
    sourceAccountId: source === undefined ? null : new ObjectIds.ObjectId(source),
    destinationAccountId: destination === undefined ? null : new ObjectIds.ObjectId(destination),
    amountMinor,
    description,
    fingerprint,
  };
}

// ---- Seams for the integration tests (E8-10) -------------------------------------------

/** The write boundaries of an accepted execution, in order. */
export type ExecutionStep =
  'rejected' | 'decided' | 'customers' | 'accounts' | 'ledger' | 'audit' | 'record';

export interface FinancialSeams {
  /**
   * Test only (never passed by the application): runs inside the execution transaction
   * after each step, to inject a failure or to hold the transaction at a known point.
   */
  readonly checkpoint?:
    ((step: ExecutionStep, attempt: number, session: ClientSession) => Promise<void>) | undefined;
  /** Test only: a session provider that simulates commit outcomes. */
  readonly sessions?: SessionProvider<ClientSession> | undefined;
}

// ---- The service ------------------------------------------------------------------------

type FullRecord = FinancialOperation & { readonly _id: ObjectId };

type Outcome =
  | { readonly kind: 'executed'; readonly transactionId: ObjectId; readonly replayed: boolean }
  | { readonly kind: 'rejected'; readonly code: FinalRejectionCode }
  | { readonly kind: 'cancelled' };

export interface ExecutionAnswer {
  readonly transaction: TransactionDto;
  /** True when the operation had already executed (`Idempotent-Replayed: true`). */
  readonly replayed: boolean;
}

export interface RegistrationAnswer {
  readonly operation: FinancialOperationDto;
  /** True when the key was already registered by this employee with this payload. */
  readonly replayed: boolean;
}

const WITH_SECRETS = '+idempotencyKey +requestFingerprint';

function isConcurrencyFailure(error: unknown): boolean {
  return (
    (error instanceof TransactionError && error.code === 'CONCURRENT_MODIFICATION') ||
    (error instanceof AppError && error.code === 'CONCURRENT_MODIFICATION') ||
    isIdempotencyKeyCollision(error)
  );
}

const byAscendingId = (left: ObjectId, right: ObjectId) =>
  left.toHexString().localeCompare(right.toHexString());

export function createFinancialService(
  { now }: Pick<AuthDependencies, 'now'>,
  seams: FinancialSeams = {},
) {
  const provider: SessionProvider<ClientSession> = seams.sessions ?? odm.connection;
  const checkpoint = seams.checkpoint ?? (() => Promise.resolve());

  function findByKey(performedBy: ObjectId, key: string, session: ClientSession | null) {
    return FinancialOperationModel.findOne({ performedBy, idempotencyKey: key })
      .select(WITH_SECRETS)
      .session(session)
      .lean<FullRecord>();
  }

  function findOwn(performedBy: ObjectId, id: ObjectId, session: ClientSession | null) {
    return FinancialOperationModel.findOne({ _id: id, performedBy })
      .select(WITH_SECRETS)
      .session(session)
      .lean<FullRecord>();
  }

  /** Step 3 of the header: the first failing condition, decided by reads only. */
  async function decide(
    record: FullRecord,
    amount: bigint,
    session: ClientSession,
  ): Promise<
    | { readonly rejection: FinalRejectionCode }
    | {
        readonly rejection?: undefined;
        readonly customerIds: ObjectId[];
      }
  > {
    const ids = [record.sourceAccountId, record.destinationAccountId].filter(
      (id): id is ObjectId => id !== null,
    );
    const accounts = await AccountModel.find(
      { _id: odm.trusted({ $in: ids }) },
      { customerId: 1, status: 1, balanceMinor: 1 },
    )
      .session(session)
      .lean();
    const byId = new Map(accounts.map((account) => [account._id.toHexString(), account]));
    const found = ids.map((id) => byId.get(id.toHexString()));
    if (found.some((account) => account === undefined)) return { rejection: 'ACCOUNT_NOT_FOUND' };
    const present = found.filter((account) => account !== undefined);
    if (present.some((account) => account.status !== 'active')) {
      return { rejection: 'ACCOUNT_NOT_ACTIVE' };
    }
    const customerIds = [
      ...new Map(
        present.map((account) => [account.customerId.toHexString(), account.customerId]),
      ).values(),
    ].sort(byAscendingId);
    const customers = await CustomerModel.find(
      { _id: odm.trusted({ $in: customerIds }) },
      { status: 1 },
    )
      .session(session)
      .lean();
    if (
      customers.length !== customerIds.length ||
      customers.some((customer) => customer.status !== 'active')
    ) {
      return { rejection: 'CUSTOMER_NOT_ACTIVE' };
    }
    if (record.sourceAccountId !== null) {
      const source = byId.get(record.sourceAccountId.toHexString());
      if (source === undefined || source.balanceMinor < amount) {
        return { rejection: 'INSUFFICIENT_BALANCE' };
      }
    }
    if (record.destinationAccountId !== null) {
      const destination = byId.get(record.destinationAccountId.toHexString());
      if (
        destination === undefined ||
        destination.balanceMinor + amount > BigInt(MAX_BALANCE_MINOR)
      ) {
        return { rejection: 'BALANCE_LIMIT_EXCEEDED' };
      }
    }
    return { customerIds };
  }

  /** Moves the money of a pending record, or closes it with a definitive rejection. */
  async function settlePending(
    record: FullRecord,
    actorId: string,
    requestId: string,
    session: ClientSession,
    transactionNumber: string,
    attempt: number,
  ): Promise<Outcome> {
    const { operation, amountMinor, requestFingerprint: fingerprint, description } = record;
    if (
      operation === null ||
      amountMinor === null ||
      fingerprint === null ||
      description === null
    ) {
      throw new FinancialIntegrityError('record');
    }
    const decision = await decide(record, amountMinor, session);
    if (decision.rejection !== undefined) {
      const closed = await FinancialOperationModel.updateOne(
        { _id: record._id, status: 'pending' },
        { $set: { status: 'rejected', rejectionCode: decision.rejection, resolvedAt: now() } },
        { session },
      );
      if (closed.matchedCount !== 1) throw new FinancialIntegrityError('record');
      await checkpoint('rejected', attempt, session);
      return { kind: 'rejected', code: decision.rejection };
    }
    await checkpoint('decided', attempt, session);

    for (const customerId of decision.customerIds) {
      if (!(await touchActiveCustomer(customerId, session))) {
        throw new FinancialIntegrityError('customer');
      }
    }
    await checkpoint('customers', attempt, session);

    const amount = fromStoredMinor(amountMinor);
    const changes = new Map<string, BalanceChange>();
    const writes = [
      ...(record.sourceAccountId === null
        ? []
        : [{ id: record.sourceAccountId, apply: debitActiveAccount }]),
      ...(record.destinationAccountId === null
        ? []
        : [{ id: record.destinationAccountId, apply: creditActiveAccount }]),
    ].sort((left, right) => byAscendingId(left.id, right.id));
    for (const write of writes) {
      const change = await write.apply(write.id, amount, session);
      if (change === undefined) throw new FinancialIntegrityError('account');
      changes.set(write.id.toHexString(), change);
    }
    await checkpoint('accounts', attempt, session);

    // Snapshots: the source first (the model requires it), whatever the write order.
    const snapshots = [record.sourceAccountId, record.destinationAccountId]
      .filter((id): id is ObjectId => id !== null)
      .map((accountId) => {
        const change = changes.get(accountId.toHexString());
        if (change === undefined) throw new FinancialIntegrityError('snapshot');
        return { accountId, ...change };
      });
    const createdAt = new Date(now().getTime());
    const [created] = await TransactionModel.create(
      [
        {
          transactionNumber,
          type: operation,
          sourceAccountId: record.sourceAccountId,
          destinationAccountId: record.destinationAccountId,
          amountMinor,
          balanceSnapshots: snapshots,
          performedBy: record.performedBy,
          idempotencyKey: record.idempotencyKey,
          requestFingerprint: fingerprint,
          description,
          // The injected clock stamps the record (the demo back-dates its history); Mongoose types the
          // timestamp field with an internal Date brand that no ordinary Date satisfies.
          // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
          createdAt,
        },
      ],
      { session },
    );
    if (created === undefined) throw new FinancialIntegrityError('ledger');
    await checkpoint('ledger', attempt, session);

    await writeAudit(
      {
        action: `transaction.${operation}`,
        actorId,
        entityId: created._id,
        changes: {
          transactionNumber: { to: transactionNumber },
          ...(record.sourceAccountId === null
            ? {}
            : { sourceAccountId: { to: record.sourceAccountId } }),
          ...(record.destinationAccountId === null
            ? {}
            : { destinationAccountId: { to: record.destinationAccountId } }),
          amountMinor: { to: String(amount) },
        },
        requestId,
      },
      session,
    );
    await checkpoint('audit', attempt, session);

    const executed = await FinancialOperationModel.updateOne(
      { _id: record._id, status: 'pending' },
      { $set: { status: 'executed', transactionId: created._id, resolvedAt: now() } },
      { session },
    );
    if (executed.matchedCount !== 1) throw new FinancialIntegrityError('record');
    await checkpoint('record', attempt, session);
    return { kind: 'executed', transactionId: created._id, replayed: false };
  }

  /** The stored result of a terminal record; `undefined` while it is pending. */
  function terminalOutcome(record: FullRecord): Outcome | undefined {
    switch (record.status) {
      case 'executed':
        if (record.transactionId === null) throw new FinancialIntegrityError('record');
        return { kind: 'executed', transactionId: record.transactionId, replayed: true };
      case 'rejected':
        if (record.rejectionCode === null) throw new FinancialIntegrityError('record');
        return { kind: 'rejected', code: record.rejectionCode };
      case 'cancelled':
        return { kind: 'cancelled' };
      case 'pending':
        return undefined;
    }
  }

  async function answerOf(
    outcome: Outcome,
    permissions: ReadonlySet<string>,
  ): Promise<ExecutionAnswer> {
    if (outcome.kind === 'rejected') throw rejectionError(outcome.code);
    if (outcome.kind === 'cancelled') throw operationCancelled();
    const transaction = await TransactionModel.findById(
      outcome.transactionId,
      TRANSACTION_PROJECTION,
    ).lean();
    if (transaction === null) throw new FinancialIntegrityError('ledger');
    const [presented] = await presentTransactions([transaction], permissions);
    if (presented === undefined) throw new FinancialIntegrityError('ledger');
    return { transaction: presented, replayed: outcome.replayed };
  }

  /**
   * Runs one execution and answers it. After exhausted conflicts or a ledger key
   * collision, the record is read again outside the aborted transaction, so that a
   * duplicate of a request that committed meanwhile receives its result (BR-IDM-06).
   */
  async function execute(
    requester: AuthenticatedActor,
    requestId: string,
    load: (
      session: ClientSession,
    ) => Promise<{ record: FullRecord; permissions: ReadonlySet<string> }>,
    reload: () => Promise<FullRecord | null>,
  ): Promise<ExecutionAnswer> {
    let outcome: Outcome | undefined;
    let permissions: ReadonlySet<string> = requester.permissions;
    let attempt = 0;
    // Whether a load of this request confirmed the live session, the employee, and the
    // permission: only then may a terminal record found after the transaction gave up
    // be answered (BR-IDM-04, review G1 finding 4).
    const progress = { confirmed: false };
    try {
      outcome = await runTransactionWithIdentifier(
        provider,
        'TRX',
        async (session, transactionNumber) => {
          attempt += 1;
          const loaded = await load(session);
          permissions = loaded.permissions;
          progress.confirmed = true;
          return (
            terminalOutcome(loaded.record) ??
            settlePending(
              loaded.record,
              requester.employee._id.toHexString(),
              requestId,
              session,
              transactionNumber,
              attempt,
            )
          );
        },
      );
    } catch (error) {
      if (error instanceof IdentifierGenerationError) throw identifierFailed();
      if (!isConcurrencyFailure(error) || !progress.confirmed) throw error;
      const fresh = await reload();
      outcome = fresh === null ? undefined : terminalOutcome(fresh);
      if (outcome === undefined) throw error;
    }
    return answerOf(outcome, permissions);
  }

  async function present(
    id: ObjectId,
    performedBy: ObjectId,
    permissions: ReadonlySet<string>,
  ): Promise<FinancialOperationDto> {
    const stored = await FinancialOperationModel.findOne(
      { _id: id, performedBy },
      OPERATION_PROJECTION,
    ).lean<StoredOperation>();
    if (stored === null) throw operationNotFound();
    return presentOperation(stored, permissions);
  }

  async function presentOperation(
    stored: StoredOperation,
    permissions: ReadonlySet<string>,
  ): Promise<FinancialOperationDto> {
    const accountIds = [stored.sourceAccountId, stored.destinationAccountId].filter(
      (id): id is ObjectId => id !== null,
    );
    const accountNumbers =
      permissions.has('accounts.view') && accountIds.length > 0
        ? new Map(
            (
              await AccountModel.find(
                { _id: odm.trusted({ $in: accountIds }) },
                { accountNumber: 1 },
              ).lean()
            ).map((account) => [account._id.toHexString(), account.accountNumber]),
          )
        : undefined;
    const transaction =
      stored.transactionId === null
        ? null
        : await TransactionModel.findById(stored.transactionId, { transactionNumber: 1 }).lean();
    return toFinancialOperation(stored, {
      ...(accountNumbers === undefined ? {} : { accountNumbers }),
      ...(transaction === null ? {} : { transactionNumber: transaction.transactionNumber }),
    });
  }

  /** Cancels the pending record in `session`, with its audit entry; terminal ones stay. */
  async function cancelRecord(
    record: FullRecord,
    actorId: string,
    requestId: string,
    session: ClientSession,
  ): Promise<void> {
    if (record.status !== 'pending') return;
    const cancelled = await FinancialOperationModel.updateOne(
      { _id: record._id, status: 'pending' },
      { $set: { status: 'cancelled', resolvedAt: now() } },
      { session },
    );
    if (cancelled.matchedCount !== 1) throw new FinancialIntegrityError('record');
    await writeAudit(
      {
        action: 'transaction.cancelled',
        actorId,
        entityId: record._id,
        changes: { status: { from: 'pending', to: 'cancelled' } },
        requestId,
      },
      session,
    );
  }

  return {
    /**
     * API-51: registers the request under the employee's key (R1). The same key and
     * payload answer the existing record in whatever state it is (replay); another
     * payload is `IDEMPOTENCY_KEY_CONFLICT`; a tombstone is `OPERATION_CANCELLED`; any
     * other pending record of the employee is `UNRESOLVED_OPERATION_EXISTS` (FD-02).
     */
    async register(
      requester: AuthenticatedActor,
      key: string,
      input: FinancialRequestInput,
    ): Promise<RegistrationAnswer> {
      const request = normalizeRequest(input);
      const attempt = () =>
        runInTransaction(provider, async (session) => {
          const actor = await confirmLiveActor(
            requester,
            [OPERATION_PERMISSIONS[request.operation]],
            now(),
            session,
          );
          const performedBy = requester.employee._id;
          const existing = await findByKey(performedBy, key, session);
          if (existing !== null) {
            if (existing.requestFingerprint === null) throw operationCancelled();
            if (existing.requestFingerprint !== request.fingerprint) throw keyConflict();
            return { id: existing._id, replayed: true, permissions: actor.permissions };
          }
          const pending = await FinancialOperationModel.exists({
            performedBy,
            status: 'pending',
          }).session(session);
          if (pending !== null) throw unresolvedOperationExists();
          const createdAt = new Date(now().getTime());
          const [created] = await FinancialOperationModel.create(
            [
              {
                performedBy,
                idempotencyKey: key,
                requestFingerprint: request.fingerprint,
                operation: request.operation,
                sourceAccountId: request.sourceAccountId,
                destinationAccountId: request.destinationAccountId,
                amountMinor: toStoredMinor(request.amountMinor),
                currency: CURRENCY,
                description: request.description,
                status: 'pending',
                // The injected clock stamps the record (the demo back-dates its history); Mongoose types the
                // timestamp field with an internal Date brand that no ordinary Date satisfies.
                // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
                createdAt,
              },
            ],
            { session },
          );
          if (created === undefined) throw new FinancialIntegrityError('record');
          return { id: created._id, replayed: false, permissions: actor.permissions };
        });

      let registered: Awaited<ReturnType<typeof attempt>>;
      try {
        registered = await attempt();
      } catch (error) {
        // M1: either unique index can report the collision; a new attempt reads the
        // committed winner and answers from it (replay, conflict, or another pending).
        if (duplicateKeyFields(error) === undefined) throw error;
        try {
          registered = await attempt();
        } catch (again) {
          // A second collision on the key means the winner is still in flight: non-final.
          if (isIdempotencyKeyCollision(again)) throw concurrentModification();
          if (duplicateKeyFields(again) !== undefined) throw unresolvedOperationExists();
          throw again;
        }
      }
      return {
        operation: await present(registered.id, requester.employee._id, registered.permissions),
        replayed: registered.replayed,
      };
    },

    /** API-52: the employee's own pending operation, or `null` (at most one, FD-02). */
    async pending(requester: AuthenticatedActor): Promise<FinancialOperationDto | null> {
      const stored = await FinancialOperationModel.findOne(
        { performedBy: requester.employee._id, status: 'pending' },
        OPERATION_PROJECTION,
      ).lean<StoredOperation>();
      return stored === null ? null : presentOperation(stored, requester.permissions);
    },

    /**
     * API-25 to 27: executes the registered record of this key, if its payload is the
     * one presented (R2). The route already checked the operation's permission; it is
     * confirmed again on current data inside the transaction.
     */
    executeByKey(
      requester: AuthenticatedActor,
      key: string,
      input: FinancialRequestInput,
      requestId: string,
    ): Promise<ExecutionAnswer> {
      const request = normalizeRequest(input);
      const performedBy = requester.employee._id;
      return execute(
        requester,
        requestId,
        async (session) => {
          const actor = await confirmLiveActor(
            requester,
            [OPERATION_PERMISSIONS[request.operation]],
            now(),
            session,
          );
          const record = await findByKey(performedBy, key, session);
          if (record === null) throw operationNotRegistered();
          if (
            record.requestFingerprint !== null &&
            record.requestFingerprint !== request.fingerprint
          ) {
            throw keyConflict();
          }
          return { record, permissions: actor.permissions };
        },
        () => findByKey(performedBy, key, null),
      );
    },

    /**
     * API-53: executes the employee's own record by ID, from its stored payload (R3);
     * requires the operation's permission now (FD-03). Used for recovery (TXN-03) after
     * the employee's explicit confirmation (FD-04).
     */
    executeById(
      requester: AuthenticatedActor,
      id: ObjectId,
      requestId: string,
    ): Promise<ExecutionAnswer> {
      const performedBy = requester.employee._id;
      return execute(
        requester,
        requestId,
        async (session) => {
          const record = await findOwn(performedBy, id, session);
          if (record === null) throw operationNotFound();
          const actor =
            record.operation === null
              ? await confirmLiveEmployee(requester, now(), session)
              : await confirmLiveActor(
                  requester,
                  [OPERATION_PERMISSIONS[record.operation]],
                  now(),
                  session,
                );
          return { record, permissions: actor.permissions };
        },
        () => findOwn(performedBy, id, null),
      );
    },

    /**
     * API-54: cancels the employee's own pending record (R7, FD-03). Authentication
     * only: a cancellation moves no money. A terminal record is answered unchanged, so
     * the client learns which outcome won; an executed one is never reversed.
     */
    async cancelById(
      requester: AuthenticatedActor,
      id: ObjectId,
      requestId: string,
    ): Promise<FinancialOperationDto> {
      const performedBy = requester.employee._id;
      const permissions = await runInTransaction(provider, async (session) => {
        const actor = await confirmLiveEmployee(requester, now(), session);
        const record = await findOwn(performedBy, id, session);
        if (record === null) throw operationNotFound();
        await cancelRecord(record, actor.employeeId, requestId, session);
        return actor.permissions;
      });
      return present(id, performedBy, permissions);
    },

    /**
     * API-55: cancels by key, for a registration whose answer was lost (R7, review H2).
     * An existing record is handled as API-54; a key without a record receives a
     * `cancelled` tombstone, so a registration that arrives later is refused.
     */
    async cancelByKey(
      requester: AuthenticatedActor,
      key: string,
      requestId: string,
    ): Promise<FinancialOperationDto> {
      const performedBy = requester.employee._id;
      const attempt = () =>
        runInTransaction(provider, async (session) => {
          const actor = await confirmLiveEmployee(requester, now(), session);
          const record = await findByKey(performedBy, key, session);
          if (record !== null) {
            await cancelRecord(record, actor.employeeId, requestId, session);
            return { id: record._id, permissions: actor.permissions };
          }
          const tombstone = new FinancialOperationModel({
            performedBy,
            idempotencyKey: key,
            status: 'cancelled',
            resolvedAt: now(),
          });
          await tombstone.save({ session });
          await writeAudit(
            {
              action: 'transaction.cancelled',
              actorId: actor.employeeId,
              entityId: tombstone._id,
              changes: { status: { to: 'cancelled' } },
              requestId,
            },
            session,
          );
          return { id: tombstone._id, permissions: actor.permissions };
        });
      let cancelled: Awaited<ReturnType<typeof attempt>>;
      try {
        cancelled = await attempt();
      } catch (error) {
        // A registration of the same key committed first: cancel that record instead.
        if (duplicateKeyFields(error) === undefined) throw error;
        try {
          cancelled = await attempt();
        } catch (again) {
          // Still colliding: non-final; the employee repeats the cancellation.
          if (duplicateKeyFields(again) !== undefined) throw concurrentModification();
          throw again;
        }
      }
      return present(cancelled.id, performedBy, cancelled.permissions);
    },
  };
}

export type FinancialService = ReturnType<typeof createFinancialService>;
