/** HTTP handling of API-40 to 42: query validation and the response envelope. */
import type { RequestHandler } from 'express';
import { sendSuccess } from '../../shared/envelope.js';
import { parseInput } from '../../shared/validation.js';
import { emptyQuerySchema } from '../auth/auth.schemas.js';
import { requireActor } from '../auth/identity.js';
import { activityQuerySchema, recentTransactionsQuerySchema } from './dashboard.schemas.js';
import type { DashboardService } from './dashboard.service.js';

export function createDashboardController(dashboard: DashboardService) {
  const summary: RequestHandler = async (req, res) => {
    parseInput(emptyQuerySchema, req.query, 'query');
    sendSuccess(res, await dashboard.summary(requireActor(res).permissions));
  };

  const activity: RequestHandler = async (req, res) => {
    const query = parseInput(activityQuerySchema, req.query, 'query');
    sendSuccess(res, await dashboard.activity(query));
  };

  const recentTransactions: RequestHandler = async (req, res) => {
    const query = parseInput(recentTransactionsQuerySchema, req.query, 'query');
    sendSuccess(res, await dashboard.recentTransactions(query, requireActor(res).permissions));
  };

  return { summary, activity, recentTransactions };
}
