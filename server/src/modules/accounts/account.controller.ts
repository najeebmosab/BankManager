/** HTTP handling of API-14 and API-16 to 22: validation and response shape. */
import type { Request, RequestHandler } from 'express';
import { sendSuccess } from '../../shared/envelope.js';
import { sendPage } from '../../shared/list-query.js';
import { Types } from '../../shared/odm.js';
import { parseInput } from '../../shared/validation.js';
import { emptyBodySchema, emptyQuerySchema } from '../auth/auth.schemas.js';
import { requireActor } from '../auth/identity.js';
import {
  accountHistoryQuerySchema,
  accountIdParamsSchema,
  accountListQuerySchema,
  customerAccountListQuerySchema,
  openAccountBodySchema,
} from './account.schemas.js';
import type { AccountService, AccountStatusChange } from './account.service.js';

const withoutQuery = (req: Request) => parseInput(emptyQuerySchema, req.query, 'query');

/** No body is defined for freeze, unfreeze, and close (10 §5): an empty one only. */
const withoutBody = (req: Request) => parseInput(emptyBodySchema, req.body);

/** A malformed ID is a validation error; a well-formed unknown one is not found. */
const idOf = (req: Request) =>
  new Types.ObjectId(parseInput(accountIdParamsSchema, req.params, 'query').id);

export function createAccountController(accounts: AccountService) {
  const list: RequestHandler = async (req, res) => {
    const query = parseInput(accountListQuerySchema, req.query, 'query');
    const { data, pagination } = await accounts.list(query, requireActor(res).permissions);
    sendPage(res, data, pagination);
  };

  const get: RequestHandler = async (req, res) => {
    withoutQuery(req);
    sendSuccess(res, await accounts.get(idOf(req), requireActor(res).permissions));
  };

  const listForCustomer: RequestHandler = async (req, res) => {
    const customerId = idOf(req);
    const query = parseInput(customerAccountListQuerySchema, req.query, 'query');
    const { data, pagination } = await accounts.listForCustomer(customerId, query);
    sendPage(res, data, pagination);
  };

  const history: RequestHandler = async (req, res) => {
    const accountId = idOf(req);
    const query = parseInput(accountHistoryQuerySchema, req.query, 'query');
    const { data, pagination } = await accounts.history(
      accountId,
      query,
      requireActor(res).permissions,
    );
    sendPage(res, data, pagination);
  };

  const open: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const input = parseInput(openAccountBodySchema, req.body);
    const answer = await accounts.open(
      requireActor(res),
      new Types.ObjectId(input.customerId),
      input.accountType,
      res.locals.requestId,
    );
    sendSuccess(res, answer, 201);
  };

  const changeStatus =
    (change: AccountStatusChange): RequestHandler =>
    async (req, res) => {
      withoutQuery(req);
      const accountId = idOf(req);
      withoutBody(req);
      sendSuccess(
        res,
        await accounts.changeStatus(requireActor(res), accountId, change, res.locals.requestId),
      );
    };

  return {
    list,
    get,
    listForCustomer,
    history,
    open,
    freeze: changeStatus('freeze'),
    unfreeze: changeStatus('unfreeze'),
    close: changeStatus('close'),
  };
}
