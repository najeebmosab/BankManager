/**
 * What an administration dialog shows when its request was refused or got no answer
 * (10, sections 1.3, 7, and 8). Messages are fixed text: nothing submitted and nothing of
 * the server message is shown, only the code and the request ID.
 */
import type { FieldProblem, SubmitFailure } from '@/components/forms/submit-failure';
import { ApiError, SESSION_CHANGED } from '@/lib/api-error';

export interface AdminFailure {
  failure: SubmitFailure;
  /** Nothing can be sent again from this dialog: only Close is offered. */
  blocking: boolean;
  /** Offer "Reload and verify": the record or the role list may have changed. */
  reload: boolean;
}

interface Copy {
  title: string;
  message: string;
  tone?: 'danger' | 'warning';
  blocking?: boolean;
  reload?: boolean;
}

/** The outcome is not known: the change may have been saved (05, section 7). */
export const OUTCOME_UNKNOWN: Copy = {
  title: 'We could not confirm whether the change was saved',
  message: 'Do not repeat it yet. Reload the record and verify first.',
  tone: 'warning',
  blocking: true,
  reload: true,
};

const COPY: Readonly<Record<string, Copy>> = {
  DEMO_RESTRICTED: {
    title: 'Not available in the public demo',
    message:
      'Changes to employees, roles, settings, and profiles are turned off in this demo. You can still browse them.',
    tone: 'warning',
    blocking: true,
  },
  PRIVILEGE_ESCALATION_DENIED: {
    title: 'This change is beyond your authority',
    message:
      'The employee, or the role involved, holds permissions that your role does not. Ask someone with that authority.',
    blocking: true,
  },
  SELF_OPERATION_FORBIDDEN: {
    title: 'You cannot do this to your own account',
    message: 'Your own role and status can only be changed by another authorized employee.',
    blocking: true,
  },
  LAST_ADMINISTRATOR: {
    title: 'At least one active administrator must remain',
    message:
      'This change would leave no activated, active System Administrator. Give another activated employee that role first.',
    blocking: true,
  },
  INVALID_STATUS_TRANSITION: {
    title: 'The status has already changed',
    message: 'This employee is no longer in the state this action starts from. Reload the record.',
    blocking: true,
    reload: true,
  },
  ROLE_NOT_FOUND: {
    title: 'That role no longer exists',
    message:
      'It may have been deleted while this dialog was open. Reload the role list and choose again.',
    reload: true,
  },
  EMPLOYEE_NOT_FOUND: {
    title: 'Employee not found',
    message: 'The record no longer exists. Return to the list and choose again.',
    blocking: true,
    reload: true,
  },
  PROTECTED_ROLE: {
    title: 'This role is protected',
    message: 'The System Administrator role cannot be changed or deleted.',
    blocking: true,
  },
  ROLE_IN_USE: {
    title: 'This role is assigned to employees',
    message: 'Assign those employees another role, then delete it.',
    blocking: true,
    reload: true,
  },
  CONCURRENT_MODIFICATION: {
    title: 'Another change happened at the same time',
    message: 'Nothing was saved. Check the current record, then try again.',
    tone: 'warning',
  },
  FORBIDDEN: {
    title: 'You no longer have permission for this action',
    message:
      'Your permissions may have changed. Close this dialog; the page shows what you can do.',
    blocking: true,
    reload: true,
  },
  RATE_LIMITED: {
    title: 'Too many requests',
    message: 'Wait a moment, then try again.',
    tone: 'warning',
  },
  // A definite failure (08, section 3): the transaction was aborted and nothing was saved,
  // so a retry is safe. Checked before the generic 5xx rule below.
  IDENTIFIER_GENERATION_FAILED: {
    title: 'The employee was not created',
    message: 'A unique employee number could not be generated, so nothing was saved. Try again.',
  },
  TRANSACTION_OUTCOME_UNKNOWN: OUTCOME_UNKNOWN,
  // The session ended or changed while the request ran (R3-9): its answer was discarded.
  [SESSION_CHANGED]: OUTCOME_UNKNOWN,
};

/** Refusals that belong to one field of the form. */
const FIELD_CODES: Readonly<Record<string, FieldProblem>> = {
  DUPLICATE_EMAIL: { field: 'email', message: 'Another employee already uses this email.' },
  DUPLICATE_ROLE_NAME: { field: 'name', message: 'A role with this name already exists.' },
};

export interface FailureOptions {
  /** Dialog-specific wording or behaviour for a code. */
  overrides?: Readonly<Record<string, Partial<Copy>>>;
}

function withCode(copy: Copy, code: string, requestId: string | undefined): AdminFailure {
  return {
    failure: {
      title: copy.title,
      message: `${copy.message} (${code})`,
      tone: copy.tone ?? 'danger',
      ...(requestId === undefined ? {} : { requestId }),
    },
    blocking: copy.blocking ?? false,
    reload: copy.reload ?? false,
  };
}

/** The form field a validation detail names: `permissionKeys.0` belongs to `permissionKeys`. */
function fieldOf(detail: string): string {
  return detail.split('.')[0] ?? detail;
}

export function adminFailureOf(error: unknown, options: FailureOptions = {}): AdminFailure {
  if (!(error instanceof ApiError)) return withCode(OUTCOME_UNKNOWN, 'NO_CONFIRMATION', undefined);
  const { code, requestId, status } = error;

  const field = FIELD_CODES[code];
  if (field) {
    return {
      failure: { fieldErrors: [field], ...(requestId === undefined ? {} : { requestId }) },
      blocking: false,
      reload: false,
    };
  }

  if (code === 'VALIDATION_ERROR') {
    const fieldErrors = (error.details ?? []).map((detail) => ({
      field: fieldOf(detail.field),
      message: detail.message,
    }));
    return {
      failure: {
        title: 'Some values were not accepted',
        message: `Check the highlighted fields. (${code})`,
        fieldErrors,
        ...(requestId === undefined ? {} : { requestId }),
      },
      blocking: false,
      reload: false,
    };
  }

  const known = COPY[code];
  if (known) return withCode({ ...known, ...options.overrides?.[code] }, code, requestId);

  // No answer, or a server failure: the change may have been made.
  if (status === 0 || status >= 500) return withCode(OUTCOME_UNKNOWN, code, requestId);

  return withCode(
    {
      title: 'The request was refused',
      message: 'Check the current record before trying again.',
    },
    code,
    requestId,
  );
}
