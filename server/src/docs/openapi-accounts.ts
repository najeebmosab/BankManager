/**
 * API-14 and API-16 to 22 in the API document (Stage 07). Request bodies and query
 * parameters come from the validation schemas that the routes apply; responses from
 * strict schemas.
 */
import { z } from 'zod';
import { accountDetailSchema, accountSchema } from '../modules/accounts/account.dto.js';
import {
  accountHistoryQuerySchema,
  accountListQuerySchema,
  customerAccountListQuerySchema,
  openAccountBodySchema,
} from '../modules/accounts/account.schemas.js';
import { transactionSchema } from '../modules/transactions/transaction.dto.js';
import type { AdministrationOperation, ErrorsByStatus } from './openapi-administration.js';

const FORBIDDEN: ErrorsByStatus = { 403: ['FORBIDDEN'] };
const ACCOUNT_NOT_FOUND: ErrorsByStatus = { 404: ['ACCOUNT_NOT_FOUND'] };

const MUTATION_ANSWER =
  ' The answer is the account for an actor holding accounts.view, with the customer summary only with customers.view as well; otherwise only an acknowledgement (id, accountNumber, status, updatedAt)';

const statusChange = (
  operationId: string,
  summary: string,
  permission: string,
  conflicts: readonly string[],
): AdministrationOperation => ({
  operationId,
  summary: `${summary}. The customer status is not consulted.${MUTATION_ANSWER}`,
  tag: 'Accounts',
  permission,
  path: 'id',
  data: accountSchema,
  errors: [FORBIDDEN, ACCOUNT_NOT_FOUND, { 409: conflicts }],
});

export const ACCOUNT_OPERATIONS: Readonly<
  Record<string, Readonly<Record<string, AdministrationOperation>>>
> = {
  '/api/v1/customers/{id}/accounts': {
    get: {
      operationId: 'listCustomerAccounts',
      summary: "List one customer's accounts, newest first by default",
      tag: 'Accounts',
      permission: 'customers.view and accounts.view',
      path: 'id',
      query: customerAccountListQuerySchema,
      data: z.array(accountDetailSchema),
      paginated: true,
      errors: [FORBIDDEN, { 404: ['CUSTOMER_NOT_FOUND'] }],
    },
  },
  '/api/v1/accounts': {
    get: {
      operationId: 'listAccounts',
      summary:
        'List accounts. The search is an escaped prefix match on the account number. The customer summary is included only with customers.view',
      tag: 'Accounts',
      permission: 'accounts.view',
      query: accountListQuerySchema,
      data: z.array(accountDetailSchema),
      paginated: true,
      errors: [FORBIDDEN],
    },
    post: {
      operationId: 'openAccount',
      summary: `Open a current or savings account with a zero balance for an active customer.${MUTATION_ANSWER}`,
      tag: 'Accounts',
      permission: 'accounts.create',
      body: openAccountBodySchema,
      status: 201,
      data: accountSchema,
      errors: [
        FORBIDDEN,
        { 404: ['CUSTOMER_NOT_FOUND'] },
        { 409: ['CUSTOMER_NOT_ACTIVE'] },
        { 500: ['IDENTIFIER_GENERATION_FAILED'] },
      ],
    },
  },
  '/api/v1/accounts/{id}': {
    get: {
      operationId: 'getAccount',
      summary: 'View one account. The customer summary is included only with customers.view',
      tag: 'Accounts',
      permission: 'accounts.view',
      path: 'id',
      data: accountDetailSchema,
      errors: [FORBIDDEN, ACCOUNT_NOT_FOUND],
    },
  },
  '/api/v1/accounts/{id}/freeze': {
    post: statusChange('freezeAccount', 'Freeze an active account', 'accounts.freeze', [
      'INVALID_STATUS_TRANSITION',
    ]),
  },
  '/api/v1/accounts/{id}/unfreeze': {
    post: statusChange('unfreezeAccount', 'Unfreeze a frozen account', 'accounts.unfreeze', [
      'INVALID_STATUS_TRANSITION',
    ]),
  },
  '/api/v1/accounts/{id}/close': {
    post: statusChange(
      'closeAccount',
      'Close an active account with a zero balance, permanently',
      'accounts.close',
      ['INVALID_STATUS_TRANSITION', 'ACCOUNT_BALANCE_NOT_ZERO'],
    ),
  },
  '/api/v1/accounts/{id}/transactions': {
    get: {
      operationId: 'listAccountTransactions',
      summary: "List an account's transactions, newest first by default; read only",
      tag: 'Accounts',
      permission: 'accounts.view and transactions.view',
      path: 'id',
      query: accountHistoryQuerySchema,
      data: z.array(transactionSchema),
      paginated: true,
      errors: [FORBIDDEN, ACCOUNT_NOT_FOUND],
    },
  },
};
