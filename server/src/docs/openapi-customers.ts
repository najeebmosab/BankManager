/**
 * API-09 to 13 in the API document (Stage 06). Request bodies and query parameters come
 * from the validation schemas that the routes apply; responses from strict schemas.
 */
import { z } from 'zod';
import {
  customerDetailSchema,
  customerListItemSchema,
  customerSchema,
} from '../modules/customers/customer.dto.js';
import {
  createCustomerBodySchema,
  customerListQuerySchema,
  customerStatusBodySchema,
  updateCustomerBodySchema,
} from '../modules/customers/customer.schemas.js';
import type { AdministrationOperation, ErrorsByStatus } from './openapi-administration.js';

const FORBIDDEN: ErrorsByStatus = { 403: ['FORBIDDEN'] };
const NOT_FOUND: ErrorsByStatus = { 404: ['CUSTOMER_NOT_FOUND'] };
const DUPLICATE: ErrorsByStatus = { 409: ['DUPLICATE_NATIONAL_ID'] };

const MUTATION_ANSWER =
  ' The answer is the full record for an actor holding customers.view, otherwise only an acknowledgement (id, customerNumber, status, updatedAt) without personal information';

export const CUSTOMER_OPERATIONS: Readonly<
  Record<string, Readonly<Record<string, AdministrationOperation>>>
> = {
  '/api/v1/customers': {
    get: {
      operationId: 'listCustomers',
      summary:
        'List and search customers. The search is an escaped, case-insensitive prefix match on number, names, email, and phone; a national ID matches only as the whole nine digits. The national ID is masked; no address or date of birth',
      tag: 'Customers',
      permission: 'customers.view',
      query: customerListQuerySchema,
      data: z.array(customerListItemSchema),
      paginated: true,
      errors: [FORBIDDEN],
    },
    post: {
      operationId: 'createCustomer',
      summary: `Create an active customer with a generated number.${MUTATION_ANSWER}`,
      tag: 'Customers',
      permission: 'customers.create',
      body: createCustomerBodySchema,
      status: 201,
      data: customerSchema,
      errors: [FORBIDDEN, DUPLICATE, { 500: ['IDENTIFIER_GENERATION_FAILED'] }],
    },
  },
  '/api/v1/customers/{id}': {
    get: {
      operationId: 'getCustomer',
      summary: 'View one customer in full. Embeds no accounts, transactions, or audit data',
      tag: 'Customers',
      permission: 'customers.view',
      path: 'id',
      data: customerDetailSchema,
      errors: [FORBIDDEN, NOT_FOUND],
    },
    patch: {
      operationId: 'updateCustomer',
      summary: `Edit customer information in any status; an unchanged request changes nothing. expectedUpdatedAt must equal the record's current updatedAt, otherwise 409 CONCURRENT_MODIFICATION and nothing is changed (optimistic concurrency).${MUTATION_ANSWER}`,
      tag: 'Customers',
      permission: 'customers.update',
      path: 'id',
      body: updateCustomerBodySchema,
      data: customerSchema,
      errors: [FORBIDDEN, NOT_FOUND, DUPLICATE],
    },
  },
  '/api/v1/customers/{id}/status': {
    patch: {
      operationId: 'changeCustomerStatus',
      summary: `Suspend, reactivate, or deactivate a customer. Accounts are not changed.${MUTATION_ANSWER}`,
      tag: 'Customers',
      permission: 'customers.manageStatus',
      path: 'id',
      body: customerStatusBodySchema,
      data: customerSchema,
      errors: [
        FORBIDDEN,
        NOT_FOUND,
        { 409: ['INVALID_STATUS_TRANSITION', 'CUSTOMER_HAS_OPEN_ACCOUNTS'] },
      ],
    },
  },
};
