/**
 * API-15, API-23 to 27, and the financial operation endpoints API-51 to 55 in the API
 * document (Stage 08). Request bodies and query parameters come from the validation
 * schemas that the routes apply; responses from strict schemas.
 */
import { z } from 'zod';
import {
  financialOperationSchema,
  pendingOperationSchema,
} from '../modules/transactions/financial-operation.dto.js';
import { transactionSchema } from '../modules/transactions/transaction.dto.js';
import {
  customerTransactionQuerySchema,
  depositBodySchema,
  registerOperationBodySchema,
  transactionListQuerySchema,
  transferBodySchema,
  withdrawalBodySchema,
} from '../modules/transactions/transaction.schemas.js';
import type { AdministrationOperation, ErrorsByStatus } from './openapi-administration.js';

const FORBIDDEN: ErrorsByStatus = { 403: ['FORBIDDEN'] };
const KEY: ErrorsByStatus = { 400: ['IDEMPOTENCY_KEY_REQUIRED'] };
const OPERATION_NOT_FOUND: ErrorsByStatus = { 404: ['OPERATION_NOT_FOUND'] };
/** The definitive rejections that close an operation (FD-01 R4). */
const REJECTIONS: readonly ErrorsByStatus[] = [
  { 404: ['ACCOUNT_NOT_FOUND'] },
  { 409: ['ACCOUNT_NOT_ACTIVE', 'CUSTOMER_NOT_ACTIVE'] },
  { 422: ['INSUFFICIENT_BALANCE', 'BALANCE_LIMIT_EXCEEDED'] },
];
const STATIC: ErrorsByStatus = { 422: ['AMOUNT_EXCEEDS_LIMIT', 'SAME_ACCOUNT_TRANSFER'] };

const SNAPSHOTS = ' balanceSnapshots are included only with accounts.view';
const EXECUTION =
  'Moves the money of the operation registered under this key with this payload, or answers its stored result: the original transaction (Idempotent-Replayed: true), its definitive rejection, or OPERATION_CANCELLED. A key without a registered operation is OPERATION_NOT_REGISTERED.' +
  SNAPSHOTS;

const execution = (
  operationId: string,
  summary: string,
  permission: string,
  body: z.ZodType,
): AdministrationOperation => ({
  operationId,
  summary: `${summary}. ${EXECUTION}`,
  tag: 'Transactions',
  permission,
  body,
  status: 201,
  data: transactionSchema,
  idempotencyKey: true,
  replayHeader: true,
  errors: [
    FORBIDDEN,
    KEY,
    STATIC,
    ...REJECTIONS,
    { 409: ['IDEMPOTENCY_KEY_CONFLICT', 'OPERATION_NOT_REGISTERED', 'OPERATION_CANCELLED'] },
    { 500: ['IDENTIFIER_GENERATION_FAILED'] },
  ],
});

export const TRANSACTION_OPERATIONS: Readonly<
  Record<string, Readonly<Record<string, AdministrationOperation>>>
> = {
  '/api/v1/customers/{id}/transactions': {
    get: {
      operationId: 'listCustomerTransactions',
      summary: `List the transactions of every account of one customer, newest first by default; read only.${SNAPSHOTS}`,
      tag: 'Transactions',
      permission: 'customers.view and transactions.view',
      path: 'id',
      query: customerTransactionQuerySchema,
      data: z.array(transactionSchema),
      paginated: true,
      errors: [FORBIDDEN, { 404: ['CUSTOMER_NOT_FOUND'] }],
    },
  },
  '/api/v1/transactions': {
    get: {
      operationId: 'listTransactions',
      summary: `List transactions, newest first by default. The search is an escaped prefix match on the transaction number.${SNAPSHOTS}`,
      tag: 'Transactions',
      permission: 'transactions.view',
      query: transactionListQuerySchema,
      data: z.array(transactionSchema),
      paginated: true,
      errors: [FORBIDDEN],
    },
  },
  '/api/v1/transactions/{id}': {
    get: {
      operationId: 'getTransaction',
      summary: `View one transaction.${SNAPSHOTS}`,
      tag: 'Transactions',
      permission: 'transactions.view',
      path: 'id',
      data: transactionSchema,
      errors: [FORBIDDEN, { 404: ['TRANSACTION_NOT_FOUND'] }],
    },
  },
  '/api/v1/transactions/deposit': {
    post: execution(
      'deposit',
      'Deposit into an active account',
      'transactions.deposit',
      depositBodySchema,
    ),
  },
  '/api/v1/transactions/withdraw': {
    post: execution(
      'withdraw',
      'Withdraw from an active account, never below zero',
      'transactions.withdraw',
      withdrawalBodySchema,
    ),
  },
  '/api/v1/transactions/transfer': {
    post: execution(
      'transfer',
      'Transfer between two different active accounts',
      'transactions.transfer',
      transferBodySchema,
    ),
  },
  '/api/v1/transactions/operations': {
    post: {
      operationId: 'registerOperation',
      summary:
        'Register a deposit, withdrawal, or transfer under an idempotency key before it executes. The same key and payload answer the existing operation in its current state (Idempotent-Replayed: true); at most one pending operation per employee. The key and fingerprint are never returned; account numbers only with accounts.view',
      tag: 'Transactions',
      permission: "the operation's permission (transactions.deposit, .withdraw, or .transfer)",
      body: registerOperationBodySchema,
      status: 201,
      data: financialOperationSchema,
      idempotencyKey: true,
      replayHeader: true,
      errors: [
        FORBIDDEN,
        KEY,
        STATIC,
        {
          409: ['IDEMPOTENCY_KEY_CONFLICT', 'OPERATION_CANCELLED', 'UNRESOLVED_OPERATION_EXISTS'],
        },
      ],
    },
  },
  '/api/v1/transactions/operations/pending': {
    get: {
      operationId: 'getPendingOperation',
      summary:
        "The signed-in employee's own pending financial operation, or null. Never another employee's",
      tag: 'Transactions',
      permission: 'authentication only',
      data: pendingOperationSchema,
    },
  },
  '/api/v1/transactions/operations/cancel': {
    post: {
      operationId: 'cancelOperationByKey',
      summary:
        'Cancel the own operation of this key; a key without an operation receives a cancellation record, so that a registration arriving later is refused. Moves no money; an executed or rejected operation is answered unchanged',
      tag: 'Transactions',
      permission: 'authentication only (own operations)',
      data: financialOperationSchema,
      idempotencyKey: true,
      errors: [KEY],
    },
  },
  '/api/v1/transactions/operations/{id}/execute': {
    post: {
      operationId: 'executeOperation',
      summary: `Execute the own registered operation by ID, from its stored payload, or answer its stored result (Idempotent-Replayed: true for an executed one).${SNAPSHOTS}`,
      tag: 'Transactions',
      permission: "the operation's permission; own operations only",
      path: 'id',
      status: 201,
      data: transactionSchema,
      replayHeader: true,
      errors: [
        FORBIDDEN,
        OPERATION_NOT_FOUND,
        ...REJECTIONS,
        { 409: ['OPERATION_CANCELLED'] },
        { 500: ['IDENTIFIER_GENERATION_FAILED'] },
      ],
    },
  },
  '/api/v1/transactions/operations/{id}/cancel': {
    post: {
      operationId: 'cancelOperation',
      summary:
        'Cancel the own pending operation. Moves no money and never reverses an executed one: an executed or rejected operation is answered unchanged',
      tag: 'Transactions',
      permission: 'authentication only (own operations)',
      path: 'id',
      data: financialOperationSchema,
      errors: [OPERATION_NOT_FOUND],
    },
  },
};
