/** The demo entry routes (registered only with the demo profile). */
import type { Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import type { ApiRoute } from '../middlewares/route-registry.js';
import { createAuthService } from '../modules/auth/auth.service.js';
import type { AuthDependencies } from '../modules/auth/dependencies.js';
import { sendSuccess } from '../shared/envelope.js';
import type { Logger } from '../shared/logger.js';
import { parseInput } from '../shared/validation.js';
import { DEMO_PERSONA_KEYS, DEMO_PERSONAS, findPersona } from './personas.js';

const sessionBodySchema = z.strictObject({ persona: z.enum(DEMO_PERSONA_KEYS) });
const emptyQuery = z.strictObject({});

export function demoRoutes(auth: AuthDependencies, logger: Logger): ApiRoute[] {
  const service = createAuthService(auth, logger);

  const config: RequestHandler = (req: Request, res: Response) => {
    parseInput(emptyQuery, req.query, 'query');
    sendSuccess(res, {
      enabled: true,
      personas: DEMO_PERSONAS.map(({ key, title, summary }) => ({ key, title, summary })),
    });
  };

  const session: RequestHandler = async (req, res) => {
    parseInput(emptyQuery, req.query, 'query');
    const body = parseInput(sessionBodySchema, req.body);
    const persona = findPersona(body.persona);
    if (persona === undefined) return; // unreachable: the schema enumerates the keys
    const presented = auth.refreshCookie.read(req.headers.cookie);
    const verified = presented === undefined ? null : auth.refreshTokens.verify(presented);
    const { refresh, ...credentials } = await service.signInDemoPersona(persona.email, {
      presentedSessionId: verified?.sessionId,
      requestId: res.locals.requestId,
    });
    res.setHeader(
      'Set-Cookie',
      auth.refreshCookie.serialize(refresh.token, {
        rememberMe: refresh.rememberMe,
        expiresAt: refresh.expiresAt,
        now: auth.now(),
      }),
    );
    sendSuccess(res, credentials);
  };

  return [
    {
      method: 'get',
      path: '/demo/config',
      access: { kind: 'public', csrf: false },
      handlers: [config],
    },
    {
      method: 'post',
      path: '/demo/session',
      access: { kind: 'public', csrf: true },
      ipLimit: 'demoEntry',
      handlers: [session],
    },
  ];
}
