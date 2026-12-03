import { describe, expect, it } from 'vitest';
import { ApiError, sessionChangedError } from '@/lib/api-error';
import { adminFailureOf } from './admin-failure';

const refusal = (status: number, code: string, details?: { field: string; message: string }[]) =>
  new ApiError(status, code, 'Server text that is never shown.', 'req_1', details);

describe('administration failures', () => {
  it.each([
    ['a request discarded by a re-sign-in (R3-9)', sessionChangedError()],
    ['no answer', new ApiError(0, 'NETWORK_ERROR', 'Unreachable.')],
    ['an unknown outcome', refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN')],
    ['a server failure', refusal(500, 'INTERNAL_ERROR')],
    ['a thrown value that is not an API error', new Error('unexpected')],
  ])('never claims success or failure for %s', (_, error) => {
    const outcome = adminFailureOf(error);

    expect(outcome.failure.title).toBe('We could not confirm whether the change was saved');
    expect(outcome.failure.tone).toBe('warning');
    expect(outcome).toMatchObject({ blocking: true, reload: true });
  });

  it('puts DUPLICATE_EMAIL and DUPLICATE_ROLE_NAME on their fields', () => {
    expect(adminFailureOf(refusal(409, 'DUPLICATE_EMAIL')).failure.fieldErrors).toEqual([
      { field: 'email', message: 'Another employee already uses this email.' },
    ]);
    expect(adminFailureOf(refusal(409, 'DUPLICATE_ROLE_NAME')).failure.fieldErrors).toEqual([
      { field: 'name', message: 'A role with this name already exists.' },
    ]);
  });

  it('maps validation details to form fields without the server message text', () => {
    const outcome = adminFailureOf(
      refusal(400, 'VALIDATION_ERROR', [{ field: 'permissionKeys.0', message: 'Invalid value.' }]),
    );

    expect(outcome.failure.fieldErrors).toEqual([
      { field: 'permissionKeys', message: 'Invalid value.' },
    ]);
    expect(outcome.blocking).toBe(false);
  });

  it.each([
    ['LAST_ADMINISTRATOR', 409, true, false],
    ['SELF_OPERATION_FORBIDDEN', 403, true, false],
    ['PRIVILEGE_ESCALATION_DENIED', 403, true, false],
    ['INVALID_STATUS_TRANSITION', 409, true, true],
    ['ROLE_IN_USE', 409, true, true],
    ['PROTECTED_ROLE', 409, true, false],
    ['ROLE_NOT_FOUND', 404, false, true],
    ['CONCURRENT_MODIFICATION', 409, false, false],
  ])('%s has its own message', (code, status, blocking, reload) => {
    const outcome = adminFailureOf(refusal(status, code));

    expect(outcome).toMatchObject({ blocking, reload });
    expect(outcome.failure.message).toContain(`(${code})`);
    expect(outcome.failure.message).not.toContain('Server text');
    expect(outcome.failure.requestId).toBe('req_1');
  });

  it('reports IDENTIFIER_GENERATION_FAILED as a definite failure that may be retried', () => {
    const outcome = adminFailureOf(refusal(500, 'IDENTIFIER_GENERATION_FAILED'));

    expect(outcome.failure.title).toBe('The employee was not created');
    expect(outcome.failure.message).toBe(
      'A unique employee number could not be generated, so nothing was saved. Try again. (IDENTIFIER_GENERATION_FAILED)',
    );
    expect(outcome.failure.title).not.toMatch(/could not confirm/i);
    expect(outcome.failure.tone).toBe('danger');
    expect(outcome).toMatchObject({ blocking: false, reload: false });
    expect(outcome.failure.requestId).toBe('req_1');
  });

  it('lets a dialog change the behaviour of a code', () => {
    const outcome = adminFailureOf(refusal(403, 'PRIVILEGE_ESCALATION_DENIED'), {
      overrides: { PRIVILEGE_ESCALATION_DENIED: { blocking: false } },
    });

    expect(outcome.blocking).toBe(false);
  });
});
