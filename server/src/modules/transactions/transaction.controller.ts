/**
 * HTTP handling of API-15, API-23 to 27, and API-51 to 55: validation, the
 * `Idempotency-Key` header, the replay header, and the response shape.
 */
import type { Request, RequestHandler, Response } from 'express';
import { sendSuccess } from '../../shared/envelope.js';
import { AppError } from '../../shared/errors.js';
import { IdempotencyError, parseIdempotencyKey } from '../../shared/idempotency.js';
import { sendPage } from '../../shared/list-query.js';
import { Types } from '../../shared/odm.js';
import { parseInput } from '../../shared/validation.js';
import { emptyBodySchema, emptyQuerySchema } from '../auth/auth.schemas.js';
import { requireActor } from '../auth/identity.js';
import type { ExecutionAnswer, FinancialService } from './financial.service.js';
import {
  customerTransactionQuerySchema,
  depositBodySchema,
  idParamsSchema,
  registerOperationBodySchema,
  transactionListQuerySchema,
  transferBodySchema,
  withdrawalBodySchema,
} from './transaction.schemas.js';
import type { TransactionService } from './transaction.service.js';

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
export const REPLAYED_HEADER = 'Idempotent-Replayed';

const withoutQuery = (req: Request) => parseInput(emptyQuerySchema, req.query, 'query');
const withoutBody = (req: Request) => parseInput(emptyBodySchema, req.body);
const idOf = (req: Request) =>
  new Types.ObjectId(parseInput(idParamsSchema, req.params, 'query').id);

/** BR-IDM-01: missing → `IDEMPOTENCY_KEY_REQUIRED`; malformed → `VALIDATION_ERROR`. */
function keyOf(req: Request): string {
  try {
    return parseIdempotencyKey(req.get(IDEMPOTENCY_KEY_HEADER));
  } catch (error) {
    if (!(error instanceof IdempotencyError)) throw error;
    if (error.code === 'IDEMPOTENCY_KEY_REQUIRED') {
      throw new AppError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'An Idempotency-Key header is required.');
    }
    throw new AppError(400, 'VALIDATION_ERROR', 'The request is not valid.', [
      { field: IDEMPOTENCY_KEY_HEADER, message: 'Is not valid.' },
    ]);
  }
}

function sendExecution(res: Response, answer: ExecutionAnswer): void {
  if (answer.replayed) res.set(REPLAYED_HEADER, 'true');
  sendSuccess(res, answer.transaction, 201);
}

export function createTransactionController(
  transactions: TransactionService,
  financial: FinancialService,
) {
  const list: RequestHandler = async (req, res) => {
    const query = parseInput(transactionListQuerySchema, req.query, 'query');
    const { data, pagination } = await transactions.list(query, requireActor(res).permissions);
    sendPage(res, data, pagination);
  };

  const get: RequestHandler = async (req, res) => {
    withoutQuery(req);
    sendSuccess(res, await transactions.get(idOf(req), requireActor(res).permissions));
  };

  const listForCustomer: RequestHandler = async (req, res) => {
    const customerId = idOf(req);
    const query = parseInput(customerTransactionQuerySchema, req.query, 'query');
    const { data, pagination } = await transactions.listForCustomer(
      customerId,
      query,
      requireActor(res).permissions,
    );
    sendPage(res, data, pagination);
  };

  const deposit: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const key = keyOf(req);
    const body = parseInput(depositBodySchema, req.body);
    sendExecution(
      res,
      await financial.executeByKey(
        requireActor(res),
        key,
        { operation: 'deposit', ...body },
        res.locals.requestId,
      ),
    );
  };

  const withdraw: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const key = keyOf(req);
    const body = parseInput(withdrawalBodySchema, req.body);
    sendExecution(
      res,
      await financial.executeByKey(
        requireActor(res),
        key,
        { operation: 'withdrawal', ...body },
        res.locals.requestId,
      ),
    );
  };

  const transfer: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const key = keyOf(req);
    const body = parseInput(transferBodySchema, req.body);
    sendExecution(
      res,
      await financial.executeByKey(
        requireActor(res),
        key,
        { operation: 'transfer', ...body },
        res.locals.requestId,
      ),
    );
  };

  const register: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const key = keyOf(req);
    const body = parseInput(registerOperationBodySchema, req.body);
    const answer = await financial.register(requireActor(res), key, body);
    if (answer.replayed) res.set(REPLAYED_HEADER, 'true');
    sendSuccess(res, answer.operation, 201);
  };

  const pending: RequestHandler = async (req, res) => {
    withoutQuery(req);
    sendSuccess(res, { operation: await financial.pending(requireActor(res)) });
  };

  const executeById: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const id = idOf(req);
    withoutBody(req);
    sendExecution(res, await financial.executeById(requireActor(res), id, res.locals.requestId));
  };

  const cancelById: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const id = idOf(req);
    withoutBody(req);
    sendSuccess(res, await financial.cancelById(requireActor(res), id, res.locals.requestId));
  };

  const cancelByKey: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const key = keyOf(req);
    withoutBody(req);
    sendSuccess(res, await financial.cancelByKey(requireActor(res), key, res.locals.requestId));
  };

  return {
    list,
    get,
    listForCustomer,
    deposit,
    withdraw,
    transfer,
    register,
    pending,
    executeById,
    cancelById,
    cancelByKey,
  };
}
