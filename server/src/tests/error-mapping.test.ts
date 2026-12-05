/** 10, section 1.3: transaction and database failures keep their stable codes. */
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../middlewares/error-handler.js';
import { requestId } from '../middlewares/request-id.js';
import { createLogger } from '../shared/logger.js';
import { MoneyError } from '../shared/money.js';
import { mongo } from '../shared/odm.js';
import { TransactionError } from '../shared/transaction-runner.js';
import { errorOf } from './support/auth-requests.js';

async function answerTo(error: Error) {
  const logLines: string[] = [];
  const app = express();
  app.use(requestId);
  app.get('/boom', () => {
    throw error;
  });
  app.use(errorHandler(createLogger('error', (line) => logLines.push(line))));
  return { response: await request(app).get('/boom'), log: logLines.join('\n') };
}

const cause = new Error('mongodb://user:secret-detail@127.0.0.1');
const named = (name: string) => Object.assign(new Error('secret-detail'), { name });

describe('error mapping', () => {
  it.each<[string, Error, number, string]>([
    [
      'an exhausted conflict',
      new TransactionError('CONCURRENT_MODIFICATION', { cause }),
      409,
      'CONCURRENT_MODIFICATION',
    ],
    [
      'an unknown commit',
      new TransactionError('TRANSACTION_OUTCOME_UNKNOWN', { cause }),
      503,
      'TRANSACTION_OUTCOME_UNKNOWN',
    ],
    ['a network failure', new mongo.MongoNetworkError('secret-detail'), 503, 'SERVICE_UNAVAILABLE'],
    [
      'a missing connection',
      new mongo.MongoNotConnectedError('secret-detail'),
      503,
      'SERVICE_UNAVAILABLE',
    ],
    ['no usable server', named('MongoServerSelectionError'), 503, 'SERVICE_UNAVAILABLE'],
    ['no server at all', named('MongooseServerSelectionError'), 503, 'SERVICE_UNAVAILABLE'],
    [
      'attempts used up because the database is unreachable',
      new TransactionError('CONCURRENT_MODIFICATION', {
        cause: new mongo.MongoNetworkError('secret-detail'),
      }),
      503,
      'SERVICE_UNAVAILABLE',
    ],
    [
      'a member that is not the primary',
      new mongo.MongoServerError({ message: 'secret-detail', code: 10107 }),
      503,
      'SERVICE_UNAVAILABLE',
    ],
    [
      'a sum outside the safe range (BR-LIM-03, Stage 09)',
      new MoneyError('AGGREGATE_OUT_OF_RANGE', 'secret-detail'),
      422,
      'AGGREGATE_OUT_OF_RANGE',
    ],
    [
      'any other escaped money error',
      new MoneyError('BALANCE_LIMIT_EXCEEDED', 'secret-detail'),
      500,
      'INTERNAL_ERROR',
    ],
    [
      'another database error',
      new mongo.MongoServerError({ message: 'secret-detail', code: 121 }),
      500,
      'INTERNAL_ERROR',
    ],
  ])('answers %s safely', async (_label, error, status, code) => {
    const { response, log } = await answerTo(error);

    expect(response.status).toBe(status);
    expect(errorOf(response).code).toBe(code);
    expect(response.text + log).not.toContain('secret-detail');
  });
});
