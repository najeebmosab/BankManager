/** HTTP handling of API-48 and API-49. */
import type { RequestHandler } from 'express';
import { sendSuccess } from '../../shared/envelope.js';
import { parseInput } from '../../shared/validation.js';
import { emptyQuerySchema } from '../auth/auth.schemas.js';
import { requireActor } from '../auth/identity.js';
import { updateSettingsBodySchema } from './settings.schemas.js';
import type { SettingsService } from './settings.service.js';

export function createSettingsController(settings: SettingsService) {
  const get: RequestHandler = async (req, res) => {
    parseInput(emptyQuerySchema, req.query, 'query');
    sendSuccess(res, await settings.get(requireActor(res)));
  };

  const update: RequestHandler = async (req, res) => {
    parseInput(emptyQuerySchema, req.query, 'query');
    const input = parseInput(updateSettingsBodySchema, req.body);
    sendSuccess(res, await settings.update(requireActor(res), input, res.locals.requestId));
  };

  return { get, update };
}
