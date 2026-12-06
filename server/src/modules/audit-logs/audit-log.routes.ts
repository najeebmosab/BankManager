/** API-47 (10 §11): the one audit endpoint; it reads and nothing else. */
import type { RequestHandler } from 'express';
import type { ApiRoute } from '../../middlewares/route-registry.js';
import { parseInput } from '../../shared/validation.js';
import { sendPage } from '../../shared/list-query.js';
import { auditLogQuerySchema } from './audit-log.schemas.js';
import type { AuditLogService } from './audit-log.service.js';

export function auditLogRoutes(auditLogs: AuditLogService): ApiRoute[] {
  const list: RequestHandler = async (req, res) => {
    const query = parseInput(auditLogQuerySchema, req.query, 'query');
    const { data, pagination } = await auditLogs.list(query);
    sendPage(res, data, pagination);
  };
  return [
    {
      method: 'get',
      path: '/audit-logs',
      access: { kind: 'permissions', permissions: ['auditLogs.view'] },
      handlers: [list],
    },
  ];
}
