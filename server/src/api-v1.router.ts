import { Router } from 'express';

export const API_V1_PATH = '/api/v1';

/**
 * Mount point for versioned business routes. It is intentionally empty until the
 * stage that delivers the first module.
 */
export function apiV1Router(): Router {
  return Router();
}
