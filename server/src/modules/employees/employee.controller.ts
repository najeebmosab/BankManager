/** HTTP handling of API-28 to 33: validation and response shape. */
import type { Request, RequestHandler } from 'express';
import { sendSuccess } from '../../shared/envelope.js';
import { sendPage } from '../../shared/list-query.js';
import { Types } from '../../shared/odm.js';
import { parseInput } from '../../shared/validation.js';
import { emptyQuerySchema } from '../auth/auth.schemas.js';
import { requireActor } from '../auth/identity.js';
import {
  createEmployeeBodySchema,
  employeeIdParamsSchema,
  employeeListQuerySchema,
  employeeRoleBodySchema,
  employeeStatusBodySchema,
  updateEmployeeBodySchema,
} from './employee.schemas.js';
import type { EmployeeService } from './employee.service.js';

const withoutQuery = (req: Request) => parseInput(emptyQuerySchema, req.query, 'query');

const employeeIdOf = (req: Request) =>
  new Types.ObjectId(parseInput(employeeIdParamsSchema, req.params, 'query').id);

export function createEmployeeController(employees: EmployeeService) {
  const list: RequestHandler = async (req, res) => {
    const query = parseInput(employeeListQuerySchema, req.query, 'query');
    const { data, pagination } = await employees.list(requireActor(res), query);
    sendPage(res, data, pagination);
  };

  const get: RequestHandler = async (req, res) => {
    withoutQuery(req);
    sendSuccess(res, await employees.get(requireActor(res), employeeIdOf(req)));
  };

  const create: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const input = parseInput(createEmployeeBodySchema, req.body);
    sendSuccess(res, await employees.create(requireActor(res), input, res.locals.requestId), 201);
  };

  const update: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const employeeId = employeeIdOf(req);
    const input = parseInput(updateEmployeeBodySchema, req.body);
    sendSuccess(
      res,
      await employees.update(requireActor(res), employeeId, input, res.locals.requestId),
    );
  };

  const changeStatus: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const employeeId = employeeIdOf(req);
    const { status } = parseInput(employeeStatusBodySchema, req.body);
    sendSuccess(
      res,
      await employees.changeStatus(requireActor(res), employeeId, status, res.locals.requestId),
    );
  };

  const assignRole: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const employeeId = employeeIdOf(req);
    const { roleId } = parseInput(employeeRoleBodySchema, req.body);
    sendSuccess(
      res,
      await employees.assignRole(
        requireActor(res),
        employeeId,
        new Types.ObjectId(roleId),
        res.locals.requestId,
      ),
    );
  };

  return { list, get, create, update, changeStatus, assignRole };
}
