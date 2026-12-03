/** HTTP handling of API-09 to 13: validation and response shape. */
import type { Request, RequestHandler } from 'express';
import { sendSuccess } from '../../shared/envelope.js';
import { sendPage } from '../../shared/list-query.js';
import { Types } from '../../shared/odm.js';
import { parseInput } from '../../shared/validation.js';
import { emptyQuerySchema } from '../auth/auth.schemas.js';
import { requireActor } from '../auth/identity.js';
import {
  createCustomerBodySchema,
  customerIdParamsSchema,
  customerListQuerySchema,
  customerStatusBodySchema,
  updateCustomerBodySchema,
} from './customer.schemas.js';
import type { CustomerService } from './customer.service.js';

const withoutQuery = (req: Request) => parseInput(emptyQuerySchema, req.query, 'query');

/** A malformed ID is a validation error; a well-formed unknown one is not found. */
const customerIdOf = (req: Request) =>
  new Types.ObjectId(parseInput(customerIdParamsSchema, req.params, 'query').id);

export function createCustomerController(customers: CustomerService) {
  const list: RequestHandler = async (req, res) => {
    const query = parseInput(customerListQuerySchema, req.query, 'query');
    const { data, pagination } = await customers.list(query);
    sendPage(res, data, pagination);
  };

  const get: RequestHandler = async (req, res) => {
    withoutQuery(req);
    sendSuccess(res, await customers.get(customerIdOf(req)));
  };

  const create: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const input = parseInput(createCustomerBodySchema, req.body);
    sendSuccess(res, await customers.create(requireActor(res), input, res.locals.requestId), 201);
  };

  const update: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const customerId = customerIdOf(req);
    const input = parseInput(updateCustomerBodySchema, req.body);
    sendSuccess(
      res,
      await customers.update(requireActor(res), customerId, input, res.locals.requestId),
    );
  };

  const changeStatus: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const customerId = customerIdOf(req);
    const { status } = parseInput(customerStatusBodySchema, req.body);
    sendSuccess(
      res,
      await customers.changeStatus(requireActor(res), customerId, status, res.locals.requestId),
    );
  };

  return { list, get, create, update, changeStatus };
}
