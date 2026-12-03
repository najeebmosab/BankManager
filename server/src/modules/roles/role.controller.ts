/** HTTP handling of API-34 to 39: validation and response shape. */
import type { Request, RequestHandler } from 'express';
import { sendSuccess } from '../../shared/envelope.js';
import { forbidden } from '../../shared/errors.js';
import { sendPage } from '../../shared/list-query.js';
import { Types } from '../../shared/odm.js';
import { parseInput } from '../../shared/validation.js';
import { emptyBodySchema, emptyQuerySchema } from '../auth/auth.schemas.js';
import { requireActor } from '../auth/identity.js';
import type { PermissionKey } from './permission-catalog.js';
import { permissionCatalogDto } from './role.dto.js';
import {
  assignableQuerySchema,
  createRoleBodySchema,
  roleIdParamsSchema,
  roleListQuerySchema,
  updateRoleBodySchema,
} from './role.schemas.js';
import type { RoleService } from './role.service.js';

const withoutQuery = (req: Request) => parseInput(emptyQuerySchema, req.query, 'query');

export const roleIdOf = (req: Request) =>
  new Types.ObjectId(parseInput(roleIdParamsSchema, req.params, 'query').id);

export function createRoleController(roles: RoleService) {
  /**
   * API-34 has two documented modes with different permissions, so its route declares
   * authentication and this handler requires the mode's key before anything else.
   */
  const list: RequestHandler = async (req, res) => {
    const actor = requireActor(res);
    const assignableMode = Object.hasOwn(req.query, 'assignable');
    const required: PermissionKey = assignableMode ? 'employees.assignRole' : 'roles.view';
    if (!actor.permissions.has(required)) throw forbidden();
    if (assignableMode) {
      parseInput(assignableQuerySchema, req.query, 'query');
      sendSuccess(res, await roles.assignable(actor));
      return;
    }
    const query = parseInput(roleListQuerySchema, req.query, 'query');
    const { data, pagination } = await roles.list(actor, query);
    sendPage(res, data, pagination);
  };

  const permissions: RequestHandler = (req, res) => {
    withoutQuery(req);
    sendSuccess(res, permissionCatalogDto());
  };

  const get: RequestHandler = async (req, res) => {
    withoutQuery(req);
    sendSuccess(res, await roles.get(requireActor(res), roleIdOf(req)));
  };

  const create: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const input = parseInput(createRoleBodySchema, req.body);
    sendSuccess(res, await roles.create(requireActor(res), input, res.locals.requestId), 201);
  };

  const update: RequestHandler = async (req, res) => {
    withoutQuery(req);
    const roleId = roleIdOf(req);
    const input = parseInput(updateRoleBodySchema, req.body);
    sendSuccess(res, await roles.update(requireActor(res), roleId, input, res.locals.requestId));
  };

  const remove: RequestHandler = async (req, res) => {
    withoutQuery(req);
    parseInput(emptyBodySchema, req.body);
    await roles.remove(requireActor(res), roleIdOf(req), res.locals.requestId);
    sendSuccess(res, {});
  };

  return { list, permissions, get, create, update, remove };
}
