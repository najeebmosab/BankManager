import { z } from 'zod';
import { healthResponseSchema } from '../modules/health/health.schema.js';
import { errorResponseSchema } from '../shared/envelope.js';

function jsonContent(schema: z.ZodType) {
  const jsonSchema = z.toJSONSchema(schema, { target: 'draft-2020-12' });
  delete jsonSchema.$schema;
  return { 'application/json': { schema: jsonSchema } };
}

/** Describes implemented endpoints only. Each stage adds the endpoints it delivers. */
export function buildOpenApiDocument() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'BankManager API',
      version: '0.1.0',
      description: 'Educational system using simulated money and synthetic data only.',
    },
    paths: {
      '/health': {
        get: {
          operationId: 'getHealth',
          summary: 'Application liveness',
          tags: ['Health'],
          security: [],
          responses: {
            '200': {
              description: 'The application is running.',
              content: jsonContent(healthResponseSchema),
            },
            '500': {
              description: 'Unexpected failure.',
              content: jsonContent(errorResponseSchema),
            },
          },
        },
      },
    },
  };
}
