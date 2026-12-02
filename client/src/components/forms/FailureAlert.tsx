import { Alert } from '@/components/ui/alert';
import type { SubmitFailure } from './submit-failure';

/** A refused or failed request, announced inside the form or dialog. */
export function FailureAlert({ failure }: { failure: SubmitFailure }) {
  const { title, message, requestId, fieldErrors = [], tone = 'danger' } = failure;

  return (
    // `alert` for a warning too: it is the answer to what the employee just did.
    <Alert tone={tone} title={title} role="alert">
      {message ? <p>{message}</p> : null}
      {fieldErrors.length > 0 ? (
        <ul>
          {fieldErrors.map((problem) => (
            <li key={`${problem.field}:${problem.message}`}>{problem.message}</li>
          ))}
        </ul>
      ) : null}
      {requestId ? <p>Request ID {requestId}</p> : null}
    </Alert>
  );
}
