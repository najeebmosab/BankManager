import { type RequestHandler, Router } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { allowMiddleware, declareAccess, PUBLIC_ACCESS } from '../shared/route-access.js';
import { buildOpenApiDocument } from './openapi.js';

export const OPENAPI_PATH = '/api/openapi.json';
export const DOCS_PATH = '/api/docs';

/** Swagger UI needs its own assets and inline styles. Scripts stay same-origin only. */
const docsContentSecurityPolicy = helmet.contentSecurityPolicy({
  useDefaults: false,
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", 'data:'],
    objectSrc: ["'none'"],
    baseUri: ["'none'"],
    formAction: ["'none'"],
    frameAncestors: ["'none'"],
  },
});

/** The only paths served under DOCS_PATH. Stock swagger-ui-dist pages are excluded. */
const DOCS_FILES = new Set([
  '/',
  '/swagger-ui-init.js',
  '/swagger-ui.css',
  '/swagger-ui-bundle.js',
  '/swagger-ui-standalone-preset.js',
  '/favicon-16x16.png',
  '/favicon-32x32.png',
]);

const onlyDocumentationFiles: RequestHandler = (req, _res, next) => {
  const isRead = req.method === 'GET' || req.method === 'HEAD';
  // `next('router')` leaves this router, so everything else ends as a standard 404.
  next(isRead && DOCS_FILES.has(req.path) ? undefined : 'router');
};

/** Technical documentation routes, outside the approved application endpoints (OI-14). */
export function docsRouter(): Router {
  const router = Router();
  const document = buildOpenApiDocument();

  router.get(OPENAPI_PATH, declareAccess(PUBLIC_ACCESS), (_req, res) => {
    res.json(document);
  });

  // `setup` also prepares the initializer script that `serve` returns.
  const page = swaggerUi.setup(undefined, {
    customSiteTitle: 'BankManager API',
    // `validatorUrl: null` stops Swagger UI from calling an external validator.
    swaggerOptions: { url: OPENAPI_PATH, validatorUrl: null },
  });

  // Mounted middleware, limited to the listed documentation files.
  router.use(
    DOCS_PATH,
    ...[onlyDocumentationFiles, docsContentSecurityPolicy, ...swaggerUi.serve].map(allowMiddleware),
  );
  router.get(DOCS_PATH, declareAccess(PUBLIC_ACCESS), page);

  return router;
}
